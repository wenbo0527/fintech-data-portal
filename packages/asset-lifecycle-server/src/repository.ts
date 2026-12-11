import { lifecycleAssetSchema, ALLOWED_TRANSITIONS, MIN_REJECT_REASON_LENGTH } from './types.js'
import type {
  LifecycleAsset, LifecycleStatus, ReadinessReport, OfflineImpact, ReviewDecision
} from './types.js'

export class LifecycleError extends Error {
  constructor(message: string, readonly code: string = 'INVALID_TRANSITION') {
    super(message)
    this.name = 'LifecycleError'
  }
}

/**
 * 资产生命周期仓库：归一状态机 + 上线前预检 + 审批 + 下线影响检查。
 *
 * 关键：所有写操作在本仓库只产生"意图 + 结果"，真正的 dryRun / confirmed 门禁
 * 由 McpServer.authorize 统一执行——Skill 与 AI 工具都不能绕过。
 */
export class AssetLifecycleRepository {
  private readonly assets = new Map<string, LifecycleAsset>()

  constructor(seed: readonly LifecycleAsset[] = []) {
    for (const item of seed) {
      const parsed = lifecycleAssetSchema.parse(item)
      this.assets.set(parsed.id, parsed)
    }
  }

  get(id: string): LifecycleAsset | undefined {
    return this.assets.get(id)
  }

  list(status?: LifecycleStatus): readonly LifecycleAsset[] {
    const all = [...this.assets.values()]
    return status ? all.filter(a => a.status === status) : all
  }

  /** 上线前预检：三项硬性（元数据/血缘/质量≥60）+ 两项软性（权限/分级） */
  checkReadiness(id: string): ReadinessReport {
    const asset = this.require(id)
    const checks = [
      {
        key: 'metadata', name: '元数据完整性（描述 + owner）', hard: true,
        passed: asset.metadataComplete && Boolean(asset.description && asset.owner),
        message: asset.metadataComplete ? '描述与 owner 齐全' : '缺少描述或负责人'
      },
      {
        key: 'lineage', name: '血缘可追溯', hard: true,
        passed: asset.lineageTraced,
        message: asset.lineageTraced ? '上下游血缘已登记' : '未登记上下游血缘，无法追溯'
      },
      {
        key: 'quality', name: '质量基线 ≥ 60', hard: true,
        passed: asset.qualityScore >= 60,
        message: `综合质量分 ${asset.qualityScore}，门槛 60`
      },
      {
        key: 'permission', name: '权限策略配置', hard: false,
        passed: asset.permissionConfigured,
        message: asset.permissionConfigured ? '权限策略已配置' : '未配置权限，上线后仅 owner 可见'
      },
      {
        key: 'sensitivity', name: '字段分级标签', hard: false,
        passed: asset.sensitivityLabeled,
        message: asset.sensitivityLabeled ? '字段分级已完成' : '字段尚未分级，建议完成后上线'
      }
    ]

    return {
      asset: id,
      ready: checks.filter(c => c.hard).every(c => c.passed),
      checks,
      hardFailures: checks.filter(c => c.hard && !c.passed).map(c => `${c.name}: ${c.message}`),
      softWarnings: checks.filter(c => !c.hard && !c.passed).map(c => c.message)
    }
  }

  /** 下线影响面：下游在线资产 + 在线服务，有引用则强制下线需二次确认 */
  checkOfflineImpact(id: string): OfflineImpact {
    const asset = this.require(id)
    const downstreamOnline = asset.downstreamAssets.filter(down => this.assets.get(down)?.status === 'online')
    return {
      asset: id,
      downstreamAssets: downstreamOnline,
      onlineServices: [...asset.onlineServices],
      requiresForce: downstreamOnline.length > 0 || asset.onlineServices.length > 0
    }
  }

  /** 提交上线申请（offline → reviewing），带预检快照 */
  submitForReview(id: string, actor: string): { asset: LifecycleAsset; readiness: ReadinessReport } {
    const asset = this.require(id)
    const readiness = this.checkReadiness(id)
    if (!readiness.ready) {
      throw new LifecycleError(`上线预检未通过：${readiness.hardFailures.join('；')}`, 'READINESS_FAILED')
    }
    if (asset.status !== 'offline') {
      throw new LifecycleError(`仅未上线资产可提交审核，当前状态: ${asset.status}`)
    }
    this.transition(id, 'reviewing', actor, '提交上线申请')
    return { asset: this.require(id), readiness }
  }

  /** 审核（reviewing → online / offline），驳回原因至少 5 字 */
  review(id: string, decision: ReviewDecision, actor: string, reason?: string): LifecycleAsset {
    const asset = this.require(id)
    if (asset.status !== 'reviewing') {
      throw new LifecycleError(`仅审核中资产可审核，当前状态: ${asset.status}`)
    }
    if (decision === 'reject') {
      if (!reason || reason.trim().length < MIN_REJECT_REASON_LENGTH) {
        throw new LifecycleError(`驳回原因至少 ${MIN_REJECT_REASON_LENGTH} 字`, 'REJECT_REASON_TOO_SHORT')
      }
      return this.transition(id, 'offline', actor, '审核驳回', reason)
    }
    return this.transition(id, 'online', actor, '审核通过并上线')
  }

  /** 下线（online → retired），有下游引用必须 force=true */
  offline(id: string, actor: string, force = false, comment?: string): LifecycleAsset {
    const asset = this.require(id)
    if (asset.status !== 'online') {
      throw new LifecycleError(`仅已上线资产可下线，当前状态: ${asset.status}`)
    }
    const impact = this.checkOfflineImpact(id)
    if (impact.requiresForce && !force) {
      throw new LifecycleError(
        `下线影响 ${impact.downstreamAssets.length} 个下游资产和 ${impact.onlineServices.length} 个在线服务，需 force=true 二次确认`,
        'OFFLINE_IMPACT_REQUIRES_FORCE'
      )
    }
    return this.transition(id, 'retired', actor, '下线', comment)
  }

  /** 恢复上线（retired → online） */
  restore(id: string, actor: string): LifecycleAsset {
    return this.transition(id, 'online', actor, '恢复上线')
  }

  /** 逻辑删除（retired → deleted） */
  delete(id: string, actor: string): LifecycleAsset {
    return this.transition(id, 'deleted', actor, '逻辑删除')
  }

  private require(id: string): LifecycleAsset {
    const asset = this.assets.get(id)
    if (!asset) throw new LifecycleError(`资产不存在: ${id}`, 'ASSET_NOT_FOUND')
    return asset
  }

  private transition(
    id: string, to: LifecycleStatus, actor: string, action: string, comment?: string
  ): LifecycleAsset {
    const asset = this.require(id)
    if (!ALLOWED_TRANSITIONS[asset.status].includes(to)) {
      throw new LifecycleError(`非法状态流转: ${asset.status} → ${to}`)
    }
    const next: LifecycleAsset = {
      ...asset,
      status: to,
      history: [...asset.history, { at: Date.now(), actor, action, from: asset.status, to, comment }]
    }
    this.assets.set(id, next)
    return next
  }
}
