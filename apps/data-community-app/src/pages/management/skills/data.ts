/**
 * 技能维护页面数据层（前端 Demo，逻辑对齐 packages/skill-registry）
 * Skill over MCP：Skill 只编排注册中心已有的原子能力，不重复实现能力。
 */

export type SkillStatus = 'draft' | 'pending' | 'published' | 'archived'
export type SkillCategory = 'discovery' | 'metadata' | 'analysis' | 'customer' | 'governance' | 'operation' | 'knowledge'

export const CATEGORY_LABELS: Record<SkillCategory, string> = {
  discovery: '资产发现', metadata: '元数据语义', analysis: '查询分析',
  customer: '客户洞察', governance: '治理质量', operation: '操作审批', knowledge: '知识协同'
}

export const CATEGORY_COLORS: Record<SkillCategory, string> = {
  discovery: 'blue', metadata: 'cyan', analysis: 'green', customer: 'purple',
  governance: 'orange', operation: 'red', knowledge: 'gray'
}

export const STATUS_LABELS: Record<SkillStatus, string> = {
  draft: '草稿', pending: '待审核', published: '已发布', archived: '已归档'
}

export const STATUS_COLORS: Record<SkillStatus, string> = {
  draft: 'gray', pending: 'orange', published: 'green', archived: 'red'
}

/** 已注册 MCP 工具元数据（对齐 capability-registry/capabilities/*.yaml） */
export const REGISTERED_TOOLS: Record<string, { layer: string; scopes: string[]; dryRun: boolean; audit: string }> = {
  get_metric_definition: { layer: 'L1', scopes: ['metric:read'], dryRun: false, audit: 'read' },
  get_table_metadata: { layer: 'L1', scopes: ['asset:read'], dryRun: false, audit: 'read' },
  get_lineage: { layer: 'L1', scopes: ['lineage:read'], dryRun: false, audit: 'read' },
  search_assets: { layer: 'L2', scopes: ['search:read'], dryRun: false, audit: 'read' },
  check_asset_readiness: { layer: 'L3', scopes: ['asset:read', 'lineage:read'], dryRun: true, audit: 'read' },
  request_asset_online: { layer: 'L4', scopes: ['quality:write'], dryRun: true, audit: 'write' },
  approve_asset_online: { layer: 'L4', scopes: ['permission:write'], dryRun: true, audit: 'write' },
  offline_asset: { layer: 'L4', scopes: ['quality:write'], dryRun: true, audit: 'write' },
  query_metrics: { layer: 'L3', scopes: ['query:execute', 'metric:read'], dryRun: true, audit: 'write' },
  apply_data_permission: { layer: 'L4', scopes: ['permission:write'], dryRun: true, audit: 'write' },
  acknowledge_alert: { layer: 'L4', scopes: ['alert:ack'], dryRun: false, audit: 'write' }
}

/** 数字社区能力类型谱系（用户任务视角） */
export const capabilityTypes = [
  { category: 'discovery', name: '资产发现', tasks: '找表找数 / 资产目录 / 指标字典 / API 市场', layer: 'L1-L2 只读', tone: '#165dff' },
  { category: 'metadata', name: '元数据与语义', tasks: '表结构 / owner / 分级分类 / 血缘 / 指标口径', layer: 'L1 Resources', tone: '#0fc6c2' },
  { category: 'analysis', name: '查询与分析', tasks: '即席 SQL / 指标查询 / 报表看板 / 调度任务', layer: 'L3 受控执行', tone: '#00b42a' },
  { category: 'customer', name: '客户洞察', tasks: '客户画像 / 关系图谱 / 征信 / 贷后明细', layer: 'L3 复合查询', tone: '#722ed1' },
  { category: 'governance', name: '治理与质量', tasks: '质量校验 / 数据标准 / 上下架 / 分级分类', layer: 'L4 治理配置', tone: '#ff7d00' },
  { category: 'operation', name: '操作与审批', tasks: '权限申请 / 审批 / 告警确认', layer: 'L4 审批写入', tone: '#f53f3f' },
  { category: 'knowledge', name: '知识与协同', tasks: '知识维护 / 通知 / 工作台入口', layer: '支撑层', tone: '#86909c' }
]

