import { createHash, createHmac, timingSafeEqual } from 'node:crypto'
import type { Capability } from '@app/capability-registry'

/** 工具描述完整性：防止运行时篡改工具名/描述/scope（tool poisoning） */

/** 稳定序列化：按键排序，避免对象键顺序影响哈希 */
function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value)
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`
  const sorted = Object.keys(value as Record<string, unknown>).sort()
  return `{${sorted.map(k => `${JSON.stringify(k)}:${stableStringify((value as Record<string, unknown>)[k])}`).join(',')}}`
}

/** 能力清单指纹：由 CI 在发布时签发，启动时比对 */
export function manifestHash(capabilities: readonly Capability[]): string {
  const normalized = capabilities
    .map(c => stableStringify(c))
    .sort()
  return createHash('sha256').update(normalized.join('\n')).digest('hex')
}

/** 签发清单（仅构建/CI 侧持有密钥） */
export function signManifest(capabilities: readonly Capability[], secret: string): string {
  return createHmac('sha256', secret).update(manifestHash(capabilities)).digest('hex')
}

export class ToolPoisoningError extends Error {
  constructor(message = '工具清单完整性校验失败，可能存在工具描述篡改') {
    super(message)
    this.name = 'ToolPoisoningError'
  }
}

/**
 * 启动时校验注册表指纹与 CI 签发签名一致。
 * 不一致时拒绝加载工具，而不是“带着被污染的描述继续服务”。
 */
export function verifyManifest(
  capabilities: readonly Capability[],
  signature: string,
  secret: string
): void {
  const expected = Buffer.from(signManifest(capabilities, secret), 'hex')
  const actual = Buffer.from(signature, 'hex')
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    throw new ToolPoisoningError()
  }
}
