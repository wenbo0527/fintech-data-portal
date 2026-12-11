/**
 * MCP 能力体系建设蓝图 - 静态展示数据
 * 本文件仅用于方案可视化，不代表能力已上线。
 */

export interface Principle {
  icon: string
  title: string
  desc: string
  tone: string
}

export interface Layer {
  level: string
  name: string
  question: string
  modules: string[]
  primitive: string
  primitiveTone: string
  tools: string[]
  color: string
  bg: string
}

export interface Primitive {
  icon: string
  name: string
  desc: string
  examples: string[]
  tone: string
}

export interface ToolItem {
  name: string
  desc: string
  params: string
  permission: string
}

export interface ToolGroup {
  key: string
  tab: string
  layer: string
  tools: ToolItem[]
}

export interface TruthSource {
  name: string
  where: string
  risk: string
}

export interface OutputItem {
  icon: string
  name: string
  desc: string
}

export interface FlowStep {
  icon: string
  name: string
  desc: string
}

export interface RoadmapItem {
  phase: string
  title: string
  goal: string
  output: string
  tone: string
}

export const principles: Principle[] = [
  {
    icon: 'safe',
    title: '不绕开治理',
    desc: '权限、审批、审计沿用社区现有体系（角色模型 + 操作日志），MCP 不是后门。',
    tone: '#f53f3f'
  },
  {
    icon: 'loop',
    title: '不重造能力',
    desc: 'MCP 层只做语义封装与编排，底层统一调用社区 service，避免两套逻辑漂移。',
    tone: '#165dff'
  },
  {
    icon: 'experiment',
    title: '场景驱动',
    desc: '员工说的是“帮我看这个指标为什么跌”，而不是“调用 GET /api/metrics”。',
    tone: '#00b42a'
  }
]

export const layers: Layer[] = [
  {
    level: 'L1',
    name: '元数据层',
    question: '有什么数据、什么意思、从哪来',
    modules: ['资产目录', '数据模型', '指标地图', '数据标准', '分级分类', '血缘', 'semantic-contract'],
    primitive: 'Resources',
    primitiveTone: 'blue',
    tools: ['get_asset_detail', 'get_metric_definition', 'get_lineage'],
    color: '#165dff',
    bg: '#f0f5ff'
  },
  {
    level: 'L2',
    name: '检索发现层',
    question: '怎么找到我要的数据',
    modules: ['全局搜索', '数据地图', '客户 360', 'API 市场'],
    primitive: 'Tools',
    primitiveTone: 'cyan',
    tools: ['search_assets', 'get_customer_360'],
    color: '#0fc6c2',
    bg: '#e8fffb'
  },
  {
    level: 'L3',
    name: '查询分析层',
    question: '数据告诉我什么',
    modules: ['统一查询', '指标中心', '报表', '数据探索'],
    primitive: 'Tools',
    primitiveTone: 'green',
    tools: ['query_metrics', 'run_saved_report', 'explain_metric_change'],
    color: '#00b42a',
    bg: '#e8ffea'
  },
  {
    level: 'L4',
    name: '操作执行层',
    question: '帮我做点什么（需要门禁）',
    modules: ['权限申请/审批', '质量任务', '资产上下架', '告警确认'],
    primitive: 'Tools · dry_run',
    primitiveTone: 'orange',
    tools: ['apply_data_permission', 'create_quality_task', 'acknowledge_alert'],
    color: '#ff7d00',
    bg: '#fff7e8'
  }
]

export const primitives: Primitive[] = [
  {
    icon: 'book',
    name: 'Resources',
    desc: '把元数据变成按需拉取的上下文，不把整个数据字典塞进 prompt。已实现：知识条目 knowledge:// + 动态资源读取器（scope 管控 + PII 脱敏）。',
    examples: ['knowledge://{id}', 'metric://{code}', 'lineage://{assetId}'],
    tone: '#165dff'
  },
  {
    icon: 'thunderbolt',
    name: 'Tools',
    desc: '一个工具对应一个员工意图，内部聚合多个接口，而非 1:1 代理 REST。',
    examples: ['search_assets()', 'query_metrics()', 'get_customer_360()'],
    tone: '#ff7d00'
  },
  {
    icon: 'code',
    name: 'Prompts',
    desc: '知识召回驱动的场景模板：按参数检索 top-N 知识，带信任边界注入，防注入与知识污染。已实现 3 个内置模板。',
    examples: ['explain-metric-caliber', 'choose-right-tool', 'permission-request-guide'],
    tone: '#00b42a'
  }
]

