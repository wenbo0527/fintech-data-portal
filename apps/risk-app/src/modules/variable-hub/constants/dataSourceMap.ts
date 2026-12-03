/**
 * 数据来源 / 来源子类 —— 系统唯一配置源
 *
 * 页面展示新枚举；发往变量中心时按本文件的回译映射输出改造前的旧值，字段名保持「数据来源」。
 * 前后端共用本文件，禁止在其他位置再写一份映射（验收标准 5）。
 */

export type DataOrigin = 'external' | 'internal'
export type DataOriginSubType = 'pboc_credit' | 'licensed_credit' | 'offline_behavior' | 'realtime_behavior'
export type LegacyDataSource = '征信' | '外数' | '离线行为' | '实时行为'

/** 一级字段：数据来源（枚举单选，非必填） */
export const DATA_ORIGIN_OPTIONS: Array<{ value: DataOrigin; label: string; color: string }> = [
  { value: 'external', label: '外部数据', color: 'purple' },
  { value: 'internal', label: '内部数据', color: 'arcoblue' }
]

/** 二级字段：来源子类，随数据来源联动（枚举单选，非必填） */
export const DATA_ORIGIN_SUB_OPTIONS: Record<DataOrigin, Array<{ value: DataOriginSubType; label: string }>> = {
  external: [
    { value: 'pboc_credit', label: '人行征信' },
    { value: 'licensed_credit', label: '持牌征信' }
  ],
  internal: [
    { value: 'offline_behavior', label: '离线行为' },
    { value: 'realtime_behavior', label: '实时行为' }
  ]
}

/**
 * 子类 → 元数据（所属一级 + 页面展示名 + 变量中心旧值）
 * 这是全系统唯一一份回译映射表：新增/编辑/详情/出参全部从这里取值。
 */
export const DATA_ORIGIN_SUB_META: Record<DataOriginSubType, {
  origin: DataOrigin
  label: string
  legacy: LegacyDataSource
}> = {
  pboc_credit: { origin: 'external', label: '人行征信', legacy: '征信' },
  licensed_credit: { origin: 'external', label: '持牌征信', legacy: '外数' },
  offline_behavior: { origin: 'internal', label: '离线行为', legacy: '离线行为' },
  realtime_behavior: { origin: 'internal', label: '实时行为', legacy: '实时行为' }
}

/** 旧取值 → 新枚举（存量刷数；内部数据需按原行为时效二次拆分） */
export const LEGACY_DATA_SOURCE_MAP: Record<string, { dataOrigin: DataOrigin; originSubType: DataOriginSubType }> = {
  征信: { dataOrigin: 'external', originSubType: 'pboc_credit' },
  外数: { dataOrigin: 'external', originSubType: 'licensed_credit' },
  离线行为: { dataOrigin: 'internal', originSubType: 'offline_behavior' },
  实时行为: { dataOrigin: 'internal', originSubType: 'realtime_behavior' },
  // 历史码值（原 sourceType / category / profile.dataType）
  credit: { dataOrigin: 'external', originSubType: 'pboc_credit' },
  external: { dataOrigin: 'external', originSubType: 'licensed_credit' },
  internal: { dataOrigin: 'internal', originSubType: 'offline_behavior' },
  behavior: { dataOrigin: 'internal', originSubType: 'offline_behavior' }
}

export interface DataOriginLike {
  dataOrigin?: string | null
  originSubType?: string | null
  sourceType?: string | null
  category?: string | null
  dataFreshness?: string | null
  updateFrequency?: string | null
  profile?: { dataType?: string; [key: string]: any } | null
  [key: string]: any
}

function isOrigin(value: any): value is DataOrigin {
  return !!value && DATA_ORIGIN_OPTIONS.some((o) => o.value === value)
}

function isSubType(value: any): value is DataOriginSubType {
  return !!value && Object.prototype.hasOwnProperty.call(DATA_ORIGIN_SUB_META, value)
}

/** 内部数据按原行为时效拆分：实时 → 实时行为；其余（离线 T-1/T-2）→ 离线行为 */
function splitInternalByFreshness(record: DataOriginLike): DataOriginSubType {
  const freshness = String(record.dataFreshness || record.updateFrequency || '')
  return /realtime|实时/i.test(freshness) ? 'realtime_behavior' : 'offline_behavior'
}

