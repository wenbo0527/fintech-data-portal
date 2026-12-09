import { describe, expect, it, vi } from 'vitest'
import { CapabilityRegistry, exampleCapabilities } from '@app/capability-registry'
import { JwtVerifier } from '../src/auth/token-verifier.js'
import { authorize } from '../src/auth/authorize.js'
import { AuthError } from '../src/auth/errors.js'
import { signDevToken } from '../src/auth/dev-token.js'
import { McpServer } from '../src/server.js'
import type { AuditEntry } from '../src/server.js'

const ISSUER = 'https://sso.example.com'
const AUDIENCE = 'mcp://data-community'
const SECRET = 'test-secret'

const verifier = new JwtVerifier({ issuer: ISSUER, audience: AUDIENCE, secret: SECRET })

function token(overrides: Partial<Parameters<typeof signDevToken>[0]> = {}) {
  return signDevToken({
    issuer: ISSUER,
    audience: AUDIENCE,
    secret: SECRET,
    subject: 'u-1001',
    roles: ['data_engineer'],
    scopes: ['asset:read', 'metric:read', 'search:read', 'lineage:read', 'quality:write'],
    ...overrides
  })
}

describe('JwtVerifier', () => {
  it('接受合法 token 并提取 scope/role', () => {
    const ctx = verifier.verify(token(), 1_700_000_000_000)
    expect(ctx.subject).toBe('u-1001')
    expect(ctx.scopes).toContain('metric:read')
    expect(ctx.roles).toContain('data_engineer')
    expect(ctx.audience).toBe(AUDIENCE)
  })

  it('拒绝过期 token', () => {
    const nowSeconds = 1_700_000_000
    const expired = token({ nowSeconds, expiresInSeconds: -10 })
    try {
      verifier.verify(expired, nowSeconds * 1000)
      throw new Error('应当被拒绝')
    } catch (error) {
      expect((error as AuthError).code).toBe('TOKEN_EXPIRED')
    }
  })

  it('拒绝签发给下游服务的 token（禁止 passthrough）', () => {
    const downstream = token({ audience: 'api://report-monitor' })
    try {
      verifier.verify(downstream, 1_700_000_000_000)
      throw new Error('应当被拒绝')
    } catch (error) {
      expect(error).toBeInstanceOf(AuthError)
      expect((error as AuthError).code).toBe('TOKEN_PASSTHROUGH_FORBIDDEN')
    }
  })

  it('拒绝 alg=none 算法降级攻击', () => {
    const downgraded = token({ alg: 'none' })
    try {
      verifier.verify(downgraded, 1_700_000_000_000)
      throw new Error('应当被拒绝')
    } catch (error) {
      expect((error as AuthError).code).toBe('UNSUPPORTED_ALG')
    }
  })

  it('拒绝错误签发方', () => {
    const wrongIssuer = token({ issuer: 'https://evil.example.com' })
    try {
      verifier.verify(wrongIssuer, 1_700_000_000_000)
      throw new Error('应当被拒绝')
    } catch (error) {
      expect((error as AuthError).code).toBe('INVALID_ISSUER')
    }
  })

  it('拒绝篡改签名的 token', () => {
    const tampered = `${token().slice(0, -4)}abcd`
    try {
      verifier.verify(tampered, 1_700_000_000_000)
      throw new Error('应当被拒绝')
    } catch (error) {
      expect((error as AuthError).code).toBe('INVALID_SIGNATURE')
    }
  })
})

describe('authorize', () => {
  const registry = new CapabilityRegistry(exampleCapabilities)
  const context = {
    subject: 'u-1001',
    roles: ['data_engineer' as const],
    scopes: ['asset:read', 'metric:read', 'search:read', 'lineage:read', 'quality:write'] as const,
    audience: AUDIENCE,
    issuer: ISSUER,
    expiresAt: 1_700_003_600_000
  }

  it('scope 不足时拒绝', () => {
    const decision = authorize({
      capability: registry.get('query_metrics'),
      context
    })
    expect(decision.allowed).toBe(false)
    if (!decision.allowed) expect(decision.code).toBe('INSUFFICIENT_SCOPE')
  })

  it('写操作关闭 dry_run 时必须二次确认', () => {
    const decision = authorize({
      capability: registry.get('apply_data_permission'),
      context: { ...context, scopes: [...context.scopes, 'permission:write'] },
      dryRun: false
    })
    expect(decision.allowed).toBe(false)
    if (!decision.allowed) expect(decision.code).toBe('CONFIRMATION_REQUIRED')
  })

  it('写操作保持 dry_run 时允许预览', () => {
    const decision = authorize({
      capability: registry.get('apply_data_permission'),
      context: { ...context, scopes: [...context.scopes, 'permission:write'] }
    })
    expect(decision.allowed).toBe(true)
    if (decision.allowed) expect(decision.effectiveDryRun).toBe(true)
  })

  it('废弃能力被拒绝并提示替代能力', () => {
    const deprecated = registry.register({
      id: 'old_metric_query',
      version: '1.0.0',
      title: '旧指标查询',
      description: '已废弃',
      layer: 'L3',
      primitive: 'tool',
      whenToUse: '已废弃工具，不应使用',
      requiredScopes: ['metric:read'],
      owner: 'data-platform',
      dryRun: false,
      audit: 'read',
      handler: 'legacy',
      deprecated: true,
      replacement: 'query_metrics'
    })
    const decision = authorize({ capability: deprecated, context })
    expect(decision.allowed).toBe(false)
    if (!decision.allowed) expect(decision.code).toBe('CAPABILITY_DEPRECATED')
  })
})

describe('McpServer.handleToolCall', () => {
  const audit = vi.fn((_entry: AuditEntry) => {})
  const registry = new CapabilityRegistry(exampleCapabilities)
  const server = new McpServer({
    registry,
    verifier,
    audit,
    handlers: {
      get_metric_definition: (args) => ({ code: args.code, definition: '口径示例' }),
      apply_data_permission: (args, context) => ({ requestedBy: context.subject, assetId: args.assetId })
    }
  })

  it('合法调用返回数据并写入审计', async () => {
    const result = await server.handleToolCall({
      toolName: 'get_metric_definition',
      token: token(),
      args: { code: 'active_user' }
    })
    expect(result.ok).toBe(true)
    expect(audit).toHaveBeenCalledWith(expect.objectContaining({
      subject: 'u-1001',
      toolName: 'get_metric_definition',
      allowed: true
    }))
  })

  it('handler 拿不到原始 token（禁止 passthrough）', async () => {
    let receivedContext: unknown
    const spyServer = new McpServer({
      registry,
      verifier,
      audit: () => {},
      handlers: {
        search_assets: (_args, context) => {
          receivedContext = context
          return { ok: true }
        }
      }
    })
    await spyServer.handleToolCall({
      toolName: 'search_assets',
      token: token(),
      args: { query: '客户' }
    })
    expect(receivedContext).toBeDefined()
    expect(JSON.stringify(receivedContext)).not.toContain('eyJ')
  })

  it('拒绝未注册工具', async () => {
    const result = await server.handleToolCall({
      toolName: 'unknown_tool',
      token: token(),
      args: {}
    })
    expect(result).toMatchObject({ ok: false, code: 'TOOL_NOT_FOUND' })
  })
})
