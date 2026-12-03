/**
 * 数据任务服务 · 数据导入任务(任意分隔符文件 → Hive / Doris)的类型定义
 *
 * 需求:
 *   - 新建任务弹窗新增「数据导入任务」类型
 *   - 支持分隔符文本文件(CSV / TSV / 自定义 1-3 字符分隔串)
 *   - 目标数据源:Hive 或 Doris
 *   - 写入方式:写入已有表(文件列 → 表列字段映射)或新建表(从文件表头自动解析列结构)
 *   - 执行方式:单次,保存即执行一次(pending → running → success / failed),失败可重跑
 *   - 2026-11 增补:目标为 Doris 时写入链路改为 StreamLoad(HTTP PUT),协议模型见本文件
 *     StreamLoad 段与 mock/service/stream-load.ts;目标为 Hive 时保持原有直写链路不变
 *
 * 复用同步任务的 DataSource / 目标库表白名单,避免二次维护元数据。
 */
import type { DataSource } from './sync-tasks-types'

/** 目标表模式:写入已有表 / 新建表 */
export type ImportTableMode = 'existing' | 'new'

/** 写入方式:覆盖 / 追加 */
export type ImportWriteMode = 'overwrite' | 'append'

/** 任务级状态 */
export type ImportTaskStatus = 'enabled' | 'disabled' | 'running' | 'success' | 'failed' | 'draft'

/** 单次运行状态 */
export type ImportRunStatus = 'pending' | 'running' | 'success' | 'failed' | 'interrupted'

/** 错误明细行(执行失败或过滤行>0 时展示) */
export interface ImportErrorRow {
  lineNo: number
  raw: string
  reason: '列数不符' | '类型不符' | '其他'
}

/** 文件编码 */
export type ImportEncoding = 'utf-8' | 'gbk' | 'gb2312' | 'latin1'

/* ------------------------------------------------------------------ */
/* StreamLoad(Doris HTTP PUT)协议模型                                   */
/*  2026-11 新增:目标数据源为 Doris 时,导入改走 StreamLoad 链路;        */
/*  Hive 任务 streamLoad 恒为 undefined,沿用原有直写链路。               */
/* ------------------------------------------------------------------ */

/** StreamLoad 支持的数据格式;分隔符文本固定 csv(json 未支持) */
export type StreamLoadFormat = 'csv'

/** StreamLoad 提交结果状态(与 Doris FE 返回体 Status 字段取值一致) */
export type StreamLoadStatus = 'Success' | 'Fail' | 'Quality Failed' | 'Label Already Exists'

/** 写入链路:stream_load = Doris StreamLoad / direct = Hive 直写(现有链路) */
export type ImportLoadMode = 'stream_load' | 'direct'

/** StreamLoad 写权限门禁结论 */
export type StreamLoadGateReason = 'ok' | 'privilege_read' | 'db_not_granted' | 'no_account'

/** StreamLoad 执行账号来源 */
export type StreamLoadAccountKind = 'personal' | 'etl' | 'none'

/** StreamLoad 门禁结论(能否导入 + 用哪个账号执行) */
export interface StreamLoadGate {
  /** 能否发起 StreamLoad */
  ok: boolean
  /** 实际执行账号名 */
  account: string
  /** 账号来源:个人可写 / 平台 ETL 服务账号 / 无 */
  accountKind: StreamLoadAccountKind
  /** 结论口径 */
  reason: StreamLoadGateReason
  /** 页面提示文案 */
  note: string
}