export const toolCatalog: ToolGroup[] = [
  {
    key: 'metadata',
    tab: '元数据获取',
    layer: 'L1 · Resources / Tools',
    tools: [
      { name: 'search_assets', desc: '按关键词与类型检索数据资产', params: 'query, type?, filters?', permission: '全员' },
      { name: 'get_asset_detail', desc: '查看字段、owner、分级分类等详情', params: 'assetId', permission: '全员' },
      { name: 'get_metric_definition', desc: '读取指标口径（复用 semantic-contract）', params: 'code', permission: '全员' },
      { name: 'get_lineage', desc: '按方向/深度追溯血缘', params: 'assetId, direction, depth', permission: '全员' },
      { name: 'get_data_standard', desc: '查询某业务域的数据标准', params: 'domain', permission: '全员' }
    ]
  },
  {
    key: 'analysis',
    tab: '查询分析',
    layer: 'L2 / L3 · Tools',
    tools: [
      { name: 'query_metrics', desc: '按维度与时间范围查询指标', params: 'codes, dimensions?, timeRange?', permission: '按指标权限' },
      { name: 'get_customer_360', desc: '客户全景视图聚合查询', params: 'customerId', permission: '风控/分析师' },
      { name: 'run_saved_report', desc: '执行已保存报表并返回结果', params: 'reportId, params?', permission: '按报表权限' },
      { name: 'explain_metric_change', desc: '指标异动解释（结合监控 explore）', params: 'code, period', permission: '分析师' }
    ]
  },
  {
    key: 'action',
    tab: '操作执行',
    layer: 'L4 · Tools（带门禁）',
    tools: [
      { name: 'apply_data_permission', desc: '发起数据权限申请，默认 dry_run', params: 'assetId, reason', permission: '申请后审批' },
      { name: 'create_quality_task', desc: '创建数据质量校验任务', params: 'tableId, rules', permission: '数据管理员' },
      { name: 'acknowledge_alert', desc: '确认告警，需二次确认 + 审计', params: 'id', permission: '值班人' }
    ]
  }
]

export const truthSources: TruthSource[] = [
  { name: '业务知识', where: 'semantic-contract / docs / 人脑', risk: '改了口径文档，AI 仍按旧口径回答' },
  { name: '接口定义', where: '后端 zod schema / mock / API 文档', risk: '接口改了，工具 schema 没跟上' },
  { name: '工具定义', where: 'MCP 工具描述与参数', risk: '手写第三份真相，描述过时、参数对不上' }
]

export const generatedOutputs: OutputItem[] = [
  { icon: 'thunderbolt', name: 'MCP tool schema', desc: 'AI 看到的工具描述与入参出参' },
  { icon: 'code', name: 'TypeScript 类型', desc: '开发侧校验代码与前端类型' },
  { icon: 'book', name: '接口文档 / 数据字典', desc: '员工侧可读的能力说明' },
  { icon: 'check', name: '契约测试用例', desc: 'CI 自动校验实现与契约一致' }
]

export const ciGuards: string[] = [
  '注册完整性：owner / 描述 / schema / 权限缺一不可',
  '实现一致性：schema 与后端实际字段一致',
  '引用有效性：引用的指标 code、资产 ID 必须存在',
  '孤儿检测：有接口未注册 / 有工具未实现就报错',
  '破坏性变更：删除或改名必须升版本并审批'
]

export const feedbackSteps: FlowStep[] = [
  { icon: 'edit', name: '能力变更', desc: '改能力定义 YAML' },
  { icon: 'sync', name: '自动生成', desc: '跑 generate 更新四类产物' },
  { icon: 'check', name: 'CI 守卫', desc: 'verify 拦截腐化' },
  { icon: 'eye', name: '调用观测', desc: '记录问法 / 失败 / 追问' },
  { icon: 'refresh', name: '知识反哺', desc: '失败聚类补齐元数据' }
]

export const governanceItems = [
  { icon: 'calendar', title: '版本与变更治理', desc: '语义化版本；废弃而非删除，保留观察期；兼容变更自动发布，破坏性变更审批 + 灰度 + 双跑 + 秒级回滚。' },
  { icon: 'user', title: '责任归属', desc: '每个能力定义文件有 owner（扩展 CODEOWNERS）；口径类业务 owner + 数据管家双签；无 owner 不允许上线。' }
]

