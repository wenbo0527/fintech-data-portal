import { describe, expect, it, vi } from 'vitest'
import { CapabilityRegistry, exampleCapabilities } from '@app/capability-registry'
import { JwtVerifier } from '../src/auth/token-verifier.js'
import { signDevToken } from '../src/auth/dev-token.js'
import { McpServer } from '../src/server.js'
import { GoldenSet, DEFAULT_GOLDEN_SET } from '../src/evals/golden-set.js'
import { DeterministicJudge, scoreParamAccuracy, scoreCase } from '../src/evals/scorers.js'
import { computeMetrics, checkGate } from '../src/evals/metrics.js'
import { runEvaluation, createServerReplay } from '../src/evals/runner.js'
import { InMemoryTracer } from '../src/telemetry/tracer.js'
import { GENAI_ATTRS } from '../src/telemetry/types.js'

const ISSUER = 'https://sso.example.com'
const AUDIENCE = 'mcp://data-community'
const SECRET = 'test-secret'
const verifier = new JwtVerifier({ issuer: ISSUER, audience: AUDIENCE, secret: SECRET })
const token = signDevToken({
  issuer: ISSUER,
  audience: AUDIENCE,
  secret: SECRET,
  subject: 'u-3003',
  roles: ['data_admin'],
  scopes: ['asset:read', 'metric:read', 'search:read', 'lineage:read', 'customer:read', 'query:execute', 'permission:write']
})

describe('Golden set', () => {
  it('加载默认用例并提供 blocking 子集', () => {
    const set = new GoldenSet()
    expect(set.list().length).toBe(DEFAULT_GOLDEN_SET.length)
    expect(set.blockingCases().length).toBeLessThan(set.list().length)
    expect(set.get('meta-001')?.expectedTool).toBe('get_metric_definition')
  })

  it('拒绝重复用例', () => {
    const set = new GoldenSet()
    expect(() => set.add(DEFAULT_GOLDEN_SET[0]!)).toThrow()
  })
})

describe('评分器', () => {
  it('参数正确率：精确/包含/数组匹配', () => {
    expect(scoreParamAccuracy({ code: 'abc' }, { code: 'abc' })).toBe(1)
    expect(scoreParamAccuracy({ query: '客户' }, { query: '客户全景' })).toBe(1)
    expect(scoreParamAccuracy({ codes: ['a', 'b'] }, { codes: ['a', 'b', 'c'] })).toBe(1)
    expect(scoreParamAccuracy({ code: 'x' }, null)).toBe(0)
  })

  it('综合评分与通过判定', async () => {
    const testCase = DEFAULT_GOLDEN_SET[0]!
    const score = await scoreCase(testCase, {
      caseId: testCase.id,
      actualTool: 'get_metric_definition',
      actualArgs: { code: 'active_user' },
      success: true,
      latencyMs: 12,
      resultFacts: { code: 'active_user' }
    }, new DeterministicJudge())
    expect(score.toolSelection).toBe(1)
    expect(score.passed).toBe(true)
    expect(score.score).toBeGreaterThan(0.9)
  })

  it('工具选错时不通过', async () => {
    const testCase = DEFAULT_GOLDEN_SET[0]!
    const score = await scoreCase(testCase, {
      caseId: testCase.id,
      actualTool: 'search_assets',
      actualArgs: {},
      success: false,
      latencyMs: 5
    })
    expect(score.passed).toBe(false)
  })
})

