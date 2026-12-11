import type { KnowledgeInput } from './types.js'

/** 演示知识种子：与 semantic-contract 术语 / 部门语境保持一致，内容只在此维护 */
export const knowledgeSeed: readonly KnowledgeInput[] = [
  {
    id: 'kb-m1-meaning',
    kind: 'term',
    title: 'M1 逾期分级是什么意思',
    content: 'M1 指逾期 1-30 天的贷款账户。数字社区内部口径以 M1+ 统计（含 M1 及以上），监管报送场景使用 90 天+ 口径，两者不可混用。',
    tags: ['M1', '逾期', '口径', 'risk'],
    relatedRefs: ['metric://overdue_rate', 'metric://fpd30'],
    owner: 'risk-governance',
    status: 'published',
    version: '1.0.0',
    reviewedBy: 'risk-owner',
    reviewedAt: Date.now(),
    source: 'import',
    createdAt: Date.now(),
    updatedAt: Date.now()
  },
  {
    id: 'kb-caliber-difference',
    kind: 'caliber-note',
    title: '同一指标在不同部门口径不同怎么办',
    content: '贷前"通过率"在市场部门指预授信通过率，在风险部门指终审通过率；贷后逾期率内部用 M1+/M3+，监管报送用 90 天+。回答时必须先确认部门语境，再逐项说明口径差异，不可只给单一数值。',
    tags: ['口径', '部门语境', '通过率', '逾期率'],
    relatedRefs: ['metric://apply_approval_rate', 'metric://overdue_rate'],
    owner: 'data-governance',
    status: 'published',
    version: '1.1.0',
    reviewedBy: 'data-owner',
    reviewedAt: Date.now(),
    source: 'manual',
    createdAt: Date.now(),
    updatedAt: Date.now()
  },
  {
    id: 'kb-metric-vs-query',
    kind: 'faq',
    title: '查指标口径和查指标数值该用哪个工具',
    content: '问"口径/定义/公式/别名"用 get_metric_definition；问"数值/趋势/按维度拆解"用 query_metrics。后者默认 dry_run 仅预览查询范围，需确认后才执行。',
    tags: ['工具选择', '指标', '口径', 'query_metrics'],
    relatedRefs: ['metric://active_user'],
    owner: 'data-platform',
    status: 'published',
    version: '1.0.0',
    reviewedBy: 'platform-owner',
    reviewedAt: Date.now(),
    source: 'manual',
    createdAt: Date.now(),
    updatedAt: Date.now()
  },
  {
    id: 'kb-permission-apply',
    kind: 'guide',
    title: '如何申请数据权限',
    content: '员工无法直接获得授权：通过 apply_data_permission 提交申请单（默认 dry_run 预览），经数据治理 owner 审批后生效。查询已有权限请走权限管理页面，不要调用申请工具。',
    tags: ['权限', '申请', '审批', 'dry_run'],
    relatedRefs: [],
    owner: 'data-governance',
    status: 'published',
    version: '1.0.0',
    reviewedBy: 'gov-owner',
    reviewedAt: Date.now(),
    source: 'manual',
    createdAt: Date.now(),
    updatedAt: Date.now()
  }
]
