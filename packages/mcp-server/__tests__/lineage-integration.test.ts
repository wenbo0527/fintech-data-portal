import { describe, expect, it } from 'vitest'
import { createRuntimeServer } from '../src/bin.js'
import { signDevToken } from '../src/auth/dev-token.js'
import type { Scope } from '@app/capability-registry'

const ISSUER = 'https://sso.example.com'
const AUDIENCE = 'mcp://data-community'
const SECRET = 'dev-only-secret'

function token(scopes: Scope[]): string {
  return signDevToken({
    issuer: ISSUER, audience: AUDIENCE, secret: SECRET,
    subject: 'u-lineage-test', roles: ['risk_analyst'], scopes
  })
}

const READ_TOKEN = token(['lineage:read', 'asset:read', 'metric:read'])
const NO_SCOPE_TOKEN = token(['metric:read'])

describe('血缘能力端到端', () => {
  const server = createRuntimeServer()

  it('tools/list 暴露能力，含两个新增 L1 工具', () => {
    const tools = server.describe().tools
    expect(tools.length).toBeGreaterThanOrEqual(7)
    expect(tools.map(t => t.name)).toEqual(expect.arrayContaining(['get_lineage', 'get_table_metadata']))
  })

  it('get_lineage 返回真实血缘数据（不是 demo handler）', async () => {
    const result = await server.handleToolCall({
      toolName: 'get_lineage',
      token: READ_TOKEN,
      args: { asset: 'dim_user', direction: 'upstream', depth: 1 }
    })
    expect(result.ok).toBe(true)
    if (!result.ok) return
    const data = result.data as { nodes: Array<{ table: string }>; source: string }
    expect(data.nodes.map(n => n.table)).toEqual(expect.arrayContaining(['ods_user_info', 'log_user_behavior']))
    expect(data.source).toContain('lineage-server')
  })

  it('get_lineage 字段级影响分析返回递归结果', async () => {
    const result = await server.handleToolCall({
      toolName: 'get_lineage',
      token: READ_TOKEN,
      args: { asset: 'dim_user.user_id', direction: 'impact', depth: 3 }
    })
    expect(result.ok).toBe(true)
    if (!result.ok) return
    const data = result.data as { impact: { totalAffected: number; nodes: Array<{ table: string }> } }
    expect(data.impact.totalAffected).toBeGreaterThan(0)
    expect(data.impact.nodes.some(n => n.table === 'fact_loan_apply')).toBe(true)
  })

  it('get_table_metadata 返回字段、口径与上下游摘要', async () => {
    const result = await server.handleToolCall({
      toolName: 'get_table_metadata', token: READ_TOKEN, args: { table: 'dim_user' }
    })
    expect(result.ok).toBe(true)
    if (!result.ok) return
    const data = result.data as {
      found: boolean
      metadata: { chineseName: string; fields: unknown[] }
      upstream: string[]
    }
    expect(data.found).toBe(true)
    expect(data.metadata.chineseName).toBe('用户维表')
    expect(data.metadata.fields.length).toBeGreaterThan(0)
    expect(data.upstream).toContain('ods_user_info')
  })

  it('resources/list 暴露 lineage:// 动态资源', async () => {
    const resources = await server.listResources(READ_TOKEN)
    expect(resources.some(r => r.uri.startsWith('lineage://'))).toBe(true)
  })

  it('resources/read 读取 lineage://dim_user 的真实上下游', async () => {
    const result = await server.readResource('lineage://dim_user', READ_TOKEN)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    const data = result.data as {
      table: string
      upstream: unknown[]
      downstream: unknown[]
      metadata?: { chineseName: string }
    }
    expect(data.table).toBe('dim_user')
    expect(data.upstream.length).toBeGreaterThan(0)
    expect(data.downstream.length).toBeGreaterThan(0)
    expect(data.metadata?.chineseName).toBe('用户维表')
  })

  it('无 lineage:read scope 时工具调用被拒绝', async () => {
    const result = await server.handleToolCall({
      toolName: 'get_lineage', token: NO_SCOPE_TOKEN, args: { asset: 'dim_user' }
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.message).toMatch(/scope|权限/i)
  })

  it('无 lineage:read scope 时资源读取被拒绝', async () => {
    const result = await server.readResource('lineage://dim_user', NO_SCOPE_TOKEN)
    expect(result.ok).toBe(false)
  })
})
