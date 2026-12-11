import { describe, expect, it } from 'vitest'
import { LineageRepository } from '../src/repository.js'
import { tableLineageSeed, columnLineageSeed, tableMetadataSeed } from '../src/seed.js'
import { parseAsset } from '../src/types.js'

const repo = new LineageRepository(tableLineageSeed, columnLineageSeed, tableMetadataSeed)

describe('血缘仓库', () => {
  it('种子数据统计：6 条原生表边 + 3 条字段级派生表边', () => {
    expect(repo.stats()).toMatchObject({ tableEdges: 9, derivedTableEdges: 3, columnEdges: 10, directColumns: 5, derivedColumns: 5 })
  })

  it('表级上游追溯：dim_user 来自 3 张 ODS/日志表', () => {
    const upstream = repo.tableUpstream('dim_user', 1)
    expect(upstream.map(n => n.table).sort()).toEqual(['log_user_behavior', 'ods_customer_profile', 'ods_user_info'])
    expect(upstream[0]!.depth).toBe(1)
  })

  it('表级下游追踪：原生 + 字段级派生下游，多度可展开', () => {
    const one = repo.tableDownstream('dim_user', 1)
    const tables = one.map(n => n.table)
    expect(tables).toEqual(expect.arrayContaining(['ads_user_portrait', 'dws_risk_score', 'fact_loan_apply']))
    expect(tables).toContain('fact_user_event') // 仅存在于字段级边，由派生补齐
    // fact_loan_apply → dws_user_value 是第二度
    const two = repo.tableDownstream('dim_user', 2)
    expect(two.some(n => n.table === 'dws_user_value' && n.depth === 2)).toBe(true)
  })

  it('字段级追溯保留 transform 与 evidence', () => {
    const upstream = repo.columnUpstream('fact_loan_apply', 'id_card_no', 1)
    expect(upstream).toHaveLength(1)
    expect(upstream[0]).toMatchObject({ table: 'dim_user', column: 'id_card_no', transform: 'direct' })
    expect(upstream[0]!.evidence).toContain('JOIN')
  })

  it('字段级影响分析：递归下游 + 环路检测', () => {
    const impact = repo.impact('dim_user', 'user_id')
    expect(impact.source).toEqual({ table: 'dim_user', column: 'user_id' })
    expect(impact.totalAffected).toBeGreaterThan(0)
    expect(impact.nodes.some(n => n.table === 'fact_loan_apply' && n.column === 'user_id')).toBe(true)
    expect(impact.cycles).toBeDefined()
  })

  it('表影响分析覆盖多度下游', () => {
    const impact = repo.impact('dim_user')
    expect(impact.nodes.some(n => n.table === 'dws_user_value')).toBe(true)
  })

  it('统一查询入口：asset 支持 table.column 自动识别粒度', () => {
    expect(parseAsset('dim_user.user_id')).toEqual({ table: 'dim_user', column: 'user_id' })
    const result = repo.query({ asset: 'dim_user.id_card_no', direction: 'downstream', depth: 2 })
    expect(result.nodes.length).toBeGreaterThan(0)
    expect(result.nodes[0]!.column).toBeDefined()
  })

  it('impact 方向返回递归影响结果', () => {
    const result = repo.query({ asset: 'dim_user.user_id', direction: 'impact', depth: 2 })
    expect(result.impact).toBeDefined()
    expect(result.impact!.totalAffected).toBeGreaterThan(0)
  })

  it('lineage:// 资源读取返回上下游与元数据', () => {
    const resource = repo.readResource('lineage://dim_user')
    expect(resource.table).toBe('dim_user')
    expect(resource.metadata?.chineseName).toBe('用户维表')
    expect(resource.upstream.length).toBeGreaterThan(0)
    expect(resource.downstream.length).toBeGreaterThan(0)
  })

  it('未登记元数据的表仍可追溯血缘，但给出 note', () => {
    const resource = repo.readResource('lineage://ods_user_info')
    expect(resource.metadata).toBeUndefined()
    expect(resource.note).toContain('未在元数据目录中登记')
    expect(resource.downstream.some(n => n.table === 'dim_user')).toBe(true)
  })
})
