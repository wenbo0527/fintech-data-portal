import { describe, expect, it } from 'vitest'
import { AssetLifecycleRepository, LifecycleError } from '../src/repository.js'
import { lifecycleSeed } from '../src/seed.js'
import {
  ALLOWED_TRANSITIONS, SHELF_TO_LIFECYCLE, LIFECYCLE_TO_SHELF
} from '../src/types.js'

const repo = () => new AssetLifecycleRepository(lifecycleSeed)

describe('状态机归一', () => {
  it('shelf 三态与生命周期五态双向映射自洽', () => {
    for (const [shelf, lifecycle] of Object.entries(SHELF_TO_LIFECYCLE)) {
      expect(LIFECYCLE_TO_SHELF[lifecycle]).toBe(shelf)
    }
  })

  it('状态流转遵循五态约束', () => {
    expect(ALLOWED_TRANSITIONS.offline).toContain('reviewing')
    expect(ALLOWED_TRANSITIONS.reviewing).toContain('online')
    expect(ALLOWED_TRANSITIONS.online).toContain('retired')
    expect(ALLOWED_TRANSITIONS.deleted).toHaveLength(0)
  })
})

describe('上线前预检闸门', () => {
  it('质量 58 分的资产被硬性拦截', () => {
    const result = repo().checkReadiness('dws_loan_overdue')
    expect(result.ready).toBe(false)
    expect(result.hardFailures.some(f => f.includes('质量基线'))).toBe(true)
    expect(result.softWarnings.some(w => w.includes('权限'))).toBe(true)
  })

  it('合格资产预检通过', () => {
    const result = repo().checkReadiness('dws_user_value')
    expect(result.ready).toBe(true)
    expect(result.hardFailures).toHaveLength(0)
  })

  it('预检不通过时提交审核被拒绝', () => {
    expect(() => repo().submitForReview('dws_loan_overdue', 'engineer-a'))
      .toThrow(LifecycleError)
  })
})

describe('审批流', () => {
  it('offline → reviewing → online 完整流转并留痕', () => {
    // dws_loan_overdue 质量 58 不达标，先构造质量达标版本验证流转
    const qualified = lifecycleSeed.map(a =>
      a.id === 'dws_loan_overdue' ? { ...a, qualityScore: 75, permissionConfigured: true } : a
    )
    const r = new AssetLifecycleRepository(qualified)
    const submitted = r.submitForReview('dws_loan_overdue', 'engineer-a')
    expect(submitted.asset.status).toBe('reviewing')
    expect(submitted.readiness.ready).toBe(true)

    const approved = r.review('dws_loan_overdue', 'approve', 'admin-a')
    expect(approved.status).toBe('online')
    expect(approved.history.map(h => h.action)).toEqual(
      expect.arrayContaining(['提交上线申请', '审核通过并上线'])
    )
  })

  it('审核中资产可审核通过，记录审核人', () => {
    const r = repo()
    const approved = r.review('dws_user_value', 'approve', 'admin-a')
    expect(approved.status).toBe('online')
    expect(approved.history.at(-1)).toMatchObject({ actor: 'admin-a', action: '审核通过并上线' })
  })

  it('驳回原因少于 5 字被拒绝', () => {
    expect(() => repo().review('dws_user_value', 'reject', 'admin-a', '不行'))
      .toThrow(/至少 5 字/)
  })

  it('驳回回到 offline 并记录原因', () => {
    const rejected = repo().review('dws_user_value', 'reject', 'admin-a', '血缘缺失需补齐')
    expect(rejected.status).toBe('offline')
    expect(rejected.history.at(-1)?.comment).toContain('血缘缺失')
  })
})

describe('下线影响检查', () => {
  it('有下游在线资产与服务时必须 force', () => {
    const r = repo()
    const impact = r.checkOfflineImpact('dim_user')
    expect(impact.downstreamAssets).toContain('fact_loan_apply')
    expect(impact.onlineServices).toContain('user-360-api')
    expect(impact.requiresForce).toBe(true)
    expect(() => r.offline('dim_user', 'admin-a')).toThrow(/force=true/)
  })

  it('force=true 后下线成功并留痕', () => {
    const r = repo()
    const retired = r.offline('dim_user', 'admin-a', true, '服务迁移完成')
    expect(retired.status).toBe('retired')
    expect(retired.history.at(-1)?.comment).toBe('服务迁移完成')
  })

  it('retired → online 恢复；retired → deleted 逻辑删除', () => {
    // 种子中 shumei.device_fingerprint 已是 retired
    expect(repo().restore('shumei.device_fingerprint', 'admin-a').status).toBe('online')
    expect(repo().delete('shumei.device_fingerprint', 'admin-a').status).toBe('deleted')
  })

  it('非法流转被拒绝', () => {
    const r = repo()
    expect(() => r.review('dim_user', 'approve', 'admin-a')).toThrow(LifecycleError)
    expect(() => r.restore('dim_user', 'admin-a')).toThrow(LifecycleError)
  })
})
