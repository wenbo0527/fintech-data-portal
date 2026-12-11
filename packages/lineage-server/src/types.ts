import { z } from 'zod'

/** 血缘粒度：表级 / 字段级 */
export const lineageGranularitySchema = z.enum(['table', 'column'])
export type LineageGranularity = z.infer<typeof lineageGranularitySchema>

/** 查询方向：上游追溯 / 下游追踪 / 影响分析（递归下游） */
export const lineageDirectionSchema = z.enum(['upstream', 'downstream', 'impact'])
export type LineageDirection = z.infer<typeof lineageDirectionSchema>

/** 表级血缘边（对齐 data-community-app/src/mock/shared/lineage-data.ts DataLineage） */
export const tableLineageEdgeSchema = z.object({
  id: z.string(),
  sourceTable: z.string().min(1),
  targetTable: z.string().min(1),
  relationFields: z.array(z.string()).default([]),
  relationType: z.string().default('one_to_one'),
  transformationLogic: z.string().default(''),
  dependencies: z.array(z.string()).default([]),
  updateFrequency: z.string().default('未知'),
  lastExecuted: z.string().optional()
}).strict()
export type TableLineageEdge = z.infer<typeof tableLineageEdgeSchema>

/** 字段级血缘边（对齐 dfd-app/src/mock/shared/column-lineage.ts ColumnLineageEdge） */
export const columnLineageEdgeSchema = z.object({
  id: z.string(),
  sourceSchema: z.string().default('default'),
  sourceTable: z.string().min(1),
  sourceColumn: z.string().min(1),
  targetSchema: z.string().default('default'),
  targetTable: z.string().min(1),
  targetColumn: z.string().min(1),
  transform: z.string().default('direct'),
  isDirect: z.boolean().default(false),
  evidence: z.string().optional()
}).strict()
export type ColumnLineageEdge = z.infer<typeof columnLineageEdgeSchema>

/** 表元数据（对齐 table-catalog-store.ts LogicalTable 的关键字段） */
export const tableMetadataSchema = z.object({
  name: z.string().min(1),
  chineseName: z.string().optional(),
  description: z.string().optional(),
  owner: z.string().optional(),
  layer: z.enum(['ODS', 'DWD', 'DWS', 'ADS', 'DIM']).optional(),
  sensitivity: z.string().optional(),
  qualityScore: z.number().optional(),
  status: z.enum(['offline', 'reviewing', 'online', 'retired', 'deleted']).optional(),
  fields: z.array(z.object({
    name: z.string(),
    type: z.string().optional(),
    description: z.string().optional(),
    sensitivity: z.string().optional()
  })).default([]),
  businessCaliber: z.string().optional(),
  devCaliber: z.string().optional(),
  usageGuide: z.string().optional()
}).strict()
export type TableMetadata = z.infer<typeof tableMetadataSchema>

/** 查询结果中的血缘节点 */
export interface LineageNode {
  table: string
  column?: string
  depth: number
  /** 边上的转换逻辑 / 证据 */
  transform?: string
  evidence?: string
  isDirect?: boolean
}

/** 影响分析结果 */
export interface ImpactResult {
  source: { table: string; column?: string }
  totalAffected: number
  nodes: LineageNode[]
  /** 递归中检测到的环路（避免无限展开） */
  cycles: string[]
}

/** 统一查询：get_lineage 工具的参数形状 */
export const lineageQuerySchema = z.object({
  /** 表名，或 table.column（字段级） */
  asset: z.string().min(1, 'asset 不能为空'),
  direction: lineageDirectionSchema.default('downstream'),
  depth: z.number().int().min(1).max(5).default(2)
}).strict()
export type LineageQuery = z.infer<typeof lineageQuerySchema>

export function parseAsset(asset: string): { table: string; column?: string } {
  const parts = asset.split('.')
  if (parts.length === 1) return { table: parts[0]! }
  return { table: parts.slice(0, -1).join('.'), column: parts[parts.length - 1] }
}
