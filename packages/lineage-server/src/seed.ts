/**
 * 血缘种子数据：从数字社区 UI 已有 mock 迁移，保持单一事实源方向。
 * 来源：
 * - apps/data-community-app/src/mock/shared/lineage-data.ts（6 条表级边）
 * - apps/dfd-app/src/mock/shared/column-lineage.ts（10 条字段级边，含 transform/evidence）
 * - apps/data-community-app/src/mock/shared/table-catalog-store.ts（表元数据）
 */
import type { TableLineageEdge, ColumnLineageEdge, TableMetadata } from './types.js'

export const tableLineageSeed: readonly TableLineageEdge[] = [
  { id: 'lineage-001', sourceTable: 'dim_user', targetTable: 'fact_loan_apply', relationFields: ['user_id'], relationType: 'one_to_many', transformationLogic: '贷款申请加工任务', dependencies: ['dim_user.user_id'], updateFrequency: '实时', lastExecuted: '2025-01-27T10:30:00Z' },
  { id: 'lineage-002', sourceTable: 'dim_user', targetTable: 'dws_risk_score', relationFields: ['user_id'], relationType: 'one_to_one', transformationLogic: '风险评分计算任务', dependencies: ['dim_user.user_id', 'dim_user.age', 'dim_user.education'], updateFrequency: '每日', lastExecuted: '2025-01-27T08:00:00Z' },
  { id: 'lineage-003', sourceTable: 'dim_user', targetTable: 'ads_user_portrait', relationFields: ['user_id'], relationType: 'one_to_one', transformationLogic: '用户画像聚合任务', dependencies: ['dim_user.*'], updateFrequency: '每日', lastExecuted: '2025-01-27T09:00:00Z' },
  { id: 'lineage-004', sourceTable: 'ods_user_info', targetTable: 'dim_user', relationFields: ['user_id', 'mobile', 'id_card'], relationType: 'many_to_one', transformationLogic: '用户基础信息同步任务', dependencies: ['ods_user_info.user_id', 'ods_user_info.mobile', 'ods_user_info.id_card'], updateFrequency: '每日', lastExecuted: '2025-01-27T06:00:00Z' },
  { id: 'lineage-005', sourceTable: 'ods_customer_profile', targetTable: 'dim_user', relationFields: ['user_id'], relationType: 'many_to_one', transformationLogic: '客户画像集成任务', dependencies: ['ods_customer_profile.user_id', 'ods_customer_profile.education', 'ods_customer_profile.occupation'], updateFrequency: '每日', lastExecuted: '2025-01-27T06:30:00Z' },
  { id: 'lineage-006', sourceTable: 'log_user_behavior', targetTable: 'dim_user', relationFields: ['user_id'], relationType: 'many_to_one', transformationLogic: '用户行为日志清洗任务', dependencies: ['log_user_behavior.user_id', 'log_user_behavior.action_type'], updateFrequency: '实时', lastExecuted: '2025-01-27T07:00:00Z' }
]

