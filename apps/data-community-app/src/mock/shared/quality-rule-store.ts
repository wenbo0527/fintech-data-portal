/**
 * 质量规则库（Demo · localStorage 持久化）
 *
 * 种子来自 dataQuality 的任务内嵌规则与实例结果；本 store 只承载规则治理属性
 * （启用状态、阈值、责任人、最近结果、整改状态），不替代校验引擎。
 */
import { ref } from 'vue'
import {
  listAllQualityTasksSync, listAllQualityInstancesSync,
  type QualityDimension
} from '@/mock-dca/api/dataQuality'

const STORAGE_KEY = 'dca-quality-rules-v1'

export type QualityRuleStatus = 'active' | 'inactive'
export type QualityRuleResult = 'consistent' | 'inconsistent' | 'failed' | 'never'
export type RemediationStatus = 'none' | 'pending' | 'processing' | 'resolved'

export interface QualityRuleItem {
  id: string
  name: string
  type: 'count' | 'sum'
  dimension: QualityDimension
  sourceField: string
  targetField: string
  tableName: string
  taskId: string
  threshold: number
  status: QualityRuleStatus
  lastResult: QualityRuleResult
  remediation: RemediationStatus
  owner: string
  updatedAt: string
}

export const REMEDIATION_LABEL: Record<RemediationStatus, string> = {
  none: '无需整改', pending: '待整改', processing: '整改中', resolved: '已解决'
}
export const REMEDIATION_COLOR: Record<RemediationStatus, string> = {
  none: 'gray', pending: 'red', processing: 'orange', resolved: 'green'
}
export const QUALITY_RESULT_LABEL: Record<QualityRuleResult, string> = {
  consistent: '一致', inconsistent: '不一致', failed: '失败', never: '未运行'
}

function seedRules(): QualityRuleItem[] {
  const instances = listAllQualityInstancesSync()
  return listAllQualityTasksSync().flatMap(task => task.rules.map(rule => {
    const result = instances.flatMap(i => i.results || []).find(r => r.ruleId === rule.id)
    return {
      id: rule.id,
      name: rule.name,
      type: rule.type,
      dimension: rule.dimension,
      sourceField: rule.sourceField,
      targetField: rule.targetField,
      tableName: task.target?.table || task.source?.table || '',
      taskId: task.id,
      threshold: result?.threshold ?? 90,
      status: task.status === 'active' ? 'active' : 'inactive',
      lastResult: result ? (result.isConsistent ? 'consistent' : 'inconsistent') : 'never',
      remediation: result && !result.isConsistent ? 'pending' : 'none',
      owner: task.creator || '数据治理者',
      updatedAt: task.updatedAt || ''
    }
  }))
}

function load(): QualityRuleItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    const parsed = raw ? JSON.parse(raw) : null
    if (Array.isArray(parsed) && parsed.every(r => r && typeof r.id === 'string')) {return parsed}
  } catch { /* 降级为种子数据 */ }
  return seedRules()
}

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(rules.value))
  } catch { /* 无痕模式降级为仅内存 */ }
}

const rules = ref<QualityRuleItem[]>(load())

export const QualityRuleStore = {
  all(): QualityRuleItem[] { return rules.value },
  byId(id: string): QualityRuleItem | undefined { return rules.value.find(r => r.id === id) },
  create(input: Omit<QualityRuleItem, 'id' | 'updatedAt' | 'lastResult' | 'remediation'>) {
    const item: QualityRuleItem = {
      ...input,
      id: `qr_${Date.now().toString(36)}`,
      lastResult: 'never',
      remediation: 'none',
      updatedAt: new Date().toLocaleString('zh-CN', { hour12: false })
    }
    rules.value = [item, ...rules.value]
    persist()
    return item
  },
  update(id: string, patch: Partial<QualityRuleItem>) {
    rules.value = rules.value.map(r => r.id === id
      ? { ...r, ...patch, id, updatedAt: new Date().toLocaleString('zh-CN', { hour12: false }) }
      : r)
    persist()
  },
  remove(id: string) {
    rules.value = rules.value.filter(r => r.id !== id)
    persist()
  },
  toggle(id: string) {
    const rule = this.byId(id)
    if (rule) {this.update(id, { status: rule.status === 'active' ? 'inactive' : 'active' })}
  },
  setRemediation(id: string, remediation: RemediationStatus) {
    this.update(id, { remediation })
  },
  stats() {
    return {
      total: rules.value.length,
      active: rules.value.filter(r => r.status === 'active').length,
      inconsistent: rules.value.filter(r => r.lastResult === 'inconsistent').length,
      pending: rules.value.filter(r => r.remediation === 'pending' || r.remediation === 'processing').length,
      resolved: rules.value.filter(r => r.remediation === 'resolved').length
    }
  }
}
