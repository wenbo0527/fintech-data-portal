/**
 * 统一查询 · 数据导入任务 - Doris StreamLoad 协议演绎(纯函数,不发任何 HTTP 请求)
 *
 * 定位:本项目是纯前端 mock,不接后端;但 StreamLoad 的输入(请求头)与输出(FE 响应体)
 * 严格对齐 Apache Doris 官方协议,让页面能如实回答"这条导入会以什么请求发出去"、
 * "响应回来是什么"。Hive 目标不使用本模块(走原有直写链路)。
 *
 * 协议要点:
 *   PUT http://{fe_host}:8030/api/{db}/{table}/_stream_load
 *   -H "Expect:100-continue" -H "column_separator:," -H "columns:`a`,`b`"
 *   -H "label:xxx" -H "strict_mode:false" -H "max_filter_ratio:0.01" -H "timeout:600"
 *   -T ./data.csv
 *   响应:Status / TxnId / Label / NumberTotalRows / NumberLoadedRows /
 *        NumberFilteredRows / NumberUnqualifiedRows / LoadBytes / LoadTimeMs / ErrorURL
 */
import type {
  ImportColumn,
  ImportRunStatus,
  StreamLoadAccountKind,
  StreamLoadConfig,
  StreamLoadGate,
  StreamLoadRequest,
  StreamLoadResponse,
  StreamLoadStatus
} from './import-tasks-types'

/* ------------------------------------------------------------------ */
/* ① 常量                                                             */
/* ------------------------------------------------------------------ */

/** Doris FE HTTP 端口(http_port),StreamLoad 走这个口 */
export const STREAM_LOAD_FE_PORT = 8030

/** 单批字节上限:超过即拆批(单次 PUT 受 timeout 约束) */
export const STREAM_LOAD_BATCH_BYTES = 64 * 1024 * 1024

/** 单批行数上限:超过即拆批 */
export const STREAM_LOAD_BATCH_ROWS = 200_000

/** timeout 头默认值(秒) */
export const STREAM_LOAD_DEFAULT_TIMEOUT_SEC = 600

/** max_filter_ratio 默认值 */
/** PRD R41:默认零容忍,用户需显式放宽才允许过滤错误行 */
export const STREAM_LOAD_DEFAULT_FILTER_RATIO = 0

/** timeout 下限(秒),低于该值直接判为配置不合理 */
export const STREAM_LOAD_MIN_TIMEOUT_SEC = 60

/** label 前缀默认值 */
export const STREAM_LOAD_LABEL_PREFIX_DEFAULT = 'imp'

/** label 前缀合法形态:小写字母开头,总长 <= 16 */
export const STREAM_LOAD_LABEL_PREFIX_RE = /^[a-z][a-z0-9_]{0,15}$/

/** 密码占位符:StreamLoad 需要 Basic 认证,但本项目永不落任何明文凭据 */
export const DORIS_PASSWORD_PLACEHOLDER = '${DORIS_PASSWORD}'

/**
 * 平台 ETL 写入服务账号。
 * 数据导入任务属平台级写入作业,统一由此账号提交 StreamLoad;
 * 用户个人自助账号固定为只读(项目既有口径),不参与写入,仅在页面展示归属。
 */
export const DORIS_ETL_SERVICE_ACCOUNT = {
  name: 'doris_etl_load',
  cluster: 'internal',
  /** 可写库白名单(大写比对),对齐 ALLOWED_DATABASES 的 Doris 库 */
  databases: ['ADM', 'RISK', 'TEMP'],
  note: '平台 ETL 写入服务账号(由 DBA 管理端维护)'
}

/** 可写权限级别:具备写入库表能力 */
export const WRITABLE_PRIVILEGES = ['write', 'admin']

/** 个人 Doris 账号摘要(由 store 从 db-account 口径传入,mock 层不 import store) */
export interface PersonalDorisGrantLite {
  accountName: string
  privilege: string
  status: string
  databases: string[]
}

export interface StreamLoadAccountInput {
  cluster: string
  database: string
  /** 当前用户的自助 Doris 账号(无则传 null) */
  personal: PersonalDorisGrantLite | null
}

function hasWritablePrivilege(p: string): boolean {
  return WRITABLE_PRIVILEGES.includes(p)
}

function coversDatabase(databases: string[], database: string): boolean {
  const target = database.toUpperCase()
  return databases.some(d => d.toUpperCase() === target)
}