/** StreamLoad 配置(挂在 Doris 任务上) */
export interface StreamLoadConfig {
  /** FE 主机名,由目标集群派生,如 fe-internal.doris.internal */
  feHost: string
  /** FE HTTP 端口,固定 8030 */
  feHttpPort: number
  /** Doris 写入账号名(仅展示,密码永不落字段) */
  account: string
  /** 账号来源:个人可写 / 平台 ETL 服务账号 */
  accountKind?: StreamLoadAccountKind
  /** 数据格式,固定 csv */
  format: StreamLoadFormat
  /** column_separator 头的实际字符 */
  columnSeparator: string
  /** columns 头:启用列按列序拼成的 `a`,`b` 串 */
  columnsHeader: string
  /** label 前缀(默认 imp) */
  labelPrefix: string
  /** 首批 label:`{prefix}_{taskId}_R{runSeq}-1` */
  label: string
  /** 计划导入总行数(解析得到,用于分批与每批行数展示) */
  rowsTotal: number
  /** 精确一次:命中 Label Already Exists 时视为已成功而非失败 */
  labelExactlyOnce: boolean
  /** strict_mode:true = 不合规值置默认值后写入,false = 整行过滤 */
  strictMode: boolean
  /** max_filter_ratio:错误行容忍率,0~1 */
  maxFilterRatio: number
  /** timeout(秒) */
  timeoutSec: number
  /** partitions 头,仅目标为分区表时出现 */
  partitions?: string
  /** 计划批次数 */
  batches: number
}

/** 拼好的 HTTP 请求快照(存入 run,供回放与复制 curl) */
export interface StreamLoadRequest {
  method: 'PUT'
  url: string
  /** 按展示顺序排列的请求头(value 已做脱敏与转义渲染) */
  headers: { name: string; value: string }[]
  /** 请求体说明(不存文件内容) */
  bodyHint: string
  /** 可复制的单行 curl */
  curl: string
}

/** StreamLoad 响应体(字段名保持 Doris 原生大小写) */
export interface StreamLoadResponse {
  Status: StreamLoadStatus
  TxnId: string
  Label: string
  TwoPhaseCommit: 'false'
  NumberTotalRows: number
  NumberLoadedRows: number
  NumberFilteredRows: number
  NumberUnqualifiedRows: number
  LoadBytes: number
  LoadTimeMs: number
  Message: string
  ErrorURL: string
}

/** 分批提交中的一批执行结果 */
export interface StreamLoadBatch {
  /** 批次序号(1-based) */
  index: number
  /** 本批 label */
  label: string
  /** 本批读取行数 */
  rowsRead: number
  /** FE 响应 */
  response: StreamLoadResponse
  startedAt: string
  finishedAt: string
}

/**
 * 分隔符预设:label 展示名,value 实际字符(custom 时由用户输入覆盖)
 * tab 用 '\t',在 UI 上以「Tab 制表符」展示
 */
export interface DelimiterPreset {
  label: string
  value: string
  /** 是否允许用户自定义输入 */
  custom?: boolean
}

/** 导入文件的列(解析得到;新建表即最终列结构,已有表用于映射) */
export interface ImportColumn {
  /** 文件中的列序号(0-based) */
  index: number
  /** 列名(取表头,无表头则为 col_N) */
  name: string
  /** 数据类型(新建表用于建表;推断自样例数据,可手改) */
  type: string
  /** 写入已有表时映射到的目标表列名;新建表模式下等于 name */
  targetColumn: string
  /** 是否参与导入(false = 丢弃该列) */
  enabled: boolean
  /** 样例值(取该列首个非空数据值,用于展示) */
  sample: string
}

/** 前端解析文件得到的预览结果 */
export interface ImportPreview {
  /** 列定义 */
  columns: ImportColumn[]
  /** 样例数据行(截断展示) */
  sampleRows: string[][]
  /** 数据总行数(不含表头;逻辑记录口径) */
  totalRows: number
  /** 表头是否被识别(hasHeader 时等于列名来源) */
  headerApplied: boolean
  /** 物理行数(用于展示字段内换行差异) */
  physicalRows?: number
  /** 引号未闭合的逻辑行号 */
  quoteIssues?: number[]
}