export const roadmap: RoadmapItem[] = [
  { phase: 'P0', title: '能力契约化', goal: '把 mock 抽成 service，补 schema / 权限声明', output: '能力注册中心雏形', tone: '#165dff' },
  { phase: 'P1', title: '只读 MVP', goal: 'L1 元数据 + L2 检索工具上线', output: 'AI 查资产 / 指标 / 血缘', tone: '#0fc6c2' },
  { phase: 'P2', title: '查询分析', goal: 'L3 工具 + Resources 上下文', output: '指标查询 / 客户360 / 报表', tone: '#00b42a' },
  { phase: 'P3', title: '操作门禁', goal: 'L4 工具 + dry_run + 审计', output: '权限申请 / 质量任务 / 告警', tone: '#ff7d00' },
  { phase: 'P4', title: '场景化运营', goal: 'Prompts 模板 + 用量监控 + 治理', output: '完整体系，持续迭代', tone: '#722ed1' }
]

export const directoryTree = `packages/
├── capability-registry/          # 唯一事实源
│   ├── capabilities/             # 各能力 YAML 定义
│   ├── generated/                # 自动生成：types / mcp-schema / docs / tests
│   ├── scripts/generate.ts       # 生成器
│   └── scripts/verify.ts         # CI 守卫
├── semantic-contract/            # 指标口径知识（前端编译期引用）
├── semantic-server/              # 服务端语义层：口径版本化 / 影响分析 / 列级元数据
├── knowledge-server/             # 知识维护层：条目版本 / 审核 / 反哺 / 召回
├── lineage-server/               # 血缘服务端化：表级/字段级追踪 + 影响分析 + lineage://
├── asset-lifecycle-server/       # 上下架服务端化：状态机归一 + 预检闸门 + 审批流
├── skill-registry/               # Skill over MCP：任务剧本编排 / 交叉校验 / 执行计划
└── mcp-server/                   # 认证 + 协议 + 安全 + 评估 + tracing，只加载 generated

维护动作：改 YAML → 跑 generate → CI verify → 审批 → 发布 → SDK 生成

mcp-server/
├── auth/          # OAuth 2.1 / scope / audience / dry_run 门禁
├── protocol/      # 版本协商 / 能力声明 / structured output
├── security/      # injection / poisoning / PII
├── evals/         # golden set / 指标 / CI 门禁 / 看板 / 契约测试
├── telemetry/     # OTel tracing
├── operations/    # SLO 运营
└── gateway/       # 多 Server 组合网关`

/* ─────────── v2：对齐行业最佳实践的工程化升级 ─────────── */

export interface UpgradeItem {
  phase: string
  icon: string
  title: string
  current: string
  target: string
  points: string[]
  tone: string
}

export interface BenchmarkRow {
  name: string
  strength: string
  gap: string
}

export interface UpgradePhase {
  phase: string
  title: string
  gate: boolean
  items: string[]
}

/** P0 = 上线门槛；P1 = 上线后三个月内 */
export const upgradeItems: UpgradeItem[] = [
  {
    phase: 'P0',
    icon: 'safe',
    title: '认证与授权重构',
    current: 'Bearer token 透传 + 角色映射',
    target: 'OAuth 2.1 + PKCE · 最小 scope',
    points: ['per-tool scope 授权', 'audience-bound token（resource indicator）', '废弃简单 token passthrough（MCP 规范反模式）'],
    tone: '#f53f3f'
  },
  {
    phase: 'P0',
    icon: 'cloud',
    title: '协议能力补齐',
    current: 'stdio + HTTP/SSE，未管版本',
    target: '锁定协议版本 · Streamable HTTP',
    points: ['能力协商（capability negotiation）', 'structured output + elicitation', '多 Server 组合网关（规划）'],
    tone: '#165dff'
  },
  {
    phase: 'P0',
    icon: 'experiment',
    title: 'AI 特有安全纵深',
    current: '权限 / 审计 / dry_run',
    target: 'MCP 攻击面防护',
    points: ['防 prompt injection 与 tool poisoning', '工具描述信任边界 + 输出 PII 脱敏', '写操作 human-in-the-loop'],
    tone: '#ff7d00'
  },
  {
    phase: 'P0',
    icon: 'eye',
    title: '评估体系（evals）',
    current: '仅 OperationLog 审计',
    target: '工具调用质量可度量',
    points: ['golden set + LLM-as-judge', '工具选择 / 参数 / 任务成功率指标', 'OpenTelemetry tracing（GenAI 约定）'],
    tone: '#00b42a'
  },
  {
    phase: 'P1',
    icon: 'thunderbolt',
    title: '工具描述规范',
    current: '意图级工具 + 命名规范',
    target: '模型友好度标准化',
    points: ['when-to-use / when-not 说明', 'few-shot 示例参数 + 幂等键', '单用户可见工具数量预算'],
    tone: '#722ed1'
  },
  {
    phase: 'P1',
    icon: 'book',
    title: '语义层工程化',
    current: 'semantic-contract 前端注入 prompt',
    target: '服务端独立语义层',
    points: ['指标定义与物理实现解耦', '口径版本化 + 变更影响分析', '列级元数据：同义词 / 样例值 / join 提示'],
    tone: '#0fc6c2'
  }
]

