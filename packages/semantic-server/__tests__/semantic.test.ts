import { describe, expect, it } from 'vitest'
import { InMemoryCaliberRepository, analyzeImpact } from '../src/caliber.js'
import { InMemoryColumnRepository, buildColumnContext } from '../src/columns.js'
import { caliberSeed, columnSeed } from '../src/seed.js'

describe('口径版本化', () => {
  it('按版本查询与历史', () => {
    const repo = new InMemoryCaliberRepository(caliberSeed)
    expect(repo.latest('active_user')?.version).toBe('1.1.0')
    expect(repo.snapshot('active_user', '1.0.0')?.formula).toContain('active = 1')
    expect(repo.history('active_user').length).toBe(2)
  })

  it('拒绝重复版本', () => {
    const repo = new InMemoryCaliberRepository()
    repo.add(caliberSeed[0]!)
    expect(() => repo.add(caliberSeed[0]!)).toThrow()
  })
})

describe('变更影响分析', () => {
  it('找出引用该指标的工具并触发回放', () => {
    const report = analyzeImpact({
      metricCode: 'active_user',
      fromVersion: '1.0.0',
      toVersion: '1.1.0',
      references: [
        { id: 'get_metric_definition', kind: 'tool', knowledgeRefs: ['metric://active_user'] },
        { id: 'query_metrics', kind: 'tool', knowledgeRefs: ['metric://active_user@v1'] },
        { id: 'search_assets', kind: 'tool', knowledgeRefs: ['asset://T1001'] },
        { id: 'metric-dashboard', kind: 'prompt', knowledgeRefs: ['metric://active_user'] }
      ]
    })
    expect(report.impacted.length).toBe(3)
    expect(report.requiresReplay).toBe(true)
    expect(report.impacted.some(i => i.id === 'search_assets')).toBe(false)
  })
})

describe('列级元数据', () => {
  it('按同义词搜索', () => {
    const repo = new InMemoryColumnRepository(columnSeed)
    expect(repo.search('客户编号')[0]?.column).toBe('user_id')
    expect(repo.byAsset('T1001').length).toBe(2)
  })

  it('构建 LLM 上下文并对敏感字段隐藏样例', () => {
    const repo = new InMemoryColumnRepository(columnSeed)
    const context = buildColumnContext(repo, 'T1001')
    expect(context).toContain('user_profile.user_id')
    expect(context).toContain('客户编号')
    expect(context).toContain('敏感字段不输出样例')
    expect(context).not.toContain('138****5678')
  })
})
