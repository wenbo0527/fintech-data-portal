import type { SkillInput } from './types.js'

const now = Date.now()

/** 演示 Skill：全部只编排已注册的 5 个 MCP 能力，并引用知识层条目 */
export const skillSeed: readonly SkillInput[] = [
  {
    id: 'metric-glossary-explain',
    name: '指标口径答疑',
    description: '员工问指标定义/公式/部门口径差异时使用：先查指标定义，再注入口径解读知识',
    triggers: ['指标口径', '什么意思', '定义', '公式', '部门差异'],
    version: '1.0.0',
    status: 'published',
    owner: 'data-governance',
    category: 'metadata',
    allowedTools: ['get_metric_definition'],
    knowledgeRefs: ['knowledge://kb-caliber-difference', 'knowledge://kb-m1-meaning'],
    inputs: [{ name: 'metricCode', description: '指标编码，如 active_user', required: true, example: 'overdue_rate' }],
    steps: [
      {
        id: 'lookup', tool: 'get_metric_definition',
        description: '查询指标权威定义与版本',
        args: { code: '{{input.metricCode}}' },
        captures: ['definition', 'version']
      }
    ],
    outputTemplate: '指标 {{input.metricCode}} 的定义：{{steps.lookup.output.definition}}（口径版本 {{steps.lookup.output.version}}）',
    reviewedBy: 'gov-owner', reviewedAt: now, source: 'manual', createdAt: now - 20 * 86400000, updatedAt: now - 10 * 86400000
  },
  {
    id: 'asset-discovery-brief',
    name: '资产发现简报',
    description: '员工要找表找数时：检索资产并给出 owner、分级与关联指标，帮助快速判断是否可用',
    triggers: ['找表', '有哪些数据', '资产', '数据在哪'],
    version: '1.1.0',
    status: 'published',
    owner: 'data-platform',
    category: 'discovery',
    allowedTools: ['search_assets', 'get_metric_definition'],
    knowledgeRefs: ['knowledge://kb-metric-vs-query'],
    inputs: [{ name: 'query', description: '检索关键词', required: true, example: '逾期' }],
    steps: [
      {
        id: 'search', tool: 'search_assets',
        description: '按关键词检索数据资产',
        args: { query: '{{input.query}}' },
        captures: ['assets']
      },
      {
        id: 'metric-hint', tool: 'get_metric_definition',
        description: '补充关联指标定义（可选）',
        args: { code: '{{input.query}}' },
        captures: ['definition'], continueOnError: true
      }
    ],
    outputTemplate: '检索「{{input.query}}」：找到 {{steps.search.output.assets}}；关联指标口径：{{steps.metric-hint.output.definition}}',
    reviewedBy: 'platform-owner', reviewedAt: now, source: 'manual', createdAt: now - 15 * 86400000, updatedAt: now - 5 * 86400000
  },
  {
    id: 'metric-query-with-caliber',
    name: '带口径确认的指标查询',
    description: '员工要查指标数值/趋势时：先确认口径定义，再执行查询（dryRun 预览）并向用户说明口径版本',
    triggers: ['查指标', '趋势', '多少', '按维度', '指标值'],
    version: '1.2.0',
    status: 'published',
    owner: 'data-platform',
    category: 'analysis',
    allowedTools: ['get_metric_definition', 'query_metrics'],
    knowledgeRefs: ['knowledge://kb-caliber-difference'],
    inputs: [
      { name: 'metricCode', description: '指标编码', required: true, example: 'active_user' },
      { name: 'dateRange', description: '时间范围', required: false, example: '最近30天' }
    ],
    steps: [
      {
        id: 'caliber', tool: 'get_metric_definition',
        description: '先取权威口径，避免跨部门口径混用',
        args: { code: '{{input.metricCode}}' },
        captures: ['definition', 'version']
      },
      {
        id: 'query', tool: 'query_metrics',
        description: 'dryRun 预览查询范围，待用户确认后执行',
        args: { code: '{{input.metricCode}}', dateRange: '{{input.dateRange}}', dryRun: true },
        captures: ['result']
      }
    ],
    outputTemplate: '按口径 v{{steps.caliber.output.version}} 查询 {{input.metricCode}}：{{steps.query.output.result}}',
    reviewedBy: 'platform-owner', reviewedAt: now, source: 'manual', createdAt: now - 12 * 86400000, updatedAt: now - 2 * 86400000
  },
  {
    id: 'permission-request-guide',
    name: '数据权限申请引导',
    description: '员工申请数据权限时：先解释流程知识，再 dryRun 生成申请单，审批环节由人完成',
    triggers: ['申请权限', '没权限', '查不到', '授权'],
    version: '1.0.0',
    status: 'pending',
    owner: 'data-governance',
    category: 'operation',
    allowedTools: ['apply_data_permission'],
    knowledgeRefs: ['knowledge://kb-permission-apply'],
    inputs: [{ name: 'assetId', description: '资产 ID', required: true, example: 'T1001' }],
    steps: [
      {
        id: 'apply', tool: 'apply_data_permission',
        description: 'dryRun 生成权限申请单，不直接授权',
        args: { assetId: '{{input.assetId}}', dryRun: true },
        captures: ['requestId', 'preview']
      }
    ],
    outputTemplate: '权限申请单 {{steps.apply.output.requestId}} 已预览：{{steps.apply.output.preview}}；需数据治理 owner 审批后生效。',
    source: 'manual', createdAt: now - 3 * 86400000, updatedAt: now - 1 * 86400000
  },
  {
    id: 'customer-risk-review',
    name: '客户逾期风险复核',
    description: '风控人员复核客户逾期风险：串联指标口径与指标查询，知识层提供 FPD30 解读（客户 360 工具待注册后补充）',
    triggers: ['客户风险', '逾期复核', '客户画像', 'FPD30'],
    version: '0.2.0',
    status: 'draft',
    owner: 'risk-analyst-team',
    category: 'customer',
    allowedTools: ['get_metric_definition', 'query_metrics'],
    knowledgeRefs: ['knowledge://kb-m1-meaning', 'knowledge://kb-vintage-analysis'],
    inputs: [{ name: 'customerId', description: '客户 ID', required: true, example: 'C10086' }],
    steps: [
      {
        id: 'caliber', tool: 'get_metric_definition',
        description: '确认 FPD30 指标口径（等待客户 360 能力注册后补充客户维度查询）',
        args: { code: 'fpd30' },
        captures: ['definition']
      },
      {
        id: 'metrics', tool: 'query_metrics',
        description: '查询该客户相关逾期指标（dryRun 预览）',
        args: { code: 'fpd30', customerId: '{{input.customerId}}', dryRun: true },
        captures: ['values']
      }
    ],
    outputTemplate: '客户 {{input.customerId}} 逾期复核：口径={{steps.caliber.output.definition}}，指标={{steps.metrics.output.values}}',
    source: 'manual', createdAt: now - 2 * 86400000, updatedAt: now - 1 * 86400000
  }
]
