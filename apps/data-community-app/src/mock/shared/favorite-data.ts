/**
 * 收藏基础数据与类型：发现/管理/探索共用的唯一事实源。
 * 由 favorite-store.ts 提供响应式操作，favorite-directory.ts 保留导入兼容。
 */

export type FavoriteResourceType =
  | 'table'
  | 'field'
  | 'metric'
  | 'tag'
  | 'audience'
  | 'dashboard'
  | 'service'
  | 'api'
  | 'report'
  | 'variable'
  | 'feature'

export type FavoriteGroup = 'personal' | 'team' | 'shared'

export type FavoriteNotification =
  | 'none'
  | 'on_change'
  | 'daily'
  | 'weekly'

export interface FavoriteItem {
  id: string
  userId: string
  userName: string
  resourceType: FavoriteResourceType
  resourceId: string
  resourceName: string
  resourcePath?: string
  description?: string
  group: FavoriteGroup
  tags: string[]
  notification: FavoriteNotification
  createTime: string
  visitCount: number
  lastVisitTime: string
}

export const FAVORITES: FavoriteItem[] = [
  { id: 'fav_001', userId: 'user-yunying', userName: '王运营', resourceType: 'table', resourceId: 'dim_user', resourceName: '客户主表', resourcePath: '/discovery/data-map/table/dim_user', group: 'team', tags: ['日常使用', '核心'], notification: 'on_change', createTime: '2025-06-15 10:30', visitCount: 145, lastVisitTime: '今天 14:20' },
  { id: 'fav_002', userId: 'user-yunying', userName: '王运营', resourceType: 'audience', resourceId: 'aud_001', resourceName: '高价值活跃用户', resourcePath: '/exploration/customer-center/audience-system/audience-management', group: 'team', tags: ['营销', '活跃'], notification: 'on_change', createTime: '2025-06-20 14:00', visitCount: 89, lastVisitTime: '昨天 16:00' },
  { id: 'fav_003', userId: 'user-yunying', userName: '王运营', resourceType: 'dashboard', resourceId: 'ceo_dashboard', resourceName: 'CEO 经营看板', resourcePath: '/exploration/indicator-dashboard', group: 'personal', tags: ['看板'], notification: 'weekly', createTime: '2025-05-30 09:00', visitCount: 23, lastVisitTime: '3 天前' },
  { id: 'fav_004', userId: 'user-yunying', userName: '王运营', resourceType: 'tag', resourceId: 'tag_026', resourceName: '高价值潜力用户', resourcePath: '/exploration/customer-center/tag-system', group: 'personal', tags: ['标签', '潜力'], notification: 'none', createTime: '2025-07-01 10:00', visitCount: 12, lastVisitTime: '2 天前' },
  { id: 'fav_005', userId: 'user-yingxiao', userName: '营销经理', resourceType: 'metric', resourceId: 'DAU', resourceName: 'DAU 日活', resourcePath: '/discovery/metrics-map', group: 'team', tags: ['核心指标'], notification: 'on_change', createTime: '2025-06-10 14:00', visitCount: 234, lastVisitTime: '今天 15:30' },
  { id: 'fav_006', userId: 'user-yingxiao', userName: '营销经理', resourceType: 'audience', resourceId: 'aud_005', resourceName: '高客单价潜力用户', resourcePath: '/exploration/customer-center/audience-system/audience-management', group: 'team', tags: ['营销', '高价值'], notification: 'daily', createTime: '2025-06-15 11:00', visitCount: 56, lastVisitTime: '今天 09:00' },
  { id: 'fav_007', userId: 'user-yingxiao', userName: '营销经理', resourceType: 'audience', resourceId: 'aud_007', resourceName: '贷款潜力用户', resourcePath: '/exploration/customer-center/audience-system/audience-management', group: 'team', tags: ['贷款', '潜力'], notification: 'daily', createTime: '2025-06-20 14:00', visitCount: 78, lastVisitTime: '昨天 14:00' },
  { id: 'fav_008', userId: 'user-fengkong', userName: '风控值班', resourceType: 'audience', resourceId: 'aud_009', resourceName: '严重逾期催收名单', resourcePath: '/exploration/customer-center/audience-system/audience-management', group: 'team', tags: ['催收', '高风险'], notification: 'on_change', createTime: '2025-06-01 09:00', visitCount: 456, lastVisitTime: '今天 08:00' },
  { id: 'fav_009', userId: 'user-fengkong', userName: '风控值班', resourceType: 'table', resourceId: 'dws_risk_score', resourceName: '风险评分表', resourcePath: '/discovery/data-map/table/dws_risk_score', group: 'team', tags: ['风险', '核心'], notification: 'on_change', createTime: '2025-06-15 10:00', visitCount: 167, lastVisitTime: '今天 10:00' },
  { id: 'fav_010', userId: 'user-fengkong', userName: '风控值班', resourceType: 'metric', resourceId: 'credit_score', resourceName: '信用评分', resourcePath: '/discovery/metrics-map', group: 'team', tags: ['风险指标'], notification: 'daily', createTime: '2025-06-10 14:00', visitCount: 123, lastVisitTime: '今天 11:00' },
  { id: 'fav_011', userId: 'user-xindai', userName: '信贷经理', resourceType: 'table', resourceId: 'fact_loan_apply', resourceName: '贷款申请表', resourcePath: '/discovery/data-map/table/fact_loan_apply', group: 'team', tags: ['核心', '信贷'], notification: 'on_change', createTime: '2025-06-20 14:00', visitCount: 312, lastVisitTime: '今天 16:30' },
  { id: 'fav_012', userId: 'user-xindai', userName: '信贷经理', resourceType: 'api', resourceId: 'api_credit_query', resourceName: '客户授信查询 API', resourcePath: '/discovery/api-market/detail/api_credit_query', group: 'team', tags: ['API', '核心'], notification: 'on_change', createTime: '2025-06-25 14:00', visitCount: 89, lastVisitTime: '今天 09:30' },
  { id: 'fav_013', userId: 'user-xindai', userName: '信贷经理', resourceType: 'service', resourceId: 'credit_query', resourceName: '客户授信查询服务', resourcePath: '/discovery/api-market/detail/credit_query', group: 'team', tags: ['服务'], notification: 'daily', createTime: '2025-06-20 14:00', visitCount: 56, lastVisitTime: '昨天 17:00' },
  { id: 'fav_014', userId: 'user-zhangsan', userName: '张三', resourceType: 'dashboard', resourceId: 'data_overview', resourceName: '数据资产总览', resourcePath: '/exploration/indicator-dashboard', group: 'team', tags: ['总览'], notification: 'daily', createTime: '2025-05-30 09:00', visitCount: 234, lastVisitTime: '今天 09:00' },
  { id: 'fav_015', userId: 'user-zhangsan', userName: '张三', resourceType: 'field', resourceId: 'dim_user.id_card_no', resourceName: '身份证号字段', resourcePath: '/discovery/data-map/table/dim_user?tab=fields', group: 'team', tags: ['L3', 'PII'], notification: 'on_change', createTime: '2025-06-15 11:00', visitCount: 56, lastVisitTime: '昨天 14:00' },
  { id: 'fav_016', userId: 'user-zhaosi', userName: '赵六', resourceType: 'table', resourceId: 'fact_user_event', resourceName: '用户行为事件', resourcePath: '/discovery/data-map/table/fact_user_event', group: 'team', tags: ['行为', '核心'], notification: 'on_change', createTime: '2025-06-25 11:00', visitCount: 189, lastVisitTime: '今天 14:00' },
  { id: 'fav_017', userId: 'user-wangwu', userName: '王五', resourceType: 'table', resourceId: 'dws_user_value', resourceName: '用户价值宽表', resourcePath: '/discovery/data-map/table/dws_user_value', group: 'team', tags: ['价值', 'DWS'], notification: 'on_change', createTime: '2025-06-15 10:00', visitCount: 134, lastVisitTime: '今天 13:00' },
  { id: 'fav_018', userId: 'user-caiwu', userName: '财务主管', resourceType: 'report', resourceId: 'monthly_settlement', resourceName: '月度结算报表', resourcePath: '/exploration/indicator-dashboard', group: 'team', tags: ['财务', '定期'], notification: 'weekly', createTime: '2025-06-01 09:00', visitCount: 45, lastVisitTime: '上周' },
  { id: 'fav_019', userId: 'user-chanpin', userName: '产品经理', resourceType: 'audience', resourceId: 'aud_017', resourceName: '高学历已婚用户', resourcePath: '/exploration/customer-center/audience-system/audience-management', group: 'personal', tags: ['产品调研'], notification: 'none', createTime: '2025-06-15 11:20', visitCount: 23, lastVisitTime: '5 天前' },
  { id: 'fav_020', userId: 'system', userName: '系统', resourceType: 'dashboard', resourceId: 'company_overview', resourceName: '公司经营总览', resourcePath: '/exploration/indicator-dashboard', group: 'shared', tags: ['官方', '必读'], notification: 'weekly', createTime: '2025-01-01 00:00', visitCount: 5678, lastVisitTime: '今天 16:00' }
]
