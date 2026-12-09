import { z } from 'zod'
import { SCOPES } from './scopes.js'

/** 能力分层（与可视化蓝图 L1-L4 一致） */
export const capabilityLayerSchema = z.enum(['L1', 'L2', 'L3', 'L4'])
export type CapabilityLayer = z.infer<typeof capabilityLayerSchema>

/** MCP 原语 */
export const primitiveSchema = z.enum(['tool', 'resource', 'prompt'])
export type Primitive = z.infer<typeof primitiveSchema>

/**
 * 能力定义 schema —— 能力注册中心的唯一事实源形状。
 * MCP tool schema、TS 类型、文档、契约测试全部由此生成。
 */
export const capabilitySchema = z.object({
  /** 全局唯一标识，与 MCP tool name 一致 */
  id: z.string().regex(/^[a-z][a-z0-9_]*$/, 'id 需为小写下划线命名'),
  /** 语义化版本 */
  version: z.string().regex(/^\d+\.\d+\.\d+$/, 'version 需为 x.y.z'),
  title: z.string().min(1),
  description: z.string().min(1, '描述决定模型能否选对工具，不可为空'),
  layer: capabilityLayerSchema,
  primitive: primitiveSchema,
  /** 调用该能力所需的全部 scope，token 必须全部具备 */
  requiredScopes: z.array(z.enum(SCOPES)).min(1, '至少声明一个 scope'),
  /** 能力 owner，无 owner 不允许上线 */
  owner: z.string().min(1),
  /** 写操作默认 dry_run，需二次确认 */
  dryRun: z.boolean(),
  /** 审计级别：write 表示每次调用必须写 OperationLog */
  audit: z.enum(['none', 'read', 'write']),
  /** handler 实现位置引用（不内联代码） */
  handler: z.string().min(1),
  /** 关联的知识引用（指标 code / 资产 ID / 口径文档），只引用不复制 */
  knowledgeRefs: z.array(z.string()).default([]),
  /** 何时使用该工具（模型选工具的依据） */
  whenToUse: z.string().min(1, 'whenToUse 决定模型选对工具，不可为空'),
  /** 何时不该使用该工具（防止误用） */
  whenNotToUse: z.array(z.string()).default([]),
  /** few-shot 示例参数（模型填参依据） */
  examples: z.array(z.object({
    utterance: z.string().min(1),
    args: z.record(z.string(), z.unknown())
  })).default([]),
  /** 写操作的幂等键字段；重复提交不产生副作用 */
  idempotencyKey: z.string().optional(),
  /** 废弃标记：保留观察期，不直接删除 */
  deprecated: z.boolean().default(false),
  /** 替代能力 id（deprecated 时必填） */
  replacement: z.string().optional()
}).strict().superRefine((cap, ctx) => {
  if (cap.deprecated && !cap.replacement) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'deprecated 能力必须声明 replacement（废弃而非删除）',
      path: ['replacement']
    })
  }
  if (cap.layer === 'L4' && cap.requiredScopes.every(s => !['permission:write', 'quality:write', 'alert:ack'].includes(s))) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'L4 操作执行层能力必须包含写类 scope',
      path: ['requiredScopes']
    })
  }
})

export type Capability = z.infer<typeof capabilitySchema>
export type CapabilityInput = z.input<typeof capabilitySchema>

export function parseCapability(input: unknown): Capability {
  return capabilitySchema.parse(input)
}

export function safeParseCapability(input: unknown) {
  return capabilitySchema.safeParse(input)
}
