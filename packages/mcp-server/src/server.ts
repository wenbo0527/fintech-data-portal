import type { CapabilityRegistry } from '@app/capability-registry'
import type { Capability } from '@app/capability-registry'
import { authorize } from './auth/authorize.js'
import { AuthError } from './auth/errors.js'
import type { AuthorizationDecision } from './auth/errors.js'
import type { AuthContext } from './auth/types.js'
import type { JwtVerifier } from './auth/token-verifier.js'
import { scanArguments } from './security/prompt-injection.js'
import { verifyManifest } from './security/tool-poisoning.js'
import { maskPII } from './security/pii.js'
import { createServerCapabilities } from './protocol/capabilities.js'
import { negotiateProtocolVersion } from './protocol/version.js'
import type { ClientCapabilities, ServerCapabilities } from './protocol/capabilities.js'
import { describeTool, toToolResultEnvelope } from './protocol/envelope.js'
import type { ToolResultEnvelope } from './protocol/envelope.js'
import { LATEST_PROTOCOL_VERSION } from './protocol/version.js'
import type { ProtocolVersion } from './protocol/version.js'
import type { Tracer } from './telemetry/types.js'
import { GENAI_ATTRS } from './telemetry/types.js'
import type { Span } from './telemetry/types.js'
import type { KnowledgeRepository } from '@app/knowledge-server'
import { ResourceManager, PromptManager } from './primitives/index.js'
import { ResourceError } from './primitives/index.js'
import type { ResourceDescriptor, ResourceReader, PromptDescriptor, PromptMessage } from './primitives/index.js'

export interface ToolCallRequest {
  toolName: string
  token: string
  args: Record<string, unknown>
  dryRun?: boolean
  confirmed?: boolean
}

export interface AuditEntry {
  subject: string
  toolName: string
  capabilityVersion: string
  layer: string
  effectiveDryRun: boolean
  allowed: boolean
  timestamp: number
}

export type ToolCallResult =
  | { ok: true; data: unknown; effectiveDryRun: boolean }
  | { ok: false; code: string; message: string }

export interface SecurityOptions {
  /** 启动时校验工具清单完整性，签名由 CI 签发 */
  manifest?: { signature: string; secret: string }
  /** 拒绝参数中夹带的 prompt injection */
  blockPromptInjection?: boolean
  /** 输出脱敏（PII + 凭据字段） */
  maskOutput?: boolean
}

export interface ServerOptions {
  registry: CapabilityRegistry
  verifier: JwtVerifier
  /** 审计写入函数，生产环境写 OperationLog */
  audit: (entry: AuditEntry) => void | Promise<void>
  /** 能力 handler：只接收 args 与 AuthContext，永远拿不到客户端原始 token */
  handlers: Record<string, (args: Record<string, unknown>, context: AuthContext) => unknown | Promise<unknown>>
  security?: SecurityOptions
  /** 默认协议版本；客户端另行协商 */
  protocolVersion?: ProtocolVersion
  /** OpenTelemetry tracer（缺失时不产生 trace，不影响主流程） */
  tracer?: Tracer
  /** 会话 ID，用于串联员工一次对话中的多次工具调用 */
  sessionId?: string
  /** 知识仓库：启用 Resources（知识条目）与 Prompts（知识召回模板）原语 */
  knowledge?: KnowledgeRepository
  /** 动态资源读取器：metric:// / asset:// 等业务 URI */
  resourceReaders?: readonly ResourceReader[]
}

/**
 * MCP Server 工具调用编排
 *
 * 流程：校验 token → 查能力定义 → scope 授权 → handler → 审计
 * 关键：原始 token 只进入 verifier，绝不传递给 handler（禁止 passthrough）
 */
export class McpServer {
  private readonly resources: ResourceManager
  private readonly prompts: PromptManager

  constructor(private readonly options: ServerOptions) {
    const manifest = options.security?.manifest
    if (manifest) {
      verifyManifest(options.registry.list(), manifest.signature, manifest.secret)
    }
    this.resources = new ResourceManager(options.knowledge, options.resourceReaders ?? [])
    this.prompts = new PromptManager(options.knowledge)
  }

