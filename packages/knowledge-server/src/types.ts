import { z } from 'zod'

/** 知识类型：FAQ / 使用指南 / 操作经验 / 术语释义 / 口径解读 */
export const knowledgeKindSchema = z.enum(['faq', 'guide', 'experience', 'term', 'caliber-note'])
export type KnowledgeKind = z.infer<typeof knowledgeKindSchema>

/**
 * 业务域分类（一级，≤10 个，仅用于治理：筛选 / 权限映射 / 缺口分析）。
 * 注意：分类不参与召回评分，tags 才是召回信号——分类一变召回全变是反模式。
 */
export const knowledgeCategorySchema = z.enum([
  'loan-front',    // 贷前
  'loan-after',    // 贷后
  'marketing',     // 营销
  'risk',          // 风控
  'platform',      // 数据平台
  'governance'     // 数据治理
])
export type KnowledgeCategory = z.infer<typeof knowledgeCategorySchema>

/** 知识生命周期：草稿 → 待审 → 已发布 → 归档（废弃而非删除） */
export const knowledgeStatusSchema = z.enum(['draft', 'pending', 'published', 'archived'])
export type KnowledgeStatus = z.infer<typeof knowledgeStatusSchema>

/**
 * 知识条目 schema —— 知识维护的唯一事实源形状。
 * 与能力定义的 knowledgeRefs 通过 `knowledge://{id}` 关联，内容只在此维护，不复制。
 */
export const knowledgeEntrySchema = z.object({
  id: z.string().regex(/^[a-z0-9][a-z0-9_-]*$/, 'id 需为小写下划线/连字符命名'),
  kind: knowledgeKindSchema,
  title: z.string().min(1),
  content: z.string().min(1, '知识正文不可为空'),
  /** 检索标签：业务域、场景、关键词 */
  tags: z.array(z.string()).default([]),
  /** 业务域分类（治理用，不参与召回评分） */
  category: knowledgeCategorySchema.optional(),
  /** 关联的知识引用（指标/资产/能力） */
  relatedRefs: z.array(z.string()).default([]),
  owner: z.string().min(1, '知识必须有 owner'),
  status: knowledgeStatusSchema,
  version: z.string().regex(/^\d+\.\d+\.\d+$/),
  /** 审核信息 */
  reviewedBy: z.string().optional(),
  reviewedAt: z.number().optional(),
  /** 来源：manual 人工维护 / feedback 反哺生成 / import 导入 */
  source: z.enum(['manual', 'feedback', 'import']),
  createdAt: z.number(),
  updatedAt: z.number(),
  /** 归档时指向替代知识 */
  replacement: z.string().optional(),
  /** 来源文档引用（导入知识溯源，文档更新时据此定位需重新校验的知识） */
  sourceDoc: z.string().optional()
}).strict().superRefine((entry, ctx) => {
  if (entry.status === 'archived' && !entry.replacement) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: '归档知识必须声明 replacement（废弃而非删除）',
      path: ['replacement']
    })
  }
  if (entry.status === 'published' && !entry.reviewedBy) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: '发布知识必须经过审核',
      path: ['reviewedBy']
    })
  }
})

export type KnowledgeEntry = z.infer<typeof knowledgeEntrySchema>
export type KnowledgeInput = z.input<typeof knowledgeEntrySchema>

/** 知识变更历史（审计） */
export interface KnowledgeChangeRecord {
  entryId: string
  fromVersion: string
  toVersion: string
  action: 'create' | 'update' | 'review' | 'publish' | 'archive'
  operator: string
  at: number
  note?: string
}

/** 知识缺口：由 evals 失败反哺生成 */
export interface KnowledgeGap {
  id: string
  /** 触发该缺口的用例或问题 */
  sourceCaseId: string
  question: string
  /** 缺口描述：模型答错/答不出的原因 */
  reason: string
  /** 建议的知识类型 */
  suggestedKind: KnowledgeKind
  severity: 'low' | 'medium' | 'high'
  detectedAt: number
}