export interface SkillStep {
  id: string
  tool: string
  description: string
  args: Record<string, unknown>
  captures: string[]
  continueOnError?: boolean
}

export interface SkillItem {
  id: string
  name: string
  description: string
  triggers: string[]
  version: string
  status: SkillStatus
  owner: string
  category: SkillCategory
  allowedTools: string[]
  knowledgeRefs: string[]
  inputs: Array<{ name: string; description: string; required: boolean; example?: string }>
  steps: SkillStep[]
  outputTemplate: string
  reviewedBy?: string
  reviewedAt?: number
  source: 'manual' | 'import'
  createdAt: number
  updatedAt: number
  replacement?: string
}

const day = 86400000
const now = Date.now()

export function createSeedSkills(): SkillItem[] {
  return [
    {
      id: 'metric-glossary-explain', name: '指标口径答疑',
      description: '员工问指标定义/公式/部门口径差异时使用：先查指标定义，再注入口径解读知识',
      triggers: ['指标口径', '什么意思', '定义', '公式', '部门差异'],
      version: '1.0.0', status: 'published', owner: 'data-governance', category: 'metadata',
      allowedTools: ['get_metric_definition'],
      knowledgeRefs: ['knowledge://kb-caliber-difference', 'knowledge://kb-m1-meaning'],
      inputs: [{ name: 'metricCode', description: '指标编码', required: true, example: 'overdue_rate' }],
      steps: [{ id: 'lookup', tool: 'get_metric_definition', description: '查询指标权威定义与版本', args: { code: '{{input.metricCode}}' }, captures: ['definition', 'version'] }],
      outputTemplate: '指标 {{input.metricCode}} 的定义：{{steps.lookup.output.definition}}（口径版本 {{steps.lookup.output.version}}）',
      reviewedBy: 'gov-owner', reviewedAt: now - 10 * day, source: 'manual', createdAt: now - 20 * day, updatedAt: now - 10 * day
    },
    {
      id: 'asset-discovery-brief', name: '资产发现简报',
      description: '员工要找表找数时：检索资产并给出 owner、分级与关联指标',
      triggers: ['找表', '有哪些数据', '资产', '数据在哪'],
      version: '1.1.0', status: 'published', owner: 'data-platform', category: 'discovery',
      allowedTools: ['search_assets', 'get_metric_definition'],
      knowledgeRefs: ['knowledge://kb-metric-vs-query'],
      inputs: [{ name: 'query', description: '检索关键词', required: true, example: '逾期' }],
      steps: [
        { id: 'search', tool: 'search_assets', description: '按关键词检索数据资产', args: { query: '{{input.query}}' }, captures: ['assets'] },
        { id: 'metric-hint', tool: 'get_metric_definition', description: '补充关联指标定义（可选）', args: { code: '{{input.query}}' }, captures: ['definition'], continueOnError: true }
      ],
      outputTemplate: '检索「{{input.query}}」：找到 {{steps.search.output.assets}}；关联指标口径：{{steps.metric-hint.output.definition}}',
      reviewedBy: 'platform-owner', reviewedAt: now - 5 * day, source: 'manual', createdAt: now - 15 * day, updatedAt: now - 5 * day
    },
    {
      id: 'metric-query-with-caliber', name: '带口径确认的指标查询',
      description: '查指标数值/趋势时：先确认口径，再 dryRun 预览查询，避免跨部门口径混用',
      triggers: ['查指标', '趋势', '多少', '按维度', '指标值'],
      version: '1.2.0', status: 'published', owner: 'data-platform', category: 'analysis',
      allowedTools: ['get_metric_definition', 'query_metrics'],
      knowledgeRefs: ['knowledge://kb-caliber-difference'],
      inputs: [
        { name: 'metricCode', description: '指标编码', required: true, example: 'active_user' },
        { name: 'dateRange', description: '时间范围', required: false, example: '最近30天' }
      ],
      steps: [
        { id: 'caliber', tool: 'get_metric_definition', description: '先取权威口径', args: { code: '{{input.metricCode}}' }, captures: ['definition', 'version'] },
        { id: 'query', tool: 'query_metrics', description: 'dryRun 预览查询范围', args: { code: '{{input.metricCode}}', dateRange: '{{input.dateRange}}', dryRun: true }, captures: ['result'] }
      ],
      outputTemplate: '按口径 v{{steps.caliber.output.version}} 查询 {{input.metricCode}}：{{steps.query.output.result}}',
      reviewedBy: 'platform-owner', reviewedAt: now - 2 * day, source: 'manual', createdAt: now - 12 * day, updatedAt: now - 2 * day
    },
    {
      id: 'asset-online-precheck', name: '资产上线前检查',
      description: '员工问某资产能不能上线时：先跑五项预检，再按血缘确认下游影响，给出待补清单（不实际变更状态）',
      triggers: ['能不能上线', '上线检查', '预检', '还缺什么', '质量达标吗'],
      version: '1.0.0', status: 'published', owner: 'data-platform', category: 'operation',
      allowedTools: ['check_asset_readiness', 'get_lineage'],
      knowledgeRefs: ['knowledge://kb-permission-apply'],
      inputs: [{ name: 'assetId', description: '资产 ID', required: true, example: 'dws_loan_overdue' }],
      steps: [
        { id: 'precheck', tool: 'check_asset_readiness', description: '五项上线闸门预检', args: { assetId: '{{input.assetId}}' }, captures: ['ready', 'hardFailures', 'softWarnings'] },
        { id: 'lineage', tool: 'get_lineage', description: '确认上下游血缘是否可追溯', args: { asset: '{{input.assetId}}', direction: 'downstream', depth: 1 }, captures: ['nodes'] }
      ],
      outputTemplate: '资产 {{input.assetId}} 预检：{{steps.precheck.output.ready}}；硬性未通过：{{steps.precheck.output.hardFailures}}；软性提示：{{steps.precheck.output.softWarnings}}。',
      reviewedBy: 'platform-owner', reviewedAt: now - day, source: 'manual', createdAt: now - 3 * day, updatedAt: now - day
    },
    {
      id: 'field-impact-report', name: '字段变更影响报告',
      description: '员工问某字段改动影响范围时：先取表元数据确认口径与 owner，再沿字段级血缘递归分析下游',
      triggers: ['影响哪些', '改字段', '下游', '血缘', '改动风险'],
      version: '1.0.0', status: 'published', owner: 'data-governance', category: 'metadata',
      allowedTools: ['get_table_metadata', 'get_lineage'],
      knowledgeRefs: ['knowledge://kb-caliber-difference'],
      inputs: [{ name: 'field', description: '表.字段，如 dim_user.user_id', required: true, example: 'dim_user.user_id' }],
      steps: [
        { id: 'meta', tool: 'get_table_metadata', description: '确认表 owner、口径与敏感级别', args: { table: '{{input.field}}' }, captures: ['metadata'] },
        { id: 'impact', tool: 'get_lineage', description: '递归分析字段下游影响', args: { asset: '{{input.field}}', direction: 'impact', depth: 3 }, captures: ['impact'] }
      ],
      outputTemplate: '字段 {{input.field}} 的影响报告：owner/口径见元数据；受影响下游 {{steps.impact.output.impact.totalAffected}} 个字段。',
      reviewedBy: 'gov-owner', reviewedAt: now - day, source: 'manual', createdAt: now - 4 * day, updatedAt: now - day
    },
    {
      id: 'permission-request-guide', name: '数据权限申请引导',
      description: '员工申请权限时：解释流程，dryRun 生成申请单，审批由人完成',
      triggers: ['申请权限', '没权限', '查不到', '授权'],
      version: '1.0.0', status: 'pending', owner: 'data-governance', category: 'operation',
      allowedTools: ['apply_data_permission'], knowledgeRefs: ['knowledge://kb-permission-apply'],
      inputs: [{ name: 'assetId', description: '资产 ID', required: true, example: 'T1001' }],
      steps: [{ id: 'apply', tool: 'apply_data_permission', description: 'dryRun 生成权限申请单', args: { assetId: '{{input.assetId}}', dryRun: true }, captures: ['requestId', 'preview'] }],
      outputTemplate: '权限申请单 {{steps.apply.output.requestId}} 已预览，需治理 owner 审批后生效。',
      source: 'manual', createdAt: now - 3 * day, updatedAt: now - day
    },
    {
      id: 'customer-risk-review', name: '客户逾期风险复核',
      description: '风控复核客户逾期风险：串联口径与指标查询（客户 360 能力待注册后补充）',
      triggers: ['客户风险', '逾期复核', '客户画像', 'FPD30'],
      version: '0.2.0', status: 'draft', owner: 'risk-analyst-team', category: 'customer',
      allowedTools: ['get_metric_definition', 'query_metrics'],
      knowledgeRefs: ['knowledge://kb-m1-meaning'],
      inputs: [{ name: 'customerId', description: '客户 ID', required: true, example: 'C10086' }],
      steps: [
        { id: 'caliber', tool: 'get_metric_definition', description: '确认 FPD30 口径', args: { code: 'fpd30' }, captures: ['definition'] },
        { id: 'metrics', tool: 'query_metrics', description: 'dryRun 查询逾期指标', args: { code: 'fpd30', customerId: '{{input.customerId}}', dryRun: true }, captures: ['values'] }
      ],
      outputTemplate: '客户 {{input.customerId}} 逾期复核：口径={{steps.caliber.output.definition}}，指标={{steps.metrics.output.values}}',
      source: 'manual', createdAt: now - 2 * day, updatedAt: now - day
    }
  ]
}

