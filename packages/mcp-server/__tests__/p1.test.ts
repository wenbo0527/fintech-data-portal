import { describe, expect, it, vi } from 'vitest'
import { CapabilityRegistry, exampleCapabilities } from '@app/capability-registry'
import { JwtVerifier } from '../src/auth/token-verifier.js'
import { signDevToken } from '../src/auth/dev-token.js'
import { McpServer } from '../src/server.js'
import { describeTool, enforceToolBudget } from '../src/protocol/envelope.js'
import { buildDashboard } from '../src/evals/dashboard.js'
import { verifyContracts, defaultConsumerContracts } from '../src/evals/contract.js'

const ISSUER = 'https://sso.example.com'
const AUDIENCE = 'mcp://data-community'
const SECRET = 'test-secret'
const verifier = new JwtVerifier({ issuer: ISSUER, audience: AUDIENCE, secret: SECRET })
const token = signDevToken({
  issuer: ISSUER, audience: AUDIENCE, secret: SECRET,
  subject: 'u-4004', roles: ['data_admin'], scopes: ['asset:read', 'metric:read', 'search:read']
})

describe('工具描述规范', () => {
  it('describeTool 输出 when-to-use / when-not / examples / 幂等键', () => {
    const registry = new CapabilityRegistry(exampleCapabilities)
    const tool = describeTool(registry.get('apply_data_permission'))
    expect(tool.whenToUse).toContain('申请')
    expect(tool.whenNotToUse.length).toBeGreaterThan(0)
    expect(tool.examples[0]?.utterance).toContain('权限')
    expect(tool.idempotencyKey).toBe('assetId')
  })

  it('工具数量预算裁剪', () => {
    const registry = new CapabilityRegistry(exampleCapabilities)
    const tools = registry.listActive().map(describeTool)
    const result = enforceToolBudget(tools, 3)
    expect(result.tools.length).toBe(3)
    expect(result.truncated).toBe(true)
    expect(result.budget).toBe(3)
  })
})

describe('质量看板', () => {
  it('聚合指标、SLO 与延迟分布', () => {
    const snapshot = buildDashboard(
      {
        total: 2,
        toolSelectionAccuracy: 1,
        paramAccuracy: 1,
        taskSuccessRate: 0.85,
        passRate: 0.9,
        p95LatencyMs: 100,
        byScenario: { metadata: { total: 2, passRate: 0.9 } }
      },
      [
        { caseId: 'a', actualTool: 'x', actualArgs: null, success: true, latencyMs: 10 },
        { caseId: 'b', actualTool: 'y', actualArgs: null, success: true, latencyMs: 100 }
      ],
      [0.8, 0.85, 0.9],
      ['a', 'a', 'b']
    )
    expect(snapshot.slo.toolSelectionMet).toBe(true)
    expect(snapshot.slo.taskSuccessMet).toBe(false)
    expect(snapshot.latency.p95).toBe(100)
    expect(snapshot.topFailures[0]).toEqual({ caseId: 'a', failures: 2 })
    expect(snapshot.passRateTrend).toEqual([0.8, 0.85, 0.9])
  })
})

describe('Consumer-driven 契约测试', () => {
  it('契约满足时无违规', () => {
    const registry = new CapabilityRegistry(exampleCapabilities)
    expect(verifyContracts(defaultConsumerContracts, registry.list())).toEqual([])
  })

  it('工具删除/版本回退/scope 移除被拦截', () => {
    const registry = new CapabilityRegistry(exampleCapabilities)
    const downgraded = registry.list().map(c =>
      c.id === 'search_assets' ? { ...c, version: '0.9.0', requiredScopes: ['asset:read' as const] } : c
    ).filter(c => c.id !== 'query_metrics')
    const violations = verifyContracts(defaultConsumerContracts, downgraded)
    expect(violations.some(v => v.toolId === 'query_metrics' && v.reason.includes('删除'))).toBe(true)
    expect(violations.some(v => v.toolId === 'search_assets' && v.reason.includes('版本回退'))).toBe(true)
    expect(violations.some(v => v.toolId === 'search_assets' && v.reason.includes('scope 被移除'))).toBe(true)
  })
})

describe('describe 包含完整工具描述', () => {
  it('initialize 返回 when-to-use 与 examples', () => {
    const registry = new CapabilityRegistry(exampleCapabilities)
    const server = new McpServer({ registry, verifier, audit: vi.fn(), handlers: {} })
    const described = server.describe({ elicitation: true, structuredOutput: true }, ['2025-06-18'])
    const tool = described.tools.find(t => t.name === 'get_metric_definition')
    expect(tool?.whenToUse).toBeTruthy()
    expect(tool?.examples.length).toBeGreaterThan(0)
  })
})