/**
 * 选定 StreamLoad 执行账号并给出门禁结论:
 *   1. 个人账号 active 且 write/admin 且覆盖目标库 → 用个人账号
 *   2. 否则回落平台 ETL 服务账号,覆盖目标库则允许导入(页面明标只读个人账号不参与写入)
 *   3. 两者都不覆盖目标库 → 阻断并引导联系 DBA
 */
export function resolveStreamLoadAccount(input: StreamLoadAccountInput): StreamLoadGate {
  const { cluster, database, personal } = input
  const db = database || '(未选)'
  if (personal && personal.status === 'active' && hasWritablePrivilege(personal.privilege) && coversDatabase(personal.databases, database)) {
    return {
      ok: true,
      account: personal.accountName,
      accountKind: 'personal',
      reason: 'ok',
      note: `执行账号:${personal.accountName}(你在 ${cluster} 集群 ${db} 库已授读写权限)`
    }
  }
  if (personal && personal.status === 'active' && !hasWritablePrivilege(personal.privilege)) {
    if (DORIS_ETL_SERVICE_ACCOUNT.databases.includes(db.toUpperCase()) && DORIS_ETL_SERVICE_ACCOUNT.cluster === cluster) {
      return {
        ok: true,
        account: DORIS_ETL_SERVICE_ACCOUNT.name,
        accountKind: 'etl',
        reason: 'privilege_read',
        note: `你的个人账号 ${personal.accountName} 为只读,本次由 ${DORIS_ETL_SERVICE_ACCOUNT.note}提交写入`
      }
    }
    return {
      ok: false,
      account: '',
      accountKind: 'none',
      reason: 'db_not_granted',
      note: `${cluster} 集群 ${db} 库无可写账号(个人账号只读,平台 ETL 账号未覆盖该库),请联系 DBA 开通`
    }
  }
  if (DORIS_ETL_SERVICE_ACCOUNT.databases.includes(db.toUpperCase()) && DORIS_ETL_SERVICE_ACCOUNT.cluster === cluster) {
    return {
      ok: true,
      account: DORIS_ETL_SERVICE_ACCOUNT.name,
      accountKind: 'etl',
      reason: 'no_account',
      note: `未查到你的 Doris 账号,本次由 ${DORIS_ETL_SERVICE_ACCOUNT.note}提交写入`
    }
  }
  return {
    ok: false,
    account: '',
    accountKind: 'none',
    reason: 'no_account',
    note: '你还没有可用的 Doris 写入账号,请先到「数据库账号管理」申请开通或联系 DBA'
  }
}

/** 未支持的协议选项(页面标注用,不进配置项) */
export const STREAM_LOAD_UNSUPPORTED_OPTIONS = [
  { name: 'format: json', reason: '导入源为分隔符文本,固定走 format: csv' },
  { name: 'two_phase_commit', reason: '单次同步提交,不需要两阶段预提交' },
  { name: 'group_commit', reason: '演示场景无高频小批量写入' },
  { name: 'partial_update', reason: '主键表局部列更新暂不覆盖' }
]

/** StreamLoad Status → 中文文案 + tag 色 */
export const STREAM_LOAD_STATUS_META: Record<
  StreamLoadStatus,
  { text: string; color: string; hint: string }
> = {
  Success: { text: '成功', color: 'green', hint: '事务已提交,数据可见' },
  Fail: { text: '失败', color: 'red', hint: '事务回滚,本批数据未写入' },
  'Quality Failed': {
    text: '质量失败',
    color: 'orangered',
    hint: '过滤行数超过 max_filter_ratio,事务回滚'
  },
  'Label Already Exists': {
    text: '标签已存在(幂等拦截)',
    color: 'orange',
    hint: '同名 label 已提交过,Doris 侧不会重复写入'
  }
}

/* ------------------------------------------------------------------ */
/* ② 请求侧拼装                                                       */
/* ------------------------------------------------------------------ */

/** 集群 → FE 主机名(demo 口径,一个集群一个 FE 域名) */
export function feHostOf(cluster: string): string {
  return `fe-${cluster || 'internal'}.doris.internal`
}

/** 写入链路判定:有 StreamLoad 配置(Doris)还是直写(Hive) */
export function resolveLoadMode(datasource: string): 'stream_load' | 'direct' {
  return datasource === 'doris' ? 'stream_load' : 'direct'
}

/** 分隔符在 HTTP 头里的字面量渲染(Tab 必须写成 \t,否则头不合法) */
export function renderSeparatorForHeader(sep: string): string {
  if (sep === '\t') return '\\t'
  return sep || ','
}

