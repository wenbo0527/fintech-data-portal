/**
 * 多 Server 组合网关（P2）
 *
 * 业务侧通常同时接入多个 MCP Server（数据社区 / 报表监控 / 语义层）。
 * 网关负责：统一注册、工具名命名空间隔离、按前缀路由、聚合能力协商。
 */
import type { AuthContext } from '../auth/types.js'
import type { ClientCapabilities, ServerCapabilities } from '../protocol/capabilities.js'
import type { ProtocolVersion } from '../protocol/version.js'
import { negotiateProtocolVersion } from '../protocol/version.js'
import { createServerCapabilities } from '../protocol/capabilities.js'
import type { CapabilityRegistry } from '@app/capability-registry'
import type { ToolCallRequest, ToolCallResult } from '../server.js'
import type { McpServer } from '../server.js'

export interface RegisteredServer {
  /** 命名空间前缀，工具名格式 {prefix}__{toolName} */
  prefix: string
  server: McpServer
  registry: CapabilityRegistry
  description: string
}

export class DuplicatePrefixError extends Error {
  constructor(prefix: string) {
    super(`Server 前缀重复: ${prefix}`)
    this.name = 'DuplicatePrefixError'
  }
}

export class UnknownServerError extends Error {
  constructor(prefix: string) {
    super(`未注册 Server: ${prefix}`)
    this.name = 'UnknownServerError'
  }
}

/** 网关：把多个 MCP Server 聚合成一个统一入口 */
export class McpGateway {
  private readonly servers = new Map<string, RegisteredServer>()

  register(entry: RegisteredServer): void {
    if (this.servers.has(entry.prefix)) throw new DuplicatePrefixError(entry.prefix)
    this.servers.set(entry.prefix, entry)
  }

  unregister(prefix: string): void {
    this.servers.delete(prefix)
  }

  list(): readonly RegisteredServer[] {
    return [...this.servers.values()]
  }

  /** 解析命名空间工具名，返回目标 Server 与原始工具名 */
  resolve(namespacedName: string): { entry: RegisteredServer; toolName: string } {
    const separator = namespacedName.indexOf('__')
    if (separator === -1) throw new UnknownServerError(namespacedName)
    const prefix = namespacedName.slice(0, separator)
    const toolName = namespacedName.slice(separator + 2)
    const entry = this.servers.get(prefix)
    if (!entry) throw new UnknownServerError(prefix)
    return { entry, toolName }
  }

  /** 路由工具调用到目标 Server */
  async handleToolCall(req: ToolCallRequest): Promise<ToolCallResult> {
    let resolved: { entry: RegisteredServer; toolName: string }
    try {
      resolved = this.resolve(req.toolName)
    } catch (error) {
      return {
        ok: false,
        code: 'UNKNOWN_SERVER',
        message: error instanceof Error ? error.message : '无法解析工具名'
      }
    }
    return resolved.entry.server.handleToolCall({ ...req, toolName: resolved.toolName })
  }

  /** 聚合各 Server 的工具清单，命名空间隔离 */
  listTools(context: AuthContext): Array<{ namespacedName: string; prefix: string; tool: string }> {
    const result: Array<{ namespacedName: string; prefix: string; tool: string }> = []
    for (const entry of this.servers.values()) {
      for (const cap of entry.registry.listActive()) {
        if (!cap.requiredScopes.every(scope => context.scopes.includes(scope))) continue
        result.push({
          namespacedName: `${entry.prefix}__${cap.id}`,
          prefix: entry.prefix,
          tool: cap.id
        })
      }
    }
    return result
  }

  /** 聚合能力声明：协议版本取各 Server 都支持的最高版本 */
  describe(clientCapabilities: ClientCapabilities = {}, requestedVersions: readonly string[] = []) {
    const version: ProtocolVersion = negotiateProtocolVersion(requestedVersions)
    const capabilities: ServerCapabilities = {
      protocolVersion: version,
      tools: { listChanged: true },
      elicitation: { enabled: clientCapabilities.elicitation === true },
      structuredOutput: { enabled: clientCapabilities.structuredOutput === true }
    }
    const listed = this.list()
    if (listed.length > 0) {
      capabilities.resources = { subscribe: false, listChanged: true }
      capabilities.prompts = { listChanged: true }
    }
    return {
      capabilities,
      servers: listed.map(e => ({ prefix: e.prefix, description: e.description })),
      toolCount: listed.reduce((sum, e) => sum + e.registry.listActive().length, 0)
    }
  }
}
