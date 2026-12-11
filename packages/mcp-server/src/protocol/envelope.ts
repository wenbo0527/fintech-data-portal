import type { Capability } from '@app/capability-registry'
import type { ToolCallResult } from '../server.js'

/** MCP structured output：text 兜底 + structuredContent 机器可读 */
export interface ToolResultEnvelope {
  content: Array<{ type: 'text'; text: string }>
  structuredContent?: Record<string, unknown>
  isError: boolean
}

/**
 * 将工具调用结果转为 MCP 结构化输出。
 * 客户端不支持 structuredOutput 时只返回 text 兜底内容。
 */
export function toToolResultEnvelope(
  result: ToolCallResult,
  options: { structuredOutput?: boolean } = {}
): ToolResultEnvelope {
  if (!result.ok) {
    return {
      content: [{ type: 'text', text: `[${result.code}] ${result.message}` }],
      isError: true
    }
  }

  const envelope: ToolResultEnvelope = {
    content: [{ type: 'text', text: JSON.stringify(result.data) }],
    isError: false
  }

  if (options.structuredOutput && result.data && typeof result.data === 'object' && !Array.isArray(result.data)) {
    envelope.structuredContent = result.data as Record<string, unknown>
  }

  return envelope
}

/** elicitation：参数缺失时向客户端请求补充，而非让模型瞎猜 */
export interface ElicitationRequest {
  capabilityId: string
  missingParams: string[]
  message: string
  /** 参数说明（来自能力描述，不复制知识内容） */
  schema: Record<string, { type: 'string'; description: string }>
}

/**
 * 从能力定义中提取用户可见的 when-to-use 说明。
 * 描述由能力注册中心维护，是工具描述的唯一来源。
 */
export function describeTool(capability: Capability): {
  name: string
  description: string
  whenToUse: string
  whenNotToUse: readonly string[]
  examples: readonly { utterance: string; args: Record<string, unknown> }[]
  idempotencyKey?: string
  layers: string
  requiredScopes: readonly string[]
  dryRun: boolean
  deprecated: boolean
  replacement?: string
} {
  return {
    name: capability.id,
    description: capability.description,
    whenToUse: capability.whenToUse,
    whenNotToUse: capability.whenNotToUse,
    examples: capability.examples,
    ...(capability.idempotencyKey ? { idempotencyKey: capability.idempotencyKey } : {}),
    layers: capability.layer,
    requiredScopes: capability.requiredScopes,
    dryRun: capability.dryRun,
    deprecated: capability.deprecated,
    ...(capability.replacement ? { replacement: capability.replacement } : {})
  }
}

/** 工具数量预算：单用户可见工具过多会挤占模型上下文，需在 describe 阶段裁剪 */
export const RECOMMENDED_TOOL_BUDGET = 15

export function enforceToolBudget(
  tools: readonly ReturnType<typeof describeTool>[],
  budget: number = RECOMMENDED_TOOL_BUDGET
): { tools: readonly ReturnType<typeof describeTool>[]; truncated: boolean; budget: number } {
  if (tools.length <= budget) return { tools, truncated: false, budget }
  return { tools: tools.slice(0, budget), truncated: true, budget }
}
