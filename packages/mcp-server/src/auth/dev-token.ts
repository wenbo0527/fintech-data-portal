import { createHmac } from 'node:crypto'
import type { Scope, UserRole } from '@app/capability-registry'

/**
 * 仅用于本地演示与测试的 token 签发器。
 * 生产环境必须由企业 IdP 签发，禁止在服务端暴露此能力。
 */
export function signDevToken(options: {
  issuer: string
  audience: string
  secret: string
  subject: string
  roles: readonly UserRole[]
  scopes: readonly Scope[]
  expiresInSeconds?: number
  nowSeconds?: number
  alg?: string
}): string {
  const now = options.nowSeconds ?? Math.floor(Date.now() / 1000)
  const header = { alg: options.alg ?? 'HS256', typ: 'JWT' }
  const payload = {
    iss: options.issuer,
    aud: options.audience,
    sub: options.subject,
    roles: [...options.roles],
    scope: options.scopes.join(' '),
    iat: now,
    exp: now + (options.expiresInSeconds ?? 3600)
  }
  const encodedHeader = Buffer.from(JSON.stringify(header)).toString('base64url')
  const encodedPayload = Buffer.from(JSON.stringify(payload)).toString('base64url')
  const signature = createHmac('sha256', options.secret)
    .update(`${encodedHeader}.${encodedPayload}`)
    .digest('base64url')
  return `${encodedHeader}.${encodedPayload}.${signature}`
}
