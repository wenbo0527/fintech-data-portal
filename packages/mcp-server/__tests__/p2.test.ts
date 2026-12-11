import { describe, expect, it, vi } from 'vitest'
import { CapabilityRegistry, exampleCapabilities } from '@app/capability-registry'
import { JwtVerifier } from '../src/auth/token-verifier.js'
import { signDevToken } from '../src/auth/dev-token.js'
import { McpServer } from '../src/server.js'
import { McpGateway, DuplicatePrefixError } from '../src/gateway/index.js'
import { buildDashboard } from '../src/evals/dashboard.js'
import { detectSloViolations, detectConsecutiveViolations, suggestActions } from '../src/operations/index.js'
import type { DashboardSnapshot } from '../src/evals/dashboard.js'

const ISSUER = 'https://sso.example.com'
const AUDIENCE = 'mcp://data-community'
const SECRET = 'test-secret'
const verifier = new JwtVerifier({ issuer: ISSUER, audience: AUDIENCE, secret: SECRET })
const token = signDevToken({
  issuer: ISSUER, audience: AUDIENCE, secret: SECRET,
  subject: 'u-5005', roles: ['data_admin'],
  scopes: ['asset:read', 'metric:read', 'search:read', 'query:execute', 'permission:write']
})
const context = {
  subject: 'u-5005', roles: ['data_admin' as const],
  scopes: ['asset:read', 'metric:read', 'search:read', 'query:execute'] as const,
  audience: AUDIENCE, issuer: ISSUER, expiresAt: Date.now() + 3600_000
}

function makeServer(registry: CapabilityRegistry) {
  return new McpServer({
    registry,
    verifier,
    audit: vi.fn(),
    handlers: { get_metric_definition: () => ({ code: 'active_user' }) }
  })
}

describe('多 Server 组合网关', () => {
  it('工具名命名空间隔离与路由', async () => {
    const regA = new CapabilityRegistry(exampleCapabilities.slice(0, 1))
    const regB = new CapabilityRegistry(exampleCapabilities.slice(1, 2))
    const gateway = new McpGateway()
    gateway.register({ prefix: 'dca', server: makeServer(regA), registry: regA, description: '数据社区' })
    gateway.register({ prefix: 'mon', server: makeServer(regB), registry: regB, description: '监控' })

    const resolved = gateway.resolve('dca__get_metric_definition')
    expect(resolved.entry.prefix).toBe('dca')
    expect(resolved.toolName).toBe('get_metric_definition')

    const result = await gateway.handleToolCall({
      toolName: 'dca__get_metric_definition', token, args: { code: 'active_user' }
    })
    expect(result.ok).toBe(true)

    const tools = gateway.listTools(context)
    expect(tools.some(t => t.namespacedName === 'dca__get_metric_definition')).toBe(true)
    expect(tools.some(t => t.namespacedName === 'mon__search_assets')).toBe(true)
  })

  it('未知 Server 返回错误', async () => {
    const gateway = new McpGateway()
    const result = await gateway.handleToolCall({ toolName: 'unknown__x', token, args: {} })
    expect(result).toMatchObject({ ok: false, code: 'UNKNOWN_SERVER' })
  })

  it('拒绝重复前缀', () => {
    const registry = new CapabilityRegistry(exampleCapabilities)
    const gateway = new McpGateway()
    gateway.register({ prefix: 'dca', server: makeServer(registry), registry, description: 'A' })
    expect(() => gateway.register({ prefix: 'dca', server: makeServer(registry), registry, description: 'B' }))
      .toThrow(DuplicatePrefixError)
  })

  it('describe 聚合多 Server 信息', () => {
    const registry = new CapabilityRegistry(exampleCapabilities)
    const gateway = new McpGateway()
    gateway.register({ prefix: 'dca', server: makeServer(registry), registry, description: '数据社区' })
    const described = gateway.describe({ elicitation: true }, ['2025-06-18'])
    expect(described.servers.length).toBe(1)
    expect(described.capabilities.protocolVersion).toBe('2025-06-18')
    expect(described.toolCount).toBe(registry.listActive().length)
  })
})

describe('SLO 运营', () => {
  function makeSnapshot(passRate: number, taskSuccessRate: number): DashboardSnapshot {
    return buildDashboard(
      {
        total: 10, toolSelectionAccuracy: 0.96, paramAccuracy: 0.9,
        taskSuccessRate, passRate, p95LatencyMs: 500,
        byScenario: {}
      },
      [], [], []
    )
  }

  it('单周期违规检测', () => {
    const alerts = detectSloViolations(makeSnapshot(0.8, 0.85))
    expect(alerts.some(a => a.target === '整体通过率')).toBe(true)
    expect(alerts.some(a => a.target === '任务成功率')).toBe(true)
  })

  it('连续违规才告警', () => {
    const bad = makeSnapshot(0.7, 0.85)
    const good = makeSnapshot(0.95, 0.95)
    expect(detectConsecutiveViolations([bad])).toEqual([])
    expect(detectConsecutiveViolations([bad, bad]).length).toBeGreaterThan(0)
    expect(detectConsecutiveViolations([bad, good, bad])).toEqual([])
  })

  it('运营建议基于失败用例与 SLO', () => {
    const snapshot = buildDashboard(
      { total: 10, toolSelectionAccuracy: 0.8, paramAccuracy: 0.9, taskSuccessRate: 0.85, passRate: 0.7, p95LatencyMs: 4000, byScenario: {} },
      [
        { caseId: 'a', actualTool: 'x', actualArgs: null, success: true, latencyMs: 4000 },
        { caseId: 'b', actualTool: 'y', actualArgs: null, success: true, latencyMs: 2000 }
      ],
      [], ['meta-001']
    )
    const suggestions = suggestActions(snapshot)
    expect(suggestions.some(s => s.includes('meta-001'))).toBe(true)
    expect(suggestions.some(s => s.includes('whenToUse'))).toBe(true)
    expect(suggestions.some(s => s.includes('慢调用'))).toBe(true)
  })
})