/** 从旧取值推断新枚举（存量刷数口径） */
export function inferDataOriginFromLegacy(record: DataOriginLike, origin?: DataOrigin): { dataOrigin: DataOrigin; originSubType: DataOriginSubType } {
  const legacy = [
    record.sourceType,
    record.profile?.dataType,
    record.category
  ].map((v) => String(v || '')).find((v) => !!v && !!LEGACY_DATA_SOURCE_MAP[v]) || ''
  const mapped = LEGACY_DATA_SOURCE_MAP[legacy]
  if (mapped) {
    // 内部数据（原行为类型）必须按原时效拆成离线行为 / 实时行为
    if (mapped.dataOrigin === 'internal') {
      return { dataOrigin: 'internal', originSubType: splitInternalByFreshness(record) }
    }
    if (origin && origin !== mapped.dataOrigin) {
      return { dataOrigin: origin, originSubType: origin === 'internal' ? splitInternalByFreshness(record) : (origin === 'external' ? 'licensed_credit' : 'pboc_credit') }
    }
    return mapped
  }
  // 旧值缺失时的兜底：保证刷数后无空值、无非法枚举
  const finalOrigin: DataOrigin = origin || 'internal'
  return {
    dataOrigin: finalOrigin,
    originSubType: finalOrigin === 'internal' ? splitInternalByFreshness(record) : 'licensed_credit'
  }
}

/** 读取记录的最终新枚举；新字段合法时优先用新字段，缺失/非法才回退到存量映射 */
export function resolveDataOrigin(record: DataOriginLike): { dataOrigin: DataOrigin; originSubType: DataOriginSubType } {
  const sub = record.originSubType
  if (isSubType(sub)) {
    const meta = DATA_ORIGIN_SUB_META[sub]
    // 一级字段与子类不一致时以子类为准纠正（防脏数据）
    return { dataOrigin: meta.origin, originSubType: sub }
  }
  if (isOrigin(record.dataOrigin)) {
    return inferDataOriginFromLegacy(record, record.dataOrigin)
  }
  return inferDataOriginFromLegacy(record)
}

/** 存量刷数：为缺失新字段的对象补齐 { dataOrigin, originSubType }（不改原对象） */
export function withDataOrigin<T extends DataOriginLike>(record: T): T & { dataOrigin: DataOrigin; originSubType: DataOriginSubType } {
  if (!record) return record
  if (Object.prototype.hasOwnProperty.call(record, 'dataOrigin') && Object.prototype.hasOwnProperty.call(record, 'originSubType')) {
    return record as T & { dataOrigin: DataOrigin; originSubType: DataOriginSubType }
  }
  return { ...record, ...resolveDataOrigin(record) }
}

/** 回译：新枚举 → 改造前的旧值（发往变量中心的唯一出口） */
export function toLegacyDataSource(record: DataOriginLike): LegacyDataSource {
  const { originSubType } = resolveDataOrigin(record)
  return DATA_ORIGIN_SUB_META[originSubType].legacy
}

/**
 * 发往变量中心的出参：字段名保持「数据来源」，取值必须是旧值。
 * 变量中心零改造，只收旧值；其余业务字段保持原样。
 */
export function buildVariableCenterOutParam(record: DataOriginLike) {
  return {
    featureId: record.id,
    featureCode: record.code || record.name,
    featureName: record.featureCnName || record.name,
    数据来源: toLegacyDataSource(record)
  }
}

export const dataOriginLabel = (value?: string): string =>
  DATA_ORIGIN_OPTIONS.find((o) => o.value === value)?.label || ''

export const dataOriginColor = (value?: string): string =>
  DATA_ORIGIN_OPTIONS.find((o) => o.value === value)?.color || 'gray'

export const dataOriginSubLabel = (value?: string): string =>
  isSubType(value) ? DATA_ORIGIN_SUB_META[value].label : (value || '')

/** 「外部数据 · 人行征信」完整展示 */
export const dataOriginFullLabel = (record: DataOriginLike): string => {
  const { dataOrigin, originSubType } = resolveDataOrigin(record)
  return `${dataOriginLabel(dataOrigin)} · ${dataOriginSubLabel(originSubType)}`
}