/**
 * 由字段映射拼 columns 头:按文件列序升序取启用列的目标列名。
 * 被关闭的列不进 header —— Doris 侧天然不写这些列,与「丢弃该列」语义一致。
 */
export function buildColumnsHeader(columns: ImportColumn[]): string {
  return columns
    .filter(c => c.enabled)
    .slice()
    .sort((a, b) => a.index - b.index)
    .map(c => `\`${c.targetColumn || c.name}\``)
    .join(',')
}

/** 计划批次数:按字节与按行数取大,至少 1 批 */
export function planBatchCount(opts: { fileSize: number; totalRows: number }): number {
  const byBytes = Math.ceil((opts.fileSize || 0) / STREAM_LOAD_BATCH_BYTES)
  const byRows = Math.ceil((opts.totalRows || 0) / STREAM_LOAD_BATCH_ROWS)
  return Math.max(byBytes, byRows, 1)
}

/** 把总行数尽量均分到各批次(末批兜余数) */
export function splitRowsIntoBatches(totalRows: number, batches: number): number[] {
  const n = Math.max(batches || 1, 1)
  if (totalRows <= 0) return Array.from({ length: n }, () => 0)
  const base = Math.floor(totalRows / n)
  return Array.from({ length: n }, (_, i) => (i === n - 1 ? totalRows - base * (n - 1) : base))
}

/** 批次 label:`{prefix}_{taskId}_{runSeq}-{batchIdx}`;重跑追加 `-r{n}` */
export function buildBatchLabel(opts: {
  prefix: string
  taskId: string
  runSeq: number
  /** 批次序号;不传时返回本轮的 label 基串 */
  batchIndex?: number
  retrySeq?: number
}): string {
  const head = `${opts.prefix || STREAM_LOAD_LABEL_PREFIX_DEFAULT}_${opts.taskId}_R${opts.runSeq}`
  const retry = opts.retrySeq ? `-r${opts.retrySeq}` : ''
  const batch = opts.batchIndex ? `-${opts.batchIndex}` : ''
  return `${head}${retry}${batch}`
}

export interface StreamLoadRequestInput {
  config: StreamLoadConfig
  database: string
  table: string
  fileName: string
  /** 本批实际 label */
  label: string
}

/** 拼一条完整的 PUT 请求描述(用于配置页实时预览与 run 快照) */
export function buildStreamLoadRequest(input: StreamLoadRequestInput): StreamLoadRequest {
  const { config, database, table, label } = input
  const url = `http://${config.feHost}:${config.feHttpPort}/api/${database}/${table}/_stream_load`
  const headers: { name: string; value: string }[] = [
    { name: 'Expect', value: '100-continue' },
    { name: 'format', value: config.format },
    { name: 'column_separator', value: renderSeparatorForHeader(config.columnSeparator) },
    { name: 'row_delimiter', value: '\\n' },
    { name: 'columns', value: config.columnsHeader || '(未配置)' },
    { name: 'label', value: label },
    { name: 'strict_mode', value: String(config.strictMode) },
    { name: 'max_filter_ratio', value: String(config.maxFilterRatio) },
    { name: 'timeout', value: String(config.timeoutSec) }
  ]
  if (config.partitions) headers.push({ name: 'partitions', value: config.partitions })
  headers.push({
    name: 'Authorization',
    value: `Basic base64(${config.account}:${DORIS_PASSWORD_PLACEHOLDER})`
  })

  const headerArgs = headers
    .filter(h => h.name !== 'Authorization')
    .map(h => `-H "${h.name}:${h.value}"`)
    .join(' ')
  const curl =
    `curl --location-trusted -u ${config.account}:${DORIS_PASSWORD_PLACEHOLDER} ` +
    `-XPUT ${headerArgs} -T ./${input.fileName} "${url}"`

  return {
    method: 'PUT',
    url,
    headers,
    bodyHint: `请求体为文件原文(${input.fileName}),不重组、不落临时文件,由 FE 直接流式读取`,
    curl
  }
}

/* ------------------------------------------------------------------ */
/* ③ 响应侧合成                                                       */
/* ------------------------------------------------------------------ */

/** StreamLoad 单批结局 */
export type StreamLoadOutcome = 'success' | 'quality_failed' | 'fail' | 'label_exists'

export interface BatchSynthInput {
  config: StreamLoadConfig
  database: string
  label: string
  /** 本批读取行数 */
  rowsRead: number
  /** 本批传输字节 */
  loadBytes: number
  outcome: StreamLoadOutcome
  /** 本批耗时 ms */
  costMs: number
}

