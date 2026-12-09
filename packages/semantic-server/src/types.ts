/** 服务端语义层类型：口径快照、影响分析、列级元数据 */

export interface CaliberSnapshot {
  metricCode: string
  version: string
  formula: string
  caliberName: string
  sourceSystem: string
  effectiveFrom: string
}

export interface ColumnMetadata {
  assetId: string
  table: string
  column: string
  dataType: string
  description: string
  /** 业务同义词，供 LLM 做自然语言 → 字段映射 */
  synonyms: string[]
  /** 脱敏样例值（不含真实 PII） */
  sampleValues: string[]
  /** 推荐 join 提示 */
  joinHints: string[]
  /** 分级分类 */
  classification: 'public' | 'internal' | 'sensitive' | 'confidential'
  owner: string
}

export interface ImpactItem {
  kind: 'metric' | 'tool' | 'resource' | 'prompt'
  id: string
  reason: string
}

export interface ImpactReport {
  metricCode: string
  fromVersion: string
  toVersion: string
  impacted: readonly ImpactItem[]
  /** 是否触发 golden set 回放 */
  requiresReplay: boolean
}

/** 口径快照仓库：城中维护版本，不复制指标全文 */
export interface CaliberRepository {
  snapshot(metricCode: string, version: string): CaliberSnapshot | undefined
  history(metricCode: string): readonly CaliberSnapshot[]
  latest(metricCode: string): CaliberSnapshot | undefined
}

export interface ColumnRepository {
  get(assetId: string, column: string): ColumnMetadata | undefined
  byAsset(assetId: string): readonly ColumnMetadata[]
  search(keyword: string): readonly ColumnMetadata[]
}
