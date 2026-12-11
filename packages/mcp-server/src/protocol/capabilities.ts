import type { CapabilityRegistry } from '@app/capability-registry'
import type { ProtocolVersion } from './version.js'

/** 服务端能力声明：能力协商时返回给客户端 */
export interface ServerCapabilities {
  protocolVersion: ProtocolVersion
  tools: { listChanged: boolean }
  resources?: { subscribe: boolean; listChanged: boolean }
  prompts?: { listChanged: boolean }
  /** 参数缺失时服务端可发起 elicitation */
  elicitation: { enabled: boolean }
  /** 结构化输出（structuredContent） */
  structuredOutput: { enabled: boolean }
}

/**
 * 根据能力注册中心实际注册的 primitive 生成能力声明。
 * 只声明真正存在的能力，避免“声明了却调不通”。
 */
export function createServerCapabilities(
  registry: CapabilityRegistry,
  version: ProtocolVersion
): ServerCapabilities {
  const primitives = new Set(registry.listActive().map(c => c.primitive))

  const capabilities: ServerCapabilities = {
    protocolVersion: version,
    tools: { listChanged: true },
    elicitation: { enabled: true },
    structuredOutput: { enabled: true }
  }

  if (primitives.has('resource')) {
    capabilities.resources = { subscribe: false, listChanged: true }
  }
  if (primitives.has('prompt')) {
    capabilities.prompts = { listChanged: true }
  }

  return capabilities
}

/** 客户端声明的能力（用于交集判断） */
export interface ClientCapabilities {
  elicitation?: boolean
  structuredOutput?: boolean
  resources?: boolean
  prompts?: boolean
}

export function supportsElicitation(client: ClientCapabilities): boolean {
  return client.elicitation === true
}

export function supportsStructuredOutput(client: ClientCapabilities): boolean {
  return client.structuredOutput === true
}
