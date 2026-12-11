import type { CaliberSnapshot, ColumnMetadata } from './types.js'

/** 演示用种子数据：与数据社区现有指标/资产语义一致 */
export const caliberSeed: readonly CaliberSnapshot[] = [
  {
    metricCode: 'active_user',
    version: '1.0.0',
    caliberName: 'M1+口径',
    formula: 'COUNT(DISTINCT user_id) WHERE active = 1',
    sourceSystem: 'user_profile',
    effectiveFrom: '2026-01-01'
  },
  {
    metricCode: 'active_user',
    version: '1.1.0',
    caliberName: 'M1+口径（含沉默唤醒）',
    formula: 'COUNT(DISTINCT user_id) WHERE active = 1 OR reactivated = 1',
    sourceSystem: 'user_profile',
    effectiveFrom: '2026-06-01'
  }
]

export const columnSeed: readonly ColumnMetadata[] = [
  {
    assetId: 'T1001',
    table: 'user_profile',
    column: 'user_id',
    dataType: 'BIGINT',
    description: '用户唯一标识',
    synonyms: ['用户ID', '客户编号', '客户ID'],
    sampleValues: ['U100001', 'U100002'],
    joinHints: ['与 order_main.user_id 关联', '与 customer_360.customer_id 为同一主键域'],
    classification: 'internal',
    owner: 'data-platform'
  },
  {
    assetId: 'T1001',
    table: 'user_profile',
    column: 'mobile',
    dataType: 'VARCHAR',
    description: '用户手机号（需脱敏）',
    synonyms: ['手机', '联系电话'],
    sampleValues: ['138****5678'],
    joinHints: [],
    classification: 'sensitive',
    owner: 'data-governance'
  }
]
