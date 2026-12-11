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
    subject: 'u-lifecycle-test', roles: ['data_admin'], scopes
  })
}

const ADMIN_TOKEN = token(['asset:read', 'lineage:read', 'quality:write', 'permission:write'])
const READ_ONLY_TOKEN = token(['asset:read', 'lineage:read'])

describe('生命周期能力端到端', () => {
  const server = createRuntimeServer()

  it('tools/list 暴露 11 个能力，含 4 个上下架工具', () => {
    const tools = server.describe().tools
    expect(tools.length).toBe(11)
    expect(tools.map(t => t.name)).toEqual(expect.arrayContaining([
      'check_asset_readiness', 'request_asset_online', 'approve_asset_online', 'offline_asset'
    ]))
  })

  it('check_asset_readiness dryRun 返回硬性拦截', async () => {
    const result = await server.handleToolCall({
      toolName: 'check_asset_readiness', token: ADMIN_TOKEN,
      args: { assetId: 'dws_loan_overdue' }
    })
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.effectiveDryRun).toBe(true)
    const data = result.data as { ready: boolean; hardFailures: string[] }
    expect(data.ready).toBe(false)
    expect(data.hardFailures.some(f => f.includes('质量基线'))).toBe(true)
  })

  it('提交上线预检不通过时 handler 报错', async () => {
    const result = await server.handleToolCall({
      toolName: 'request_asset_online', token: ADMIN_TOKEN,
      args: { assetId: 'dws_loan_overdue' }
    })
    expect(result.ok).toBe(false)
  })

  it('审核上线默认 dryRun，不实际变更状态', async () => {
    const result = await server.handleToolCall({
      toolName: 'approve_asset_online', token: ADMIN_TOKEN,
      args: { assetId: 'dws_user_value', decision: 'approve' }
    })
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.effectiveDryRun).toBe(true)
    const data = result.data as { asset: { status: string } }
    expect(data.asset.status).toBe('online')
  })

  it('关闭 dryRun 但无 confirmed 时被门禁拒绝', async () => {
    const result = await server.handleToolCall({
      toolName: 'approve_asset_online', token: ADMIN_TOKEN,
      args: { assetId: 'dws_user_value', decision: 'approve' }, dryRun: false
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.code).toBe('CONFIRMATION_REQUIRED')
  })

  it('关闭 dryRun 且 confirmed=true 时通过门禁（由 handler 决定业务结果）', async () => {
    const result = await server.handleToolCall({
      toolName: 'approve_asset_online', token: ADMIN_TOKEN,
      args: { assetId: 'dws_user_value', decision: 'approve' }, dryRun: false, confirmed: true
    })
    // 门禁已放行（不再返回 CONFIRMATION_REQUIRED）；业务结果取决于当前状态
    if (!result.ok) expect(result.code).not.toBe('CONFIRMATION_REQUIRED')
    else expect(result.effectiveDryRun).toBe(false)
  })

  it('下线有下游引用时返回影响面并拒绝（未 force）', async () => {
    const result = await server.handleToolCall({
      toolName: 'offline_asset', token: ADMIN_TOKEN,
      args: { assetId: 'dim_user' }
    })
    // dryRun 下门禁放行，但 handler 的影响检查仍会拒绝 force=false
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.message).toContain('force=true')
  })

  it('force=true 后下线成功', async () => {
    const result = await server.handleToolCall({
      toolName: 'offline_asset', token: ADMIN_TOKEN,
      args: { assetId: 'dim_user', force: true, reason: '服务迁移完成' }
    })
    expect(result.ok).toBe(true)
    if (!result.ok) return
    const data = result.data as {
      downstreamAssets: string[]
      onlineServices: string[]
      asset: { status: string; history: Array<{ comment?: string }> }
    }
    expect(data.downstreamAssets).toContain('fact_loan_apply')
    expect(data.asset.status).toBe('retired')
    expect(data.asset.history.at(-1)?.comment).toBe('服务迁移完成')
  })

  it('只读角色调用 L4 写能力被 scope 拒绝', async () => {
    const result = await server.handleToolCall({
      toolName: 'approve_asset_online', token: READ_ONLY_TOKEN,
      args: { assetId: 'dws_user_value', decision: 'approve' }
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.code).toBe('INSUFFICIENT_SCOPE')
  })
})
