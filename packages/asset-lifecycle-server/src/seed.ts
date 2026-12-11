/**
 * 种子资产：来自 table-catalog-store 与 shelf-store 的真实场景，状态已归一到五态。
 * 特别保留：
 * - 一张质量不达标（58 分）的资产 → 验证硬性闸门拦截
 * - 一张有下游在线资产与服务引用 → 验证下线影响检查
 * - 一张审核中资产 → 验证审批流
 */
import type { LifecycleAsset } from './types.js'

export const lifecycleSeed: readonly LifecycleAsset[] = [
  {
    id: 'dim_user', name: '用户维表', kind: 'table', owner: 'data-governance',
    status: 'online', description: '用户主数据，含身份与信用基础信息',
    metadataComplete: true, lineageTraced: true, qualityScore: 92,
    permissionConfigured: true, sensitivityLabeled: true,
    downstreamAssets: ['fact_loan_apply', 'dws_risk_score'], onlineServices: ['user-360-api'],
    history: []
  },
  {
    id: 'fact_loan_apply', name: '贷款申请事实表', kind: 'table', owner: 'risk-data-team',
    status: 'online', description: '贷款申请明细，一笔申请一行',
    metadataComplete: true, lineageTraced: true, qualityScore: 88,
    permissionConfigured: true, sensitivityLabeled: true,
    downstreamAssets: ['dws_user_value'], onlineServices: [],
    history: []
  },
  {
    id: 'dws_loan_overdue', name: '逾期监控表', kind: 'table', owner: 'risk-data-team',
    status: 'offline', description: '实时逾期监控',
    metadataComplete: true, lineageTraced: true, qualityScore: 58,
    permissionConfigured: false, sensitivityLabeled: true,
    downstreamAssets: [], onlineServices: [],
    history: []
  },
  {
    id: 'dws_user_value', name: '用户价值汇总表', kind: 'table', owner: 'risk-data-team',
    status: 'reviewing', description: '用户授信与用信汇总',
    metadataComplete: true, lineageTraced: true, qualityScore: 85,
    permissionConfigured: true, sensitivityLabeled: true,
    downstreamAssets: [], onlineServices: [],
    history: []
  },
  {
    id: 'M020', name: '首逾率 FPD30', kind: 'metric', owner: 'risk-analyst-team',
    status: 'online', description: '首期逾期超过 30 天的客户占比',
    metadataComplete: true, lineageTraced: true, qualityScore: 90,
    permissionConfigured: true, sensitivityLabeled: true,
    downstreamAssets: [], onlineServices: ['risk-dashboard'],
    history: []
  },
  {
    id: 'shumei.device_fingerprint', name: '数美 - 设备指纹', kind: 'external', owner: 'external-data-team',
    status: 'retired', description: '设备指纹风险评分（服务到期）',
    metadataComplete: true, lineageTraced: true, qualityScore: 80,
    permissionConfigured: true, sensitivityLabeled: true,
    downstreamAssets: [], onlineServices: [],
    history: []
  }
]