export const benchmarks: BenchmarkRow[] = [
  { name: 'DataHub / OpenMetadata', strength: '治理流程 + MCP 入口设计', gap: '元数据丰富度、列级血缘与文档化' },
  { name: 'dbt Semantic Layer / Cube', strength: '口径治理思路一致', gap: '指标定义服务化、与物理层解耦' },
  { name: 'MCP 官方参考实现', strength: '分层模型与治理闭环', gap: '协议能力覆盖：elicitation / structured output / 多 Server' },
  { name: 'Backstage（内部平台）', strength: 'owner 制 + 能力注册', gap: '自助注册门户、catalog 化与 SDK 生成' }
]

export const upgradePhases: UpgradePhase[] = [
  {
    phase: 'P0',
    title: '上线门槛（Gate）',
    gate: true,
    items: [
      '认证：OAuth 2.1 + per-tool scope + audience 校验',
      '安全：injection / poisoning 防护 + PII 脱敏',
      '协议：版本锁定 + Streamable HTTP + 能力协商',
      '评估：evals 基线 + tracing 接入'
    ]
  },
  {
    phase: 'P1',
    title: '上线后三个月',
    gate: false,
    items: [
      '工具描述规范 + structured output 全量覆盖',
      '语义层服务端化 + 列级元数据补齐',
      '质量看板：工具选择 / 参数 / 任务成功率',
      'consumer-driven contract testing'
    ]
  },
  {
    phase: 'P2',
    title: '持续演进（已全部实现）',
    gate: false,
    items: [
      '自助能力注册门户：提交 → 校验 → 审批 → 发布 ✓',
      'SLO 运营：目标定义 / 连续违规检测 / 运营建议 ✓',
      '多 Server 组合网关：命名空间隔离 + 工具路由 ✓',
      'SDK 自动生成：从能力定义生成 TS 客户端 ✓'
    ]
  }
]

/* ─────────── 元数据维护体系可视化（服务端语义层） ─────────── */

export interface MetadataDomain {
  icon: string
  name: string
  desc: string
  owner: string
  mcpRole: string
  tone: string
}

export interface MetadataFlowStep {
  icon: string
  name: string
  desc: string
  artifact: string
}

/** 六类元数据及其维护责任与 MCP 角色 */
export const metadataDomains: MetadataDomain[] = [
  { icon: 'book', name: '指标口径', desc: '定义 / 公式 / 别名 / 多版本口径', owner: '业务 owner + 数据管家', mcpRole: 'metric:// URI · 口径工具引用', tone: '#165dff' },
  { icon: 'code', name: '列级元数据', desc: '字段语义 / 同义词 / 样例值 / join 提示', owner: '数据工程师', mcpRole: 'LLM 上下文 · 字段映射', tone: '#0fc6c2' },
  { icon: 'storage', name: '资产目录', desc: '表 / 指标 / 外数 / API 的台账', owner: '数据平台', mcpRole: 'asset:// URI · 检索工具', tone: '#722ed1' },
  { icon: 'link', name: '血缘关系', desc: '字段级上下游链路', owner: '数据平台', mcpRole: 'lineage:// URI · 血缘工具', tone: '#00b42a' },
  { icon: 'safe', name: '分级分类', desc: '敏感级别 / 脱敏策略', owner: '数据治理', mcpRole: '输出脱敏规则来源', tone: '#f53f3f' },
  { icon: 'user', name: '数据标准', desc: '业务术语 / 部门语境', owner: '业务域 owner', mcpRole: 'Prompts 语境注入', tone: '#ff7d00' }
]

