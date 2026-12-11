/**
 * 自动生成：请勿手动修改。
 * 来源：@app/capability-registry capabilities/*.yaml
 */

export interface ToolCallResult {
  ok: boolean
  data?: unknown
  code?: string
  message?: string
  effectiveDryRun?: boolean
}

export interface McpClient {
  call(toolName: string, args: Record<string, unknown>): Promise<ToolCallResult>
}

let client: McpClient
export function setClient(c: McpClient): void { client = c }
/** 确认告警 — 确认监控告警，需二次确认并写入操作审计。 */
/** 何时使用：值班人员明确要求确认某条告警时使用，需 confirmed=true。 */
export interface AcknowledgeAlertArgs {
  id: unknown
}

export async function acknowledge_alert(args: AcknowledgeAlertArgs): Promise<ToolCallResult> {
  return client.call("acknowledge_alert", args)
}

/** 申请数据权限 — 发起表级数据权限申请，默认 dry_run，需审批后生效。 */
/** 何时使用：员工明确要求申请某张表或字段的访问权限时使用；只生成申请单，不直接授权。 */
export interface ApplyDataPermissionArgs {
  assetId: unknown
  reason: unknown
}

export async function apply_data_permission(args: ApplyDataPermissionArgs): Promise<ToolCallResult> {
  return client.call("apply_data_permission", args)
}

/** 审核资产上线 — 数据管理员审核「审核中」的资产：通过则上线，驳回需填写至少 5 字原因。默认 dryRun 仅预览，关闭 dryRun 必须 confirmed=true。 */
/** 何时使用：数据管理员明确要求通过或驳回某上线申请时使用；AI 不得自行决定审核结果，必须 human-in-the-loop。 */
export interface ApproveAssetOnlineArgs {
  assetId: unknown
  decision: unknown
}

export async function approve_asset_online(args: ApproveAssetOnlineArgs): Promise<ToolCallResult> {
  return client.call("approve_asset_online", args)
}

/** 上线前预检资产 — 按资产 ID 执行上线前五项检查（元数据完整性/血缘可追溯/质量基线≥60/权限策略/字段分级），返回硬性与软性结果。只检查不变更状态。 */
/** 何时使用：员工问某资产是否可上线、上线前要补什么、质量是否达标时使用；不会改变资产状态。 */
export interface CheckAssetReadinessArgs {
  assetId: unknown
}

export async function check_asset_readiness(args: CheckAssetReadinessArgs): Promise<ToolCallResult> {
  return client.call("check_asset_readiness", args)
}

/** 查询数据血缘 — 按表或字段查询上下游血缘链路，支持多度展开与递归影响分析；数据来自 lineage-server 的表级/字段级血缘仓库。 */
/** 何时使用：员工询问某张表/某个字段的上游来源、下游去向、影响范围、加工逻辑时使用；需要看表结构/口径时用 get_table_metadata。 */
export interface GetLineageArgs {
  asset: unknown
  direction: unknown
  depth: unknown
}

export async function get_lineage(args: GetLineageArgs): Promise<ToolCallResult> {
  return client.call("get_lineage", args)
}

/** 查询指标口径 — 按指标 code 返回指标定义、口径与别名，数据来自 semantic-contract。 */
/** 何时使用：员工询问指标口径、定义、别名或计算规则时使用；需要指标数值时改用 query_metrics。 */
export interface GetMetricDefinitionArgs {
  code: unknown
}

export async function get_metric_definition(args: GetMetricDefinitionArgs): Promise<ToolCallResult> {
  return client.call("get_metric_definition", args)
}

/** 查询表元数据 — 按表名返回字段清单、业务/开发口径、负责人、分级、质量分、上下架状态与血缘上下游摘要，数据来自 table-catalog-store。 */
/** 何时使用：员工询问某张表的字段、口径、负责人、敏感级别、质量分、是否上线时使用；需要字段级血缘时用 get_lineage。 */
export interface GetTableMetadataArgs {
  table: unknown
}

export async function get_table_metadata(args: GetTableMetadataArgs): Promise<ToolCallResult> {
  return client.call("get_table_metadata", args)
}

/** 下线资产 — 将已上线资产下线到「已下线」状态。自动检查下游在线资产与在线服务，有引用必须 force=true 二次确认。默认 dryRun 仅预览，关闭 dryRun 必须 confirmed=true。 */
/** 何时使用：员工明确要求下架/停用某资产时使用；下线前应先看影响面，确认无下游引用或已获授权。 */
export interface OfflineAssetArgs {
  assetId: unknown
  force: unknown
}

export async function offline_asset(args: OfflineAssetArgs): Promise<ToolCallResult> {
  return client.call("offline_asset", args)
}

/** 指标查询 — 按维度与时间范围查询指标值，执行前需确认查询范围。 */
/** 何时使用：员工要查看指标数值、趋势、按维度拆解时使用；默认 dry_run 仅预览查询范围。 */
export interface QueryMetricsArgs {
  codes: unknown
  timeRange: unknown
}

export async function query_metrics(args: QueryMetricsArgs): Promise<ToolCallResult> {
  return client.call("query_metrics", args)
}

/** 提交资产上线申请 — 在上线预检通过后把资产从「未上线」提交到「审核中」，生成预检快照。默认 dryRun 仅预览，关闭 dryRun 必须 confirmed=true。 */
/** 何时使用：员工明确要求提交某资产上线审核时使用；提交前应先调用 check_asset_readiness 确认可上线。 */
export interface RequestAssetOnlineArgs {
  assetId: unknown
}

export async function request_asset_online(args: RequestAssetOnlineArgs): Promise<ToolCallResult> {
  return client.call("request_asset_online", args)
}

/** 检索数据资产 — 按关键词与类型检索资产目录中的表、指标、外数与 API。 */
/** 何时使用：员工想找某类数据资产、只记得关键词、需要定位表或指标时使用。 */
export interface SearchAssetsArgs {
  query: unknown
  type: unknown
}

export async function search_assets(args: SearchAssetsArgs): Promise<ToolCallResult> {
  return client.call("search_assets", args)
}
