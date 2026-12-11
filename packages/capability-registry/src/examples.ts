import type { CapabilityInput } from './schema.js'

/**
 * 示例能力定义（与蓝图工具目录一致）
 * 生产环境应由 generate 脚本从 capabilities/*.yaml 生成，此处仅作演示与测试样本。
 */
export const exampleCapabilities: CapabilityInput[] = [
  {
    id: 'get_metric_definition',
    version: '1.0.0',
    title: '查询指标口径',
    description: '按指标 code 返回指标定义、口径与别名，数据来自 semantic-contract。',
    layer: 'L1',
    primitive: 'tool',
    requiredScopes: ['metric:read'],
    owner: 'data-governance',
    dryRun: false,
    audit: 'read',
    handler: 'semantic-contract/metrics.getByCode',
    knowledgeRefs: ['metric://{code}'],
    whenToUse: '员工询问指标口径、定义、别名或计算规则时使用；需要指标数值时改用 query_metrics。',
    whenNotToUse: ['查询指标数值趋势', '查询物理表字段信息'],
    examples: [
      { utterance: '活跃用户的口径是什么', args: { code: 'active_user' } }
    ]
  },
  {
    id: 'search_assets',
    version: '1.2.0',
    title: '检索数据资产',
    description: '按关键词与类型检索资产目录中的表、指标、外数与 API。',
    layer: 'L2',
    primitive: 'tool',
    requiredScopes: ['search:read'],
    owner: 'data-platform',
    dryRun: false,
    audit: 'read',
    handler: 'data-community-app/api/community.search',
    knowledgeRefs: ['asset://{assetId}'],
    whenToUse: '员工想找某类数据资产、只记得关键词、需要定位表或指标时使用。',
    whenNotToUse: ['已知资产 ID 要看详情', '要查资产的具体数值'],
    examples: [
      { utterance: '帮我找客户相关的表', args: { query: '客户', type: 'table' } }
    ]
  },
  {
    id: 'query_metrics',
    version: '1.0.0',
    title: '指标查询',
    description: '按维度与时间范围查询指标值，执行前需确认查询范围。',
    layer: 'L3',
    primitive: 'tool',
    requiredScopes: ['query:execute', 'metric:read'],
    owner: 'data-platform',
    dryRun: true,
    audit: 'write',
    handler: 'data-community-app/api/unified-query.execute',
    knowledgeRefs: ['metric://{code}'],
    whenToUse: '员工要查看指标数值、趋势、按维度拆解时使用；默认 dry_run 仅预览查询范围。',
    whenNotToUse: ['只问指标定义', '查询明细客户数据'],
    examples: [
      { utterance: '查最近 7 天活跃用户数', args: { codes: ['active_user'], timeRange: '7d' } }
    ]
  },
  {
    id: 'apply_data_permission',
    version: '1.0.0',
    title: '申请数据权限',
    description: '发起表级数据权限申请，默认 dry_run，需审批后生效。',
    layer: 'L4',
    primitive: 'tool',
    requiredScopes: ['permission:write'],
    owner: 'data-governance',
    dryRun: true,
    audit: 'write',
    handler: 'data-community-app/api/permission.apply',
    knowledgeRefs: ['asset://{assetId}'],
    whenToUse: '员工明确要求申请某张表或字段的访问权限时使用；只生成申请单，不直接授权。',
    whenNotToUse: ['查询自己已有的权限', '查询表结构'],
    examples: [
      { utterance: '帮我申请 user_profile 表的权限', args: { assetId: 'T1001', reason: '分析需要' } }
    ],
    idempotencyKey: 'assetId'
  },
  {
    id: 'acknowledge_alert',
    version: '1.1.0',
    title: '确认告警',
    description: '确认监控告警，需二次确认并写入操作审计。',
    layer: 'L4',
    primitive: 'tool',
    requiredScopes: ['alert:ack'],
    owner: 'report-monitor',
    dryRun: false,
    audit: 'write',
    handler: 'report-monitor-backend/alerts.acknowledge',
    whenToUse: '值班人员明确要求确认某条告警时使用，需 confirmed=true。',
    whenNotToUse: ['查看告警列表', '关闭告警规则'],
    examples: [
      { utterance: '确认告警 A100', args: { id: 'A100' } }
    ],
    idempotencyKey: 'id'
  }
]