/** 校验：与 skill-registry validateSkill 同构的简化版 */
export function validateSkillItem(skill: SkillItem): Array<{ level: 'error' | 'warning'; code: string; message: string }> {
  const issues: Array<{ level: 'error' | 'warning'; code: string; message: string }> = []
  for (const tool of skill.allowedTools) {
    if (!REGISTERED_TOOLS[tool]) {
      issues.push({ level: 'error', code: 'UNKNOWN_TOOL', message: `工具未在注册中心注册: ${tool}` })
    } else if (REGISTERED_TOOLS[tool]!.audit === 'write' && !REGISTERED_TOOLS[tool]!.dryRun) {
      issues.push({ level: 'warning', code: 'WRITE_WITHOUT_DRYRUN', message: `写工具 ${tool} 无 dryRun 门禁，需明确二次确认提示` })
    }
  }
  for (const step of skill.steps) {
    if (!skill.allowedTools.includes(step.tool)) {
      issues.push({ level: 'error', code: 'TOOL_NOT_ALLOWED', message: `步骤 ${step.id} 使用白名单外工具 ${step.tool}` })
    }
  }
  const declared = new Set(skill.inputs.map(i => i.name))
  const template = [...skill.steps.flatMap(s => Object.values(s.args).map(v => String(v))), skill.outputTemplate].join('\n')
  for (const m of template.matchAll(/\{\{input\.([a-zA-Z0-9_]+)\}\}/g)) {
    if (!declared.has(m[1]!)) issues.push({ level: 'error', code: 'UNDECLARED_INPUT', message: `引用了未声明的输入: ${m[1]}` })
  }
  return issues
}

export interface PlannedCall {
  seq: number
  stepId: string
  tool: string
  layer: string
  description: string
  args: Record<string, unknown>
  scopes: string[]
  requiresDryRun: boolean
}

/** 执行计划：输入插值 + 注册中心 scope/dryRun 注入 */
export function buildPlan(skill: SkillItem, input: Record<string, string>): PlannedCall[] {
  const fill = (v: unknown): unknown => {
    if (typeof v === 'string') return v.replace(/\{\{input\.([a-zA-Z0-9_]+)\}\}/g, (_, k: string) => input[k] ?? `{{input.${k}}}`)
    if (Array.isArray(v)) return v.map(fill)
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fill(x)]))
    return v
  }
  return skill.steps.map((step, index) => {
    const meta = REGISTERED_TOOLS[step.tool]!
    return {
      seq: index + 1, stepId: step.id, tool: step.tool, layer: meta.layer,
      description: step.description, args: fill(step.args) as Record<string, unknown>,
      scopes: meta.scopes, requiresDryRun: meta.dryRun
    }
  })
}

export function bumpVersion(version: string): string {
  const [major, minor, patch] = version.split('.').map(Number)
  return `${major}.${minor}.${(patch ?? 0) + 1}`
}
