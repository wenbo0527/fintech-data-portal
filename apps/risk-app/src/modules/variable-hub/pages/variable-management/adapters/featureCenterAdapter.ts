/**
 * 特征中心 → 变量清单 展示适配层（L2 展示兼容）
 *
 * 只做字段口径转换，不修改特征中心的 Store / API / Mock 数据。
 * 特征注册流程仍完全走特征中心原有实现，本适配层仅供特征清单的「特征注册」Tab 展示使用。
 */
import { variableStatus } from '@/modules/variable-hub/constants/statusMap'
import { riskCategoryLabel } from '@/modules/variable-hub/constants/riskCategoryMap'

/** 特征中心类型 → 变量统一类型（time → datetime） */
const FEATURE_TYPE_TO_VARIABLE: Record<string, string> = {
  time: 'datetime'
}

/** 变量统一类型 → 特征中心类型（筛选回写用） */
const VARIABLE_TYPE_TO_FEATURE: Record<string, string> = {
  datetime: 'time'
}

/** 变量侧类型展示口径（与 variable-management/index.vue 的 typeMap 一致） */
const VARIABLE_TYPE_META: Record<string, { label: string; color: string }> = {
  numerical: { label: '数值型', color: 'blue' },
  categorical: { label: '分类型', color: 'green' },
  text: { label: '文本型', color: 'orange' },
  datetime: { label: '时间型', color: 'purple' },
  boolean: { label: '布尔型', color: 'cyan' }
}

/** 特征中心 majorCategory → 变量品类 */
const MAJOR_CATEGORY_TO_RISK: Record<string, string> = {
  credit: 'credit',
  behavior: 'midloan_behavior',
  model_output: 'external',
  external: 'external'
}

/** 特征中心 level1 → 变量一级分类展示名 */
const LEVEL1_LABEL: Record<string, string> = {
  credit_report: '征信报告',
  credit_history: '信贷记录',
  transaction_behavior: '交易行为',
  activity: '活跃度',
  model_outputs: '模型输出'
}

const MODEL_TYPE_LABEL: Record<string, string> = {
  daily: '日模型',
  monthly: '月模型',
  other: '其他模型'
}

export function formatDate(date?: string): string {
  if (!date) return '—'
  const d = new Date(date.replace(' ', 'T'))
  if (Number.isNaN(d.getTime())) return date
  return d.toLocaleString('zh-CN')
}

export function toVariableType(type?: string): string {
  if (!type) return ''
  return FEATURE_TYPE_TO_VARIABLE[type] || type
}

export function toFeatureType(type?: string): string {
  if (!type) return ''
  return VARIABLE_TYPE_TO_FEATURE[type] || type
}

export function getVariableTypeLabel(type?: string): string {
  const t = toVariableType(type)
  return VARIABLE_TYPE_META[t]?.label || t || '—'
}

export function getVariableTypeColor(type?: string): string {
  const t = toVariableType(type)
  return VARIABLE_TYPE_META[t]?.color || 'gray'
}

export function getVariableStatusLabel(status?: string): string {
  return variableStatus(status || '').label
}

export function getVariableStatusColor(status?: string): string {
  return variableStatus(status || '').color
}

export function getModelTypeLabel(value: string | string[]): string {
  const list = Array.isArray(value) ? value : [value]
  return list.filter(Boolean).map((v) => MODEL_TYPE_LABEL[v] || v).join(' / ') || '—'
}

/** 单条特征中心记录 → 变量清单展示口径 */
export function adaptFeature(record: any) {
  if (!record) return record
  const type = toVariableType(record.type)
  const majorCategory = record.majorCategory || record.featureType || ''
  const riskCategory = MAJOR_CATEGORY_TO_RISK[majorCategory] || ''
  return {
    ...record,
    id: String(record.id),
    type,
    typeLabel: getVariableTypeLabel(type),
    typeColor: getVariableTypeColor(type),
    statusLabel: getVariableStatusLabel(record.status),
    statusColor: getVariableStatusColor(record.status),
    riskCategory,
    riskCategoryLabel: riskCategory ? riskCategoryLabel(riskCategory) : majorCategory || '—',
    level1Label: LEVEL1_LABEL[record.level1] || record.level1 || '',
    modelTypeLabel: getModelTypeLabel(record.modelType)
  }
}

/** 批量适配 */
export function adaptFeatureList(list: any[] = []): any[] {
  return list.map(adaptFeature)
}

/** 统一类型筛选选项（变量口径） */
export const VARIABLE_TYPE_OPTIONS = [
  { value: 'numerical', label: '数值型' },
  { value: 'categorical', label: '分类型' },
  { value: 'text', label: '文本型' },
  { value: 'datetime', label: '时间型' },
  { value: 'boolean', label: '布尔型' }
]

/** 统一状态筛选选项（变量口径，与变量侧 5 态一致） */
export const VARIABLE_STATUS_OPTIONS = [
  { value: 'draft', label: '草稿' },
  { value: 'pending', label: '待审核' },
  { value: 'active', label: '已发布' },
  { value: 'inactive', label: '已停用' },
  { value: 'expired', label: '已过期' }
]

export const MODEL_TYPE_OPTIONS = [
  { value: 'daily', label: '日模型' },
  { value: 'monthly', label: '月模型' },
  { value: 'other', label: '其他模型' }
]