  async handleToolCall(req: ToolCallRequest): Promise<ToolCallResult> {
    const tracer = this.options.tracer
    const span: Span | undefined = tracer?.startSpan('mcp.tool.call', {
      [GENAI_ATTRS.OPERATION]: 'execute_tool',
      [GENAI_ATTRS.TOOL_NAME]: req.toolName,
      [GENAI_ATTRS.TOOL_ARGS]: JSON.stringify(req.args),
      ...(this.options.sessionId ? { [GENAI_ATTRS.SESSION_ID]: this.options.sessionId } : {})
    })

    try {
      const result = await this.handleToolCallInner(req)
      if (span && tracer) {
        if (result.ok) {
          tracer.addEvent(span, 'tool.executed', {
            [GENAI_ATTRS.TOOL_RESULT]: JSON.stringify(result.data),
            [GENAI_ATTRS.TOOL_NAME]: req.toolName
          })
        } else {
          span.attributes[GENAI_ATTRS.ERROR_CODE] = result.code
        }
        tracer.endSpan(span, result.ok ? 'OK' : 'ERROR')
      }
      return result
    } catch (error) {
      if (span && tracer) {
        span.attributes[GENAI_ATTRS.ERROR_CODE] = 'INTERNAL_ERROR'
        tracer.endSpan(span, 'ERROR')
      }
      throw error
    }
  }

  private async handleToolCallInner(req: ToolCallRequest): Promise<ToolCallResult> {
    let context: AuthContext
    try {
      context = this.options.verifier.verify(req.token)
    } catch (error) {
      if (error instanceof AuthError) {
        return { ok: false, code: error.code, message: error.message }
      }
      return { ok: false, code: 'AUTH_FAILED', message: '认证失败' }
    }

    if (this.options.tracer) {
      const authSpan = this.options.tracer.startSpan('mcp.auth.verify', {
        [GENAI_ATTRS.USER_ID]: context.subject
      })
      this.options.tracer.endSpan(authSpan, 'OK')
    }

    if (this.options.security?.blockPromptInjection) {
      const detection = scanArguments(req.args)
      if (detection.detected) {
        return {
          ok: false,
          code: 'PROMPT_INJECTION_DETECTED',
          message: `参数包含疑似注入模式: ${detection.matched.join(', ')}`
        }
      }
    }

    let capability: Capability
    try {
      capability = this.options.registry.get(req.toolName)
    } catch {
      return { ok: false, code: 'TOOL_NOT_FOUND', message: `工具未注册: ${req.toolName}` }
    }

    const decision = authorize({
      capability,
      context,
      dryRun: req.dryRun,
      confirmed: req.confirmed
    })

    if (!decision.allowed) {
      await this.writeAudit({
        capability,
        context,
        effectiveDryRun: req.dryRun ?? capability.dryRun,
        allowed: false
      })
      return { ok: false, code: decision.code, message: decision.message }
    }

    const handler = this.options.handlers[capability.id]
    if (!handler) {
      return { ok: false, code: 'HANDLER_NOT_IMPLEMENTED', message: `能力未实现: ${capability.id}` }
    }

    try {
      const rawData = await handler(req.args, context)
      const data = this.options.security?.maskOutput ? maskPII(rawData) : rawData
      await this.writeAudit({
        capability,
        context,
        effectiveDryRun: decision.effectiveDryRun,
        allowed: true
      })
      return { ok: true, data, effectiveDryRun: decision.effectiveDryRun }
    } catch (error) {
      return {
        ok: false,
        code: 'HANDLER_ERROR',
        message: error instanceof Error ? error.message : '执行失败'
      }
    }
  }

  async listTools(context: AuthContext): Promise<readonly Capability[]> {
    return this.options.registry.listActive()
      .filter(cap => cap.requiredScopes.every(scope => context.scopes.includes(scope)))
  }

