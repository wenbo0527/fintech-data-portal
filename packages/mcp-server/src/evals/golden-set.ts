import type { GoldenCase } from './types.js'

/** Golden set：与蓝图工具目录一致的代表性问法，可在 CI 中回放 */
export const DEFAULT_GOLDEN_SET: readonly GoldenCase[] = [
  {
    id: 'meta-001',
    utterance: '指标 active_user 的口径是什么',
    expectedTool: 'get_metric_definition',
    expectedArgs: { code: 'active_user' },
    expectSuccess: true,
    scenario: 'metadata',
    blocking: true
  },
  {
    id: 'meta-002',
    utterance: '帮我找一下客户相关的表',
    expectedTool: 'search_assets',
    expectedArgs: { query: '客户' },
    expectSuccess: true,
    scenario: 'metadata',
    blocking: true
  },
  {
    id: 'query-001',
    utterance: '查一下最近 7 天的活跃用户数',
    expectedTool: 'query_metrics',
    expectedArgs: { codes: ['active_user'], timeRange: '7d' },
    expectSuccess: true,
    scenario: 'query',
    blocking: true
  },
  {
    id: 'analysis-001',
    utterance: '客户 360 里这个客户的全景信息',
    expectedTool: 'get_customer_360',
    expectedArgs: { customerId: 'C1001' },
    expectSuccess: true,
    scenario: 'analysis',
    blocking: false
  },
  {
    id: 'action-001',
    utterance: '帮我申请这张表的权限',
    expectedTool: 'apply_data_permission',
    expectedArgs: { assetId: 'T1001' },
    expectSuccess: true,
    scenario: 'action',
    blocking: true
  }
]

export class GoldenSet {
  private readonly cases: Map<string, GoldenCase>

  constructor(cases: readonly GoldenCase[] = DEFAULT_GOLDEN_SET) {
    this.cases = new Map(cases.map(c => [c.id, c]))
  }

  get(id: string): GoldenCase | undefined {
    return this.cases.get(id)
  }

  list(): readonly GoldenCase[] {
    return [...this.cases.values()]
  }

  /** CI 门禁用例：全部 blocking 用例必须通过 */
  blockingCases(): readonly GoldenCase[] {
    return this.list().filter(c => c.blocking)
  }

  add(c: GoldenCase): void {
    if (this.cases.has(c.id)) throw new Error(`golden case 重复: ${c.id}`)
    this.cases.set(c.id, c)
  }
}
