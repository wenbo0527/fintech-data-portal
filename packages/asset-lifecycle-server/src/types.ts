import { z } from 'zod'

/**
 * 归一后的资产生命周期状态机。
 *
 * 背景：数字社区存在两套并存语义——
 * - shelf-store（轻量）：active / inactive / archived，无审批无版本
 * - table-catalog-store（严肃）：offline / reviewing / online / retired / deleted，带审核与检查项
 *
 * 本包以 table-catalog-store 的五态为准，并给出与 shelf-store 三态的显式映射，
 * 让 MCP L4 工具只面对一套状态语义，避免 AI 工具调用时踩到语义冲突。
 */
export const lifecycleStatusSchema = z.enum(['offline', 'reviewing', 'online', 'retired', 'deleted'])
export type LifecycleStatus = z.infer<typeof lifecycleStatusSchema>

/** shelf-store 三态 → 归一五态映射 */
export const SHELF_TO_LIFECYCLE: Record<'active' | 'inactive' | 'archived', LifecycleStatus> = {
  active: 'online',
  inactive: 'retired',   // 下架但未封存；offline 用于"从未上线"
  archived: 'deleted'    // 归档封存，仅审计可见
}

/** 归一五态 → shelf-store 三态映射（用于 UI 兼容展示） */
export const LIFECYCLE_TO_SHELF: Record<LifecycleStatus, 'active' | 'inactive' | 'archived'> = {
  offline: 'inactive',
  reviewing: 'inactive',
  online: 'active',
  retired: 'inactive',
  deleted: 'archived'
}

/** 状态流转约束：草稿/未上线 → 审核中 → 上线 → 下线 → 删除 */
export const ALLOWED_TRANSITIONS: Record<LifecycleStatus, readonly LifecycleStatus[]> = {
  offline: ['reviewing'],
  reviewing: ['online', 'offline'],
  online: ['retired'],
  retired: ['online', 'deleted'],
  deleted: []
}

/** 上线前检查项（对齐 table-catalog-store.ts:634-661 的五项闸门） */
export interface ReadinessCheck {
  key: string
  name: string
  hard: boolean
  passed: boolean
  message: string
}

export interface ReadinessReport {
  asset: string
  ready: boolean
  checks: ReadinessCheck[]
  hardFailures: string[]
  softWarnings: string[]
}

/** 下线影响面（对齐 checkOfflineRefs） */
export interface OfflineImpact {
  asset: string
  downstreamAssets: string[]
  onlineServices: string[]
  requiresForce: boolean
}

/** 生命周期变更记录 */
export interface LifecycleRecord {
  at: number
  actor: string
  action: string
  from: LifecycleStatus
  to: LifecycleStatus
  comment?: string
}

/** 可上下架资产（归一后的最小形状） */
export const lifecycleAssetSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  kind: z.enum(['table', 'metric', 'api', 'external']),
  owner: z.string().min(1),
  status: lifecycleStatusSchema,
  description: z.string().default(''),
  /** 元数据完整性：描述与 owner 是否齐全 */
  metadataComplete: z.boolean().default(true),
  /** 血缘是否可追溯（上下游非空） */
  lineageTraced: z.boolean().default(true),
  /** 质量综合分（0-100，硬性门槛 60） */
  qualityScore: z.number().min(0).max(100).default(100),
  /** 权限策略是否已配置（软性） */
  permissionConfigured: z.boolean().default(true),
  /** 字段分级是否完成（软性） */
  sensitivityLabeled: z.boolean().default(true),
  downstreamAssets: z.array(z.string()).default([]),
  onlineServices: z.array(z.string()).default([]),
  history: z.array(z.object({
    at: z.number(), actor: z.string(), action: z.string(),
    from: lifecycleStatusSchema, to: lifecycleStatusSchema, comment: z.string().optional()
  })).default([])
}).strict()
export type LifecycleAsset = z.infer<typeof lifecycleAssetSchema>

/** 审核决定 */
export const reviewDecisionSchema = z.enum(['approve', 'reject'])
export type ReviewDecision = z.infer<typeof reviewDecisionSchema>

/** 驳回原因最少字数（对齐 review.vue:189-195） */
export const MIN_REJECT_REASON_LENGTH = 5
