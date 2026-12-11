import { createHmac, timingSafeEqual } from 'node:crypto'
import { isScope, isWriteScope } from '@app/capability-registry'
import type { Scope, UserRole } from '@app/capability-registry'
import { AuthError } from './errors.js'
import type { AuthContext, VerifierConfig } from './types.js'

/**
 * OAuth 2.1 访问令牌校验器
 *
 * 关键安全约束：
 * - 仅接受 HS256（拒绝 alg=none 等降级攻击）
 * - 强制校验 iss / aud / exp / nbf
 * - audience 不匹配时抛出 TOKEN_PASSTHROUGH_FORBIDDEN：
 *   下游服务的 token 不能被客户端拿来直接透传给 MCP Server（confused deputy）
 * - 输出的 AuthContext 不含原始 token，handler 无法拿到用户凭据做转发
 */
export class JwtVerifier {
  private readonly config: Required<VerifierConfig>

  constructor(config: VerifierConfig) {
    this.config = {
      clockToleranceSeconds: 0,
      ...config
    }
  }

  verify(token: string, nowMs = Date.now()): AuthContext {
    const parts = token.split('.')
    if (parts.length !== 3) {
      throw new AuthError('MALFORMED_TOKEN', 'token 必须为三段式 JWT')
    }
    const [encodedHeader, encodedPayload, encodedSignature] = parts as [string, string, string]

    const header = this.parseSegment<{ alg?: string; typ?: string }>(encodedHeader)
    if (header.alg !== 'HS256') {
      throw new AuthError('UNSUPPORTED_ALG', `不支持的签名算法: ${String(header.alg)}`)
    }

    const expected = createHmac('sha256', this.config.secret)
      .update(`${encodedHeader}.${encodedPayload}`)
      .digest()
    const actual = Buffer.from(encodedSignature, 'base64url')
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
      throw new AuthError('INVALID_SIGNATURE', '签名校验失败')
    }

    const payload = this.parseSegment<Record<string, unknown>>(encodedPayload)

    if (payload.iss !== this.config.issuer) {
      throw new AuthError('INVALID_ISSUER', `签发方不匹配: ${String(payload.iss)}`)
    }

    // audience-bound token：只接受签发给本 MCP Server 的 token
    const audience = payload.aud
    const audOk = typeof audience === 'string'
      ? audience === this.config.audience
      : Array.isArray(audience) && audience.includes(this.config.audience)
    if (!audOk) {
      throw new AuthError(
        'TOKEN_PASSTHROUGH_FORBIDDEN',
        'token audience 非本 MCP Server，禁止将下游服务 token 透传至 MCP'
      )
    }

    const tolerance = this.config.clockToleranceSeconds
    const nowSec = Math.floor(nowMs / 1000)

    if (typeof payload.exp !== 'number') {
      throw new AuthError('INVALID_CLAIMS', '缺少 exp 声明')
    }
    if (nowSec >= payload.exp + tolerance) {
      throw new AuthError('TOKEN_EXPIRED', 'token 已过期')
    }
    if (typeof payload.nbf === 'number' && nowSec < payload.nbf - tolerance) {
      throw new AuthError('TOKEN_NOT_YET_VALID', 'token 尚未生效')
    }

    const scopes = this.extractScopes(payload.scope)
    const roles = this.extractRoles(payload.roles)

    return {
      subject: typeof payload.sub === 'string' ? payload.sub : '',
      roles,
      scopes,
      audience: this.config.audience,
      issuer: this.config.issuer,
      expiresAt: payload.exp * 1000
    }
  }

  private parseSegment<T>(segment: string): T {
    try {
      return JSON.parse(Buffer.from(segment, 'base64url').toString('utf8')) as T
    } catch {
      throw new AuthError('MALFORMED_TOKEN', 'JWT 分段不是合法 JSON')
    }
  }

  private extractScopes(raw: unknown): Scope[] {
    const values = typeof raw === 'string'
      ? raw.split(/\s+/).filter(Boolean)
      : Array.isArray(raw) ? raw.filter((v): v is string => typeof v === 'string') : []
    return values.filter(isScope)
  }

  private extractRoles(raw: unknown): UserRole[] {
    if (!Array.isArray(raw)) return []
    return raw.filter((v): v is UserRole => typeof v === 'string')
  }

  /** 判断上下文是否具备某能力所需的全部 scope */
  hasAllScopes(context: AuthContext, required: readonly Scope[]): boolean {
    return required.every(scope => context.scopes.includes(scope))
  }

  /** 是否包含写类 scope（用于 human-in-the-loop 判定） */
  hasWriteScope(context: AuthContext): boolean {
    return context.scopes.some(isWriteScope)
  }
}
