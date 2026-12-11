import type { Capability, CapabilityInput } from './schema.js'
import { parseCapability } from './schema.js'
import type { Scope } from './scopes.js'

export class DuplicateCapabilityError extends Error {
  constructor(id: string) {
    super(`能力重复注册: ${id}`)
    this.name = 'DuplicateCapabilityError'
  }
}

export class CapabilityNotFoundError extends Error {
  constructor(id: string) {
    super(`能力未注册: ${id}`)
    this.name = 'CapabilityNotFoundError'
  }
}

/**
 * 能力注册中心 —— MCP Server 唯一允许加载的能力来源。
 * 禁止在 mcp-server 内手写工具定义，杜绝新的事实源。
 */
export class CapabilityRegistry {
  private readonly capabilities = new Map<string, Capability>()

  constructor(inputs: readonly CapabilityInput[] = []) {
    for (const input of inputs) {
      this.register(input)
    }
  }

  register(input: CapabilityInput): Capability {
    const capability = parseCapability(input)
    if (this.capabilities.has(capability.id)) {
      throw new DuplicateCapabilityError(capability.id)
    }
    this.capabilities.set(capability.id, capability)
    return capability
  }

  get(id: string): Capability {
    const capability = this.capabilities.get(id)
    if (!capability) throw new CapabilityNotFoundError(id)
    return capability
  }

  find(id: string): Capability | undefined {
    return this.capabilities.get(id)
  }

  list(): readonly Capability[] {
    return [...this.capabilities.values()]
  }

  /** 列出非废弃能力，供 MCP Server 生成工具清单 */
  listActive(): readonly Capability[] {
    return this.list().filter(c => !c.deprecated)
  }

  listByScope(scope: Scope): readonly Capability[] {
    return this.listActive().filter(c => c.requiredScopes.includes(scope))
  }
}