/** 元数据维护全流程：从采集到 MCP 消费再到反哺 */
export const metadataFlow: MetadataFlowStep[] = [
  { icon: 'cloud', name: '采集接入', desc: '数据源接入、元数据自动采集', artifact: '数据源 / 采集任务' },
  { icon: 'edit', name: '建模维护', desc: '业务实体建模、字段语义补全', artifact: '数据模型 / 列级元数据' },
  { icon: 'sync', name: '版本发布', desc: '口径版本化、发布与下线', artifact: 'CaliberSnapshot v1/v2' },
  { icon: 'eye', name: '影响分析', desc: '口径变更 → 引用该指标的能力', artifact: 'ImpactReport' },
  { icon: 'thunderbolt', name: 'MCP 引用', desc: '能力通过 knowledgeRefs 引用，不复制内容', artifact: 'metric:// / asset://' },
  { icon: 'refresh', name: '调用反哺', desc: 'evals 失败聚类 → 补元数据', artifact: 'Golden set / 质量看板' }
]

/** 服务端语义层能力（packages/semantic-server 已实现） */
export const semanticLayerCapabilities = [
  { icon: 'sync', title: '口径版本化', desc: 'InMemoryCaliberRepository 按版本存快照；指标定义与物理实现解耦，变更只影响引用方。', status: '已实现' },
  { icon: 'eye', title: '变更影响分析', desc: 'analyzeImpact 扫描 knowledgeRefs，找出受影响的工具/资源/Prompt，自动触发 golden set 回放。', status: '已实现' },
  { icon: 'code', title: '列级元数据', desc: '同义词 / 脱敏样例 / join 提示 / 分级分类 / owner；buildColumnContext 对敏感列隐藏样例。', status: '已实现' },
  { icon: 'book', title: '语义契约引用', desc: '复用 packages/semantic-contract 的指标/术语/部门语境，MCP 侧只引用不复制。', status: '已实现' }
]

/** 元数据维护质量指标 */
export const metadataQuality = [
  { label: '口径版本覆盖率', value: '100%', note: '已发布指标均有版本快照' },
  { label: '列级元数据完整度', value: '82%', note: '同义词 / 样例 / join 提示' },
  { label: '敏感字段脱敏', value: '100%', note: '分级分类驱动输出脱敏' },
  { label: '变更影响可追溯', value: '100%', note: 'knowledgeRefs 全量登记' }
]

/* ─────────── 单一事实源落地链路（最后一公里） ─────────── */

export interface DeliveryStep {
  icon: string
  name: string
  command: string
  desc: string
  artifact: string
}

/** 维护动作链路：YAML → generate → verify → 审批 → 发布 → 运行 */
export const deliveryPipeline: DeliveryStep[] = [
  { icon: 'edit', name: '1. 编辑事实源', command: 'capabilities/*.yaml', desc: '在 YAML 中定义能力与知识引用', artifact: '11 个能力定义' },
  { icon: 'sync', name: '2. 生成产物', command: 'pnpm generate', desc: '一次生成 types/schema/docs/sdk', artifact: '6 个 generated 产物' },
  { icon: 'check', name: '3. CI 守卫', command: 'pnpm verify', desc: '完整性/引用/孤儿/破坏性变更', artifact: 'verify 通过' },
  { icon: 'user', name: '4. 审批发布', command: 'CapabilityPortal', desc: '提交 → 校验 → 审批 → 发布', artifact: '能力进入注册中心' },
  { icon: 'thunderbolt', name: '5. 运行服务', command: 'start:stdio / start:http', desc: '加载 generated，不手写工具', artifact: 'JSON-RPC 响应' }
]

/** 传输层与运行入口 */
export const transportModes = [
  { name: 'stdio', desc: '本地调试，逐行 JSON-RPC', command: 'pnpm --filter @app/mcp-server start:stdio', tone: '#165dff' },
  { name: 'Streamable HTTP', desc: '员工侧 POST /mcp，Bearer token', command: 'pnpm --filter @app/mcp-server start:http', tone: '#00b42a' }
]