  /** initialize 阶段：协议版本协商 + 能力声明 + 工具描述 */
  describe(clientCapabilities: ClientCapabilities = {}, requestedVersions: readonly string[] = []): {
    capabilities: ServerCapabilities
    tools: readonly ReturnType<typeof describeTool>[]
  } {
    const version = negotiateProtocolVersion(
      requestedVersions.length > 0 ? requestedVersions : [this.options.protocolVersion ?? LATEST_PROTOCOL_VERSION]
    )
    const declared = createServerCapabilities(this.options.registry, version)
    if (clientCapabilities.elicitation !== true) declared.elicitation = { enabled: false }
    if (clientCapabilities.structuredOutput !== true) declared.structuredOutput = { enabled: false }
    // 三原语：只声明真正可调用的能力
    if (this.hasResources()) declared.resources = { subscribe: false, listChanged: true }
    else delete declared.resources
    if (this.hasPrompts()) declared.prompts = { listChanged: true }
    else delete declared.prompts

    return {
      capabilities: declared,
      tools: this.options.registry.listActive().map(describeTool)
    }
  }

  private hasResources(): boolean {
    return this.options.knowledge !== undefined || (this.options.resourceReaders?.length ?? 0) > 0
  }

  private hasPrompts(): boolean {
    return this.options.knowledge !== undefined
  }

  /** Resources 原语：resources/list */
  async listResources(token: string): Promise<readonly ResourceDescriptor[]> {
    const context = this.options.verifier.verify(token)
    return this.resources.list()
  }

  /** Resources 原语：resources/read（scope 校验 + PII 脱敏 + 审计） */
  async readResource(uri: string, token: string): Promise<{ ok: true; data: unknown } | { ok: false; code: string; message: string }> {
    let context: AuthContext
    try {
      context = this.options.verifier.verify(token)
    } catch (error) {
      return {
        ok: false,
        code: error instanceof AuthError ? error.code : 'AUTH_FAILED',
        message: error instanceof Error ? error.message : '认证失败'
      }
    }

    try {
      const { data } = await this.resources.read(uri, context.scopes)
      const masked = this.options.security?.maskOutput ? maskPII(data) : data
      await this.options.audit({
        subject: context.subject,
        toolName: `resource:${uri}`,
        capabilityVersion: '-',
        layer: 'resource',
        effectiveDryRun: false,
        allowed: true,
        timestamp: Date.now()
      })
      return { ok: true, data: masked }
    } catch (error) {
      const code = error instanceof ResourceError ? error.code : 'RESOURCE_READ_FAILED'
      return { ok: false, code, message: error instanceof Error ? error.message : '资源读取失败' }
    }
  }

  /** Prompts 原语：prompts/list（要求有效 token） */
  listPrompts(token: string): readonly PromptDescriptor[] {
    this.options.verifier.verify(token)
    return this.prompts.list()
  }

  /** Prompts 原语：prompts/get（知识召回 + 信任边界注入） */
  getPrompt(name: string, args: Record<string, string>, token: string): { ok: true; messages: readonly PromptMessage[] } | { ok: false; code: string; message: string } {
    try {
      this.options.verifier.verify(token)
    } catch (error) {
      return {
        ok: false,
        code: error instanceof AuthError ? error.code : 'AUTH_FAILED',
        message: error instanceof Error ? error.message : '认证失败'
      }
    }
    try {
      return { ok: true, messages: this.prompts.get(name, args) }
    } catch (error) {
      return { ok: false, code: 'PROMPT_NOT_FOUND', message: error instanceof Error ? error.message : '提示模板获取失败' }
    }
  }

  /** 结构化输出：客户端不支持 structuredOutput 时自动降级为 text */
  async callWithEnvelope(req: ToolCallRequest, clientCapabilities: ClientCapabilities = {}): Promise<ToolResultEnvelope> {
    const result = await this.handleToolCall(req)
    return toToolResultEnvelope(result, {
      structuredOutput: clientCapabilities.structuredOutput === true
    })
  }

  private async writeAudit(input: {
    capability: Capability
    context: AuthContext
    effectiveDryRun: boolean
    allowed: boolean
  }) {
    await this.options.audit({
      subject: input.context.subject,
      toolName: input.capability.id,
      capabilityVersion: input.capability.version,
      layer: input.capability.layer,
      effectiveDryRun: input.effectiveDryRun,
      allowed: input.allowed,
      timestamp: Date.now()
    })
  }
}

export type { AuthorizationDecision }
