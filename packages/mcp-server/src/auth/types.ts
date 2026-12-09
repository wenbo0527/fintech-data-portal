import type { Scope, UserRole } from '@app/capability-registry'

/** 认证后的上下文：由可信 token 校验产生，不含可转发给下游的原始凭据 */
export interface AuthContext {
  subject: string
  roles: readonly UserRole[]
  /** token 实际授予的 scope（最小权限来源） */
  scopes: readonly Scope[]
  /** 已校验的 audience，必须是本 MCP Server */
  audience: string
  issuer: string
  expiresAt: number
}

export interface VerifierConfig {
  issuer: string
  /** 本 MCP Server 的 audience（resource indicator），防止 token 透传 */
  audience: string
  /** HS256 共享密钥；生产应替换为 JWKS 验签 */
  secret: string
  /** 允许的时钟偏移（秒） */
  clockToleranceSeconds?: number
}