describe('指标计算与 CI 门禁', () => {
  it('计算工具选择/参数/成功率与 P95', () => {
    const cases = DEFAULT_GOLDEN_SET.slice(0, 2)
    const scores = cases.map(c => ({
      caseId: c.id,
      toolSelection: 1,
      paramAccuracy: 1,
      taskSuccess: 1,
      score: 1,
      passed: true
    }))
    const metrics = computeMetrics(
      scores,
      [{ caseId: cases[0]!.id, actualTool: '', actualArgs: null, success: true, latencyMs: 10 },
       { caseId: cases[1]!.id, actualTool: '', actualArgs: null, success: true, latencyMs: 100 }],
      cases
    )
    expect(metrics.toolSelectionAccuracy).toBe(1)
    expect(metrics.passRate).toBe(1)
    expect(metrics.p95LatencyMs).toBe(100)
    expect(metrics.byScenario['metadata']?.total).toBe(2)
  })

  it('blocking 用例失败时门禁不通过', () => {
    const gate = checkGate(
      [{ caseId: 'meta-001', toolSelection: 0, paramAccuracy: 0, taskSuccess: 0, score: 0, passed: false }],
      DEFAULT_GOLDEN_SET
    )
    expect(gate.passed).toBe(false)
    expect(gate.failedCases).toContain('meta-001')
  })
})

describe('端到端回放评估', () => {
  it('全部回放成功时门禁通过', async () => {
    const registry = new CapabilityRegistry(exampleCapabilities)
    const server = new McpServer({
      registry,
      verifier,
      audit: vi.fn(),
      handlers: {
        get_metric_definition: () => ({ code: 'active_user' }),
        search_assets: () => ({ total: 3 }),
        query_metrics: () => ({ rows: [1] }),
        apply_data_permission: () => ({ requestId: 'R1' })
      }
    })
    const smallSet = new GoldenSet(DEFAULT_GOLDEN_SET.filter(c => c.id !== 'analysis-001'))
    const report = await runEvaluation({
      goldenSet: smallSet,
      replay: createServerReplay({ server, registry, context: {
        subject: 'u-3003', roles: ['data_admin'],
        scopes: ['asset:read', 'metric:read', 'search:read', 'query:execute', 'permission:write'],
        audience: AUDIENCE, issuer: ISSUER, expiresAt: Date.now() + 3600_000
      }, token })
    })
    expect(report.scores.length).toBe(4)
    expect(report.gate.passed).toBe(true)
    expect(report.metrics.passRate).toBe(1)
  })
})

describe('Tracing', () => {
  it('工具调用产生带 GenAI 属性的 span 与事件', async () => {
    const tracer = new InMemoryTracer()
    const registry = new CapabilityRegistry(exampleCapabilities)
    const server = new McpServer({
      registry,
      verifier,
      audit: vi.fn(),
      handlers: { get_metric_definition: () => ({ code: 'active_user' }) },
      tracer,
      sessionId: 'session-1'
    })
    const result = await server.handleToolCall({
      toolName: 'get_metric_definition',
      token,
      args: { code: 'active_user' }
    })
    expect(result.ok).toBe(true)
    const spans = tracer.finishedSpans()
    expect(spans.length).toBeGreaterThanOrEqual(1)
    const toolSpan = spans.find(s => s.name === 'mcp.tool.call')
    expect(toolSpan?.status).toBe('OK')
    expect(toolSpan?.attributes[GENAI_ATTRS.TOOL_NAME]).toBe('get_metric_definition')
    expect(toolSpan?.attributes[GENAI_ATTRS.SESSION_ID]).toBe('session-1')
    expect(toolSpan?.attributes[GENAI_ATTRS.DURATION_MS]).toBeGreaterThanOrEqual(0)
    expect(toolSpan?.events.some(e => e.name === 'tool.executed')).toBe(true)
  })

  it('失败调用记录错误码', async () => {
    const tracer = new InMemoryTracer()
    const registry = new CapabilityRegistry(exampleCapabilities)
    const server = new McpServer({
      registry, verifier, audit: vi.fn(), handlers: {}, tracer
    })
    await server.handleToolCall({
      toolName: 'unknown_tool', token, args: {}
    })
    const toolSpan = tracer.finishedSpans().find(s => s.name === 'mcp.tool.call')
    expect(toolSpan?.status).toBe('ERROR')
    expect(toolSpan?.attributes[GENAI_ATTRS.ERROR_CODE]).toBe('TOOL_NOT_FOUND')
  })
})