/** 由 label 派生一个稳定的伪 TxnId(同 label 同事务号,便于回放) */
function txnIdOf(label: string): string {
  let h = 2166136261
  for (let i = 0; i < label.length; i++) h = ((h ^ label.charCodeAt(i)) * 16777619) >>> 0
  return String(4000000000 + (h % 900000000))
}

function errorUrlOf(config: StreamLoadConfig, database: string, label: string): string {
  return `http://${config.feHost}:${config.feHttpPort}/api/${database}/_load_error_log/${label}`
}

/**
 * 合成一批的 FE 响应。
 * 结局由调用方(store)决定,本函数只负责把协议字段填得自洽:
 *   success        → total = read,loaded = read - filtered,filtered 由 ratio 少量给出
 *   quality_failed → total = read,loaded = 0,filtered = read(超过 ratio)
 *   fail           → 全 0(事务回滚,FE 未统计到行)
 *   label_exists   → 全 0,Message 固定为标签已存在
 */
export function synthesizeBatchResponse(input: BatchSynthInput): StreamLoadResponse {
  const { config, database, label, rowsRead, loadBytes, outcome, costMs } = input
  const base = {
    TxnId: txnIdOf(label),
    Label: label,
    TwoPhaseCommit: 'false' as const,
    LoadBytes: loadBytes,
    LoadTimeMs: costMs
  }
  if (outcome === 'label_exists') {
    return {
      Status: 'Label Already Exists',
      ...base,
      NumberTotalRows: 0,
      NumberLoadedRows: 0,
      NumberFilteredRows: 0,
      NumberUnqualifiedRows: 0,
      Message: `Label [${label}] already exists`,
      ErrorURL: ''
    }
  }
  if (outcome === 'fail') {
    return {
      Status: 'Fail',
      ...base,
      LoadBytes: 0,
      NumberTotalRows: 0,
      NumberLoadedRows: 0,
      NumberFilteredRows: 0,
      NumberUnqualifiedRows: 0,
      Message: 'ETL_QUALITY_UNSATISFIED: table not found or no write privilege',
      ErrorURL: errorUrlOf(config, database, label)
    }
  }
  if (outcome === 'quality_failed') {
    return {
      Status: 'Quality Failed',
      ...base,
      NumberTotalRows: rowsRead,
      NumberLoadedRows: 0,
      NumberFilteredRows: rowsRead,
      NumberUnqualifiedRows: rowsRead,
      Message: `Filtered loading rows count [${rowsRead}] exceeds max_filter_ratio [${config.maxFilterRatio}]`,
      ErrorURL: errorUrlOf(config, database, label)
    }
  }
  // success:容忍率内的少量脏行计入 filtered;ratio = 0 时不产生 filtered
  const filtered =
    config.maxFilterRatio > 0 ? Math.min(Math.floor(rowsRead * config.maxFilterRatio), rowsRead) : 0
  return {
    Status: 'Success',
    ...base,
    NumberTotalRows: rowsRead,
    NumberLoadedRows: rowsRead - filtered,
    NumberFilteredRows: filtered,
    NumberUnqualifiedRows: filtered,
    Message: '',
    ErrorURL: filtered > 0 ? errorUrlOf(config, database, label) : ''
  }
}

/**
 * FE Status → 运行状态 + 可执行的中文错误文案。
 * 勾选「精确一次」时 Label Already Exists 视为幂等成功,不重复写入。
 */
export function mapResponseStatusToRun(
  resp: StreamLoadResponse,
  config: StreamLoadConfig
): { status: ImportRunStatus; errorMessage?: string } {
  if (resp.Status === 'Success') return { status: 'success' }
  if (resp.Status === 'Label Already Exists') {
    return config.labelExactlyOnce
      ? { status: 'success' }
      : {
          status: 'failed',
          errorMessage: `幂等拦截:标签「${resp.Label}」已提交过,Doris 未重复写入。重跑会自动换新 label。`
        }
  }
  if (resp.Status === 'Quality Failed') {
    return {
      status: 'failed',
      errorMessage: `质量失败:被过滤行数 ${resp.NumberFilteredRows.toLocaleString()} 超过容忍率 ${config.maxFilterRatio}。请核对分隔符 / 编码 / 字段类型,或调大 max_filter_ratio 后重跑。`
    }
  }
  return {
    status: 'failed',
    errorMessage: `导入失败:${resp.Message || 'FE 返回 Fail'}。请确认目标表已存在且当前账号具备写权限后重跑。`
  }
}
