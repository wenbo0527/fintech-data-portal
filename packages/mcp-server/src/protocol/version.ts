/**
 * MCP 协议版本锁定与协商
 *
 * 服务端只接受白名单版本，按“客户端优先、服务端取最高交集”协商。
 * 禁止隐式使用客户端声称的任意版本，避免版本混淆攻击。
 */
export const SUPPORTED_PROTOCOL_VERSIONS = [
  '2025-06-18',
  '2025-03-26',
  '2024-11-05'
] as const

export type ProtocolVersion = (typeof SUPPORTED_PROTOCOL_VERSIONS)[number]

export const LATEST_PROTOCOL_VERSION: ProtocolVersion = '2025-06-18'

export class UnsupportedProtocolVersionError extends Error {
  constructor(requested: readonly string[]) {
    super(`不支持的协议版本: ${requested.join(', ') || '(空)'}`)
    this.name = 'UnsupportedProtocolVersionError'
  }
}

export function isProtocolVersion(value: string): value is ProtocolVersion {
  return (SUPPORTED_PROTOCOL_VERSIONS as readonly string[]).includes(value)
}

/** 若客户端未声明版本，回退到服务端最新版本；否则取交集中的最高版本 */
export function negotiateProtocolVersion(requested: readonly string[] = []): ProtocolVersion {
  if (requested.length === 0) return LATEST_PROTOCOL_VERSION
  const supported = SUPPORTED_PROTOCOL_VERSIONS.find(v => requested.includes(v))
  if (!supported) throw new UnsupportedProtocolVersionError(requested)
  return supported
}
