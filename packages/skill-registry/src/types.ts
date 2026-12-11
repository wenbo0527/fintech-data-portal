import { z } from 'zod'

/**
 * Skill 生命周期：草稿 → 待审 → 已发布 → 归档。
 * 与知识条目同构：修改不覆盖已发布版本，审核通过才生效。
 */
export const skillStatusSchema = z.enum(['draft', 'pending', 'published', 'archived'])
export type SkillStatus = z.infer<typeof skillStatusSchema>

/** 执行步骤：引用 MCP 能力名（allowedTools 的子集），参数用 {{input.x}} 模板插值 */
export const skillStepSchema = z.object({
  id: z.string().regex(/^[a-z0-9][a-z0-9_-]*$/),
  tool: z.string().min(1, '步骤必须引用一个 MCP 工具'),
  description: z.string().min(1),
  /** 参数模板：值中的 {{input.xxx}} / {{steps.<id>.output.xxx}} 在生成执行计划时解析 */
  args: z.record(z.unknown()).default({}),
  /** 步骤输出中需要保留给后续步骤的字段路径 */
  captures: z.array(z.string()).default([]),
  /** 失败时是否继续执行后续步骤 */
  continueOnError: z.boolean().default(false)
}).strict()

export type SkillStep = z.infer<typeof skillStepSchema>

/** 输入参数声明（用于生成 Skill 描述与前端表单） */
export const skillInputSchema = z.object({
  name: z.string().min(1),
  description: z.string().min(1),
  required: z.boolean().default(false),
  example: z.string().optional()
}).strict()

/**
 * Skill = MCP 之上的任务剧本。
 * 核心约束：只能编排注册中心已有的工具；知识只引用不复制；写操作不绕过 dryRun。
 */
export const skillManifestSchema = z.object({
  id: z.string().regex(/^[a-z0-9][a-z0-9_-]*$/, 'id 需为小写下划线/连字符命名'),
  name: z.string().min(1),
  description: z.string().min(1, 'Skill 必须说明何时使用'),
  /** 触发词：员工自然语言意图匹配 */
  triggers: z.array(z.string()).min(1, '至少需要一个触发词'),
  version: z.string().regex(/^\d+\.\d+\.\d+$/),
  status: skillStatusSchema,
  owner: z.string().min(1),
  /** 数字社区能力类型：发现 / 元数据 / 分析 / 客户 / 治理 / 操作 / 知识 */
  category: z.enum(['discovery', 'metadata', 'analysis', 'customer', 'governance', 'operation', 'knowledge']),
  /** 允许使用的 MCP 工具白名单（必须在 capability-registry 中存在） */
  allowedTools: z.array(z.string()).min(1),
  /** 引用的知识条目（knowledge:// / faq:// / metric://），只引用不复制 */
  knowledgeRefs: z.array(z.string()).default([]),
  inputs: z.array(skillInputSchema).default([]),
  steps: z.array(skillStepSchema).min(1, 'Skill 至少需要一个执行步骤'),
  /** 输出模板：{{steps.<id>.output.xxx}} 插值 */
  outputTemplate: z.string().min(1),
  reviewedBy: z.string().optional(),
  reviewedAt: z.number().optional(),
  source: z.enum(['manual', 'import']).default('manual'),
  createdAt: z.number(),
  updatedAt: z.number(),
  replacement: z.string().optional()
}).strict().superRefine((skill, ctx) => {
  if (skill.status === 'published' && !skill.reviewedBy) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: '发布 Skill 必须经过审核', path: ['reviewedBy'] })
  }
  if (skill.status === 'archived' && !skill.replacement) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: '归档 Skill 必须声明替代 Skill', path: ['replacement'] })
  }
  // 步骤引用的工具必须在白名单内
  for (const [i, step] of skill.steps.entries()) {
    if (!skill.allowedTools.includes(step.tool)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `步骤 ${step.id} 引用了白名单外的工具 ${step.tool}`,
        path: ['steps', i, 'tool']
      })
    }
  }
})

export type SkillManifest = z.infer<typeof skillManifestSchema>
export type SkillInput = z.input<typeof skillManifestSchema>

/** 执行计划中的单步 */
export interface PlannedStep {
  seq: number
  stepId: string
  tool: string
  description: string
  args: Record<string, unknown>
  captures: string[]
  continueOnError: boolean
  /** 该工具是否需要 dryRun 门禁（来自注册中心） */
  requiresDryRun: boolean
  /** 该工具所需 scope（来自注册中心） */
  requiredScopes: string[]
}

/** 展开后的执行计划 */
export interface ExecutionPlan {
  skillId: string
  version: string
  input: Record<string, string>
  steps: PlannedStep[]
  knowledgeRefs: string[]
  outputTemplate: string
  /** 是否包含写操作（用于前端提示 human-in-the-loop） */
  containsWriteOperation: boolean
}

/** 校验结果 */
export interface ValidationIssue {
  level: 'error' | 'warning'
  code: string
  message: string
  field?: string
}

export interface ValidationResult {
  valid: boolean
  issues: ValidationIssue[]
}