export const columnLineageSeed: readonly ColumnLineageEdge[] = [
  { id: 'cl_001', sourceSchema: 'default', sourceTable: 'dim_user', sourceColumn: 'id_card_no', targetSchema: 'default', targetTable: 'fact_loan_apply', targetColumn: 'id_card_no', transform: 'direct', isDirect: true, evidence: 'JOIN dim_user ON user_id' },
  { id: 'cl_002', sourceSchema: 'default', sourceTable: 'dim_user', sourceColumn: 'user_id', targetSchema: 'default', targetTable: 'fact_loan_apply', targetColumn: 'user_id', transform: 'direct', isDirect: true, evidence: 'JOIN dim_user ON user_id' },
  { id: 'cl_003', sourceSchema: 'default', sourceTable: 'dim_user', sourceColumn: 'mobile', targetSchema: 'default', targetTable: 'fact_loan_apply', targetColumn: 'mobile', transform: 'direct', isDirect: true, evidence: 'JOIN dim_user ON user_id' },
  { id: 'cl_004', sourceSchema: 'default', sourceTable: 'dim_user', sourceColumn: 'id_card_no', targetSchema: 'default', targetTable: 'fact_user_event', targetColumn: 'id_card_no', transform: 'md5(id_card_no)', isDirect: false, evidence: 'ETL: md5_hash.sql' },
  { id: 'cl_005', sourceSchema: 'default', sourceTable: 'fact_loan_apply', sourceColumn: 'apply_amt', targetSchema: 'default', targetTable: 'dws_user_value', targetColumn: 'total_credit', transform: 'SUM(apply_amt) GROUP BY user_id', isDirect: false, evidence: 'dws_layer.sql line 45' },
  { id: 'cl_006', sourceSchema: 'default', sourceTable: 'fact_loan_apply', sourceColumn: 'apply_id', targetSchema: 'default', targetTable: 'fact_loan_apply', targetColumn: 'apply_no', transform: "concat('LN', LPAD(apply_id, 10, '0'))", isDirect: false, evidence: '衍生字段' },
  { id: 'cl_007', sourceSchema: 'default', sourceTable: 'dim_user', sourceColumn: 'user_id', targetSchema: 'default', targetTable: 'dws_user_credit', targetColumn: 'user_id', transform: 'group_key', isDirect: true, evidence: '聚合主键' },
  { id: 'cl_008', sourceSchema: 'default', sourceTable: 'dim_user', sourceColumn: 'creditScore', targetSchema: 'default', targetTable: 'dws_risk_score', targetColumn: 'credit_score', transform: 'direct', isDirect: true, evidence: 'DWD 同步' },
  { id: 'cl_009', sourceSchema: 'default', sourceTable: 'dws_user_value', sourceColumn: 'total_credit', targetSchema: 'default', targetTable: 'dws_user_value', targetColumn: 'used_credit', transform: 'SUM(used_amt) WHERE status=approved', isDirect: false, evidence: 'DWS 内部汇总' },
  { id: 'cl_010', sourceSchema: 'default', sourceTable: 'dws_risk_score', sourceColumn: 'credit_score', targetSchema: 'default', targetTable: 'dws_risk_score', targetColumn: 'risk_level', transform: "CASE WHEN credit_score>=800 THEN 'low' ...", isDirect: false, evidence: '衍生字段' }
]

export const tableMetadataSeed: readonly TableMetadata[] = [
  {
    name: 'dim_user', chineseName: '用户维表', description: '用户主数据，包含身份、联系方式与信用基础信息',
    owner: 'data-governance', layer: 'DIM', sensitivity: 'sensitive', qualityScore: 92, status: 'online',
    fields: [
      { name: 'user_id', type: 'bigint', description: '用户唯一标识', sensitivity: 'internal' },
      { name: 'id_card_no', type: 'string', description: '身份证号（脱敏存储）', sensitivity: 'restricted' },
      { name: 'mobile', type: 'string', description: '手机号', sensitivity: 'sensitive' },
      { name: 'creditScore', type: 'int', description: '信用分', sensitivity: 'internal' }
    ],
    businessCaliber: '用户在册且未销户的统一社会信用代码主体',
    usageGuide: '涉及身份证号字段必须脱敏后使用，禁止原值出域'
  },
  {
    name: 'fact_loan_apply', chineseName: '贷款申请事实表', description: '贷款申请明细，一笔申请一行',
    owner: 'risk-data-team', layer: 'DWD', sensitivity: 'sensitive', qualityScore: 88, status: 'online',
    fields: [
      { name: 'apply_id', type: 'bigint', description: '申请 ID', sensitivity: 'internal' },
      { name: 'user_id', type: 'bigint', description: '关联用户', sensitivity: 'internal' },
      { name: 'apply_amt', type: 'decimal', description: '申请金额', sensitivity: 'internal' }
    ],
    businessCaliber: '申请提交成功的 loan application，不含撤单'
  },
  {
    name: 'dws_user_value', chineseName: '用户价值汇总表', description: '用户授信与用信汇总',
    owner: 'risk-data-team', layer: 'DWS', sensitivity: 'internal', qualityScore: 85, status: 'online',
    fields: [
      { name: 'total_credit', type: 'decimal', description: '总授信额度', sensitivity: 'internal' },
      { name: 'used_credit', type: 'decimal', description: '已用额度', sensitivity: 'internal' }
    ],
    businessCaliber: '按用户聚合的当日授信快照'
  },
  {
    name: 'dws_risk_score', chineseName: '风控评分表', description: '用户风险评分与等级',
    owner: 'risk-model-team', layer: 'DWS', sensitivity: 'internal', qualityScore: 90, status: 'online',
    fields: [
      { name: 'credit_score', type: 'int', description: '信用评分', sensitivity: 'internal' },
      { name: 'risk_level', type: 'string', description: '风险等级', sensitivity: 'internal' }
    ],
    businessCaliber: '评分模型 T+1 产出，800 分以上为低风险'
  }
]