/** 导入任务的一次执行记录 */
export interface ImportRun {
  /** 运行编号 */
  id: string
  /** 所属任务编号 */
  taskId: string
  /** 运行状态 */
  status: ImportRunStatus
  /** 发起人(displayName) */
  creator: string
  /** 读取行数 */
  rowsRead: number
  /** 成功写入行数 */
  rowsWritten: number
  /** 拒绝(跳过)行数 */
  rowsRejected: number
  /** 耗时 ms */
  costMs: number
  /** 开始时间 YYYY-MM-DD HH:mm:ss */
  startedAt: string
  /** 结束时间 */
  finishedAt: string
  /** 失败原因 */
  errorMessage?: string
  /** 错误行明细(失败/过滤行>0 时可见) */
  errorRows?: ImportErrorRow[]
  /** 备注 */
  note?: string
  /** 本次运行的写入链路(缺视为 direct,兼容历史数据) */
  loadMode?: ImportLoadMode
  /** StreamLoad 请求快照(仅 loadMode = stream_load) */
  request?: StreamLoadRequest
  /** 分批结果(仅 loadMode = stream_load) */
  batches?: StreamLoadBatch[]
}

/** 数据导入任务(配置实体) */
export interface ImportTask {
  /** 任务编号 */
  id: string
  /** 任务名 */
  name: string
  /** 目标数据源:hive / doris */
  targetDatasource: DataSource
  /** 目标集群 */
  targetCluster: string
  /** 目标库 */
  targetDatabase: string
  /** 目标表模式:已有表 / 新建表 */
  tableMode: ImportTableMode
  /** 目标表名 */
  targetTable: string
  /** 源文件名 */
  fileName: string
  /** 文件大小(字节) */
  fileSize: number
  /** 分隔符实际字符 */
  delimiter: string
  /** 分隔符展示名 */
  delimiterLabel: string
  /** 文件编码 */
  encoding: ImportEncoding
  /** 是否含表头 */
  hasHeader: boolean
  /** 包围符转义方式 */
  escapeStyle?: 'double' | 'backslash'
  /** 文件指纹:文件名 + 大小 + 内容摘要 */
  fileFingerprint?: string
  /** 列定义 / 映射 */
  columns: ImportColumn[]
  /** 写入方式 */
  writeMode: ImportWriteMode
  /** 是否跳过错误行(Hive 链路语义;Doris 链路由 maxFilterRatio 表达) */
  skipErrorRows: boolean
  /** StreamLoad 配置;仅 targetDatasource = doris 时存在 */
  streamLoad?: StreamLoadConfig
  /** 任务级状态 */
  status: ImportTaskStatus
  /** 发起人 */
  creator: string
  /** 是否草稿 */
  draft: boolean
  /** 创建时间 */
  createdAt: string
  /** 最近一次运行时间 */
  lastRunAt?: string
  /** 备注 */
  note?: string
}

/**
 * 导入任务的执行视图(任务 + 最近一次 run 派生)
 * 供统一任务列表 / 实例列表 / 详情抽屉消费,字段对齐 SyncRecord 风格
 */
export interface ImportRecord extends ImportTask {
  /** 最近一次 run 状态(执行状态语义) */
  runStatus: ImportRunStatus
  /** 最近一次 run 编号 */
  latestRunId?: string
  /** 写入链路(来自最近一次 run,缺为 direct) */
  loadMode: ImportLoadMode
  /** 最近一次 run 的 StreamLoad 请求快照 */
  latestRequest?: StreamLoadRequest
  /** 最近一次 run 的分批结果 */
  latestBatches?: StreamLoadBatch[]
  rowsRead: number
  rowsWritten: number
  rowsRejected: number
  costMs: number
  startedAt: string
  finishedAt: string
  errorMessage?: string
  /** 最近一次 run 的错误明细 */
  errorRows?: ImportErrorRow[]
}

/** 创建任务表单入参 */
export interface CreateImportTaskInput {
  name: string
  targetDatasource: DataSource
  targetCluster: string
  targetDatabase: string
  tableMode: ImportTableMode
  targetTable: string
  fileName: string
  fileSize: number
  delimiter: string
  delimiterLabel: string
  encoding: ImportEncoding
  hasHeader: boolean
  escapeStyle?: 'double' | 'backslash'
  fileFingerprint?: string
  columns: ImportColumn[]
  writeMode: ImportWriteMode
  skipErrorRows: boolean
  /** StreamLoad 配置;Hive 分支传 undefined */
  streamLoad?: StreamLoadConfig
  note?: string
  draft: boolean
  creator: string
}

/** 运行编号展示前缀 */
export const IMPORT_ID_PREFIX = 'IMPOT'