/** Skill over MCP：能力类型 → 原子能力 → 任务剧本 */
export const skillOverMcp = [
  { layer: '原子能力层（MCP）', desc: 'Tools / Resources / Prompts：单一职责、scope 管控、dryRun 门禁、审计', items: ['11 个已注册能力（L1-L4）', 'knowledge:// / metric:// / lineage:// 资源', '上下架 L4 工具 + dryRun/confirmed 门禁'], tone: '#165dff' },
  { layer: '任务剧本层（Skill）', desc: '复合员工意图编排：工具白名单 + 执行步骤 + 输入模板 + 输出模板', items: ['能力只编排不重复实现', '知识只引用不复制', '写操作不绕过人工确认'], tone: '#00b42a' },
  { layer: '维护治理层', desc: '与知识层同构：版本化 / 审核流 / 归档替代 / 交叉校验', items: ['allowedTools 对注册中心校验', 'knowledgeRefs 对知识层校验', 'CI 守卫 + 运行时执行计划'], tone: '#722ed1' }
]

/** JSON-RPC 方法覆盖（三原语已全部接入运行时） */
export const jsonRpcMethods = [
  { group: 'Tools', methods: ['initialize', 'tools/list', 'tools/call'], tone: '#ff7d00' },
  { group: 'Resources', methods: ['resources/list', 'resources/read'], tone: '#165dff' },
  { group: 'Prompts', methods: ['prompts/list', 'prompts/get'], tone: '#00b42a' }
]

/** CI 守卫检查项 */
export const verifyChecks = [
  '注册完整性：owner / whenToUse / scope / handler 缺一不可',
  '实现一致性：YAML 与 generated/capabilities.json 逐字一致',
  '引用有效性：knowledgeRefs 格式合法（含 faq:// / knowledge://）',
  '孤儿检测：generated 有而 YAML 无的能力被拦截',
  '破坏性变更：删除 / 版本回退 / scope 移除被拦截'
]

/* ─────────── 知识维护体系（真正落地的知识层） ─────────── */

export interface KnowledgeTypeItem {
  name: string
  desc: string
  example: string
  tone: string
}

/** 知识类型：从结构化术语扩展到非结构化知识 */
export const knowledgeTypes: KnowledgeTypeItem[] = [
  { name: '术语释义', desc: '业务术语、逾期分级、风控概念', example: 'M1 = 逾期 1-30 天', tone: '#165dff' },
  { name: 'FAQ 问答', desc: '常见问题与标准答案', example: '查口径 vs 查数值用哪个工具', tone: '#00b42a' },
  { name: '使用指南', desc: '操作流程与步骤说明', example: '如何申请数据权限', tone: '#722ed1' },
  { name: '口径解读', desc: '多口径差异与部门语境', example: '通过率：市场=预授信 / 风险=终审', tone: '#ff7d00' },
  { name: '操作经验', desc: '踩坑记录与最佳实践', example: '大时间范围查询需分段', tone: '#0fc6c2' }
]

/** 知识维护闭环：与元数据维护闭环不同的“知识”链路 */
export const knowledgeLifecycle = [
  { icon: 'eye', name: '发现缺口', desc: 'evals 失败 / 员工追问 / 答不准' },
  { icon: 'edit', name: '生成草稿', desc: '反哺生成待审知识草稿' },
  { icon: 'user', name: 'owner 审核', desc: '审核通过才可发布' },
  { icon: 'sync', name: '版本发布', desc: '版本化 + 变更历史' },
  { icon: 'search', name: '按需召回', desc: 'top-N 检索，不整块塞 prompt' },
  { icon: 'safe', name: '信任边界', desc: '包裹为不可信数据防注入' }
]

/** 知识维护与元数据维护的边界 */
export const knowledgeVsMetadata = [
  { dimension: '维护对象', knowledge: 'FAQ / 指南 / 经验 / 口径解读 / 术语', metadata: '指标口径 / 字段 / 资产 / 血缘 / 分级' },
  { dimension: '形态', knowledge: '半结构化文本，面向人与 LLM', metadata: '结构化字段，面向系统' },
  { dimension: '版本与审核', knowledge: '版本化 + owner 审核 + 归档替代', metadata: '口径快照版本化' },
  { dimension: '消费方式', knowledge: '按需召回 top-N + 信任边界', metadata: 'URI 引用 + 上下文注入' },
  { dimension: '反哺来源', knowledge: 'evals 失败 / 员工追问', metadata: '调用日志 / 血缘变更' }
]
