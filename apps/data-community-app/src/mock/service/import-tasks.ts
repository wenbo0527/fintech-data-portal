/**
 * 数据任务服务 · 数据导入任务(任意分隔符文件 → Hive / Doris) - Mock 数据 + 前端解析工具
 *
 * - 目标库表白名单复用同步任务(ALLOWED_DATABASES / SYNC_TABLES),避免二次维护元数据
 * - 提供纯函数解析器:按分隔符切分文本、推断列类型、生成预览
 * - 种子任务演示:写入已有表 / 新建表 两种模式,成功 / 失败 两种状态
 */
import { ALLOWED_DATABASES, SYNC_TABLES } from './sync-tasks'
import {
  DORIS_ETL_SERVICE_ACCOUNT,
  STREAM_LOAD_FE_PORT,
  buildBatchLabel,
  buildStreamLoadRequest,
  feHostOf,
  mapResponseStatusToRun,
  splitRowsIntoBatches,
  synthesizeBatchResponse,
  type StreamLoadOutcome
} from './stream-load'
import type { DataSource } from './sync-tasks-types'
import type {
  DelimiterPreset,
  ImportColumn,
  ImportErrorRow,
  ImportLoadMode,
  ImportPreview,
  ImportRecord,
  ImportRun,
  ImportRunStatus,
  ImportTask,
  ImportTaskStatus,
  StreamLoadBatch,
  StreamLoadConfig
} from './import-tasks-types'

/* ------------------------------------------------------------------ */
/* ① 分隔符预设 / 编码                                                  */
/* ------------------------------------------------------------------ */

/** 分隔符预设与导出保持一致：CSV / TSV / 自定义（1-3 字符分隔串） */
export const DELIMITER_PRESETS: DelimiterPreset[] = [
  { label: 'CSV（逗号 ,）', value: ',' },
  { label: 'TSV（制表符 Tab）', value: '\t' },
  { label: '自定义', value: '__custom__', custom: true }
]

/** 自定义分隔符哨兵值 */
export const CUSTOM_DELIMITER = '__custom__'

/** 编码下拉 */
export const ENCODING_OPTIONS: { label: string; value: ImportTask['encoding'] }[] = [
  { label: 'UTF-8', value: 'utf-8' },
  { label: 'GBK', value: 'gbk' },
  { label: 'GB2312', value: 'gb2312' },
  { label: 'Latin-1', value: 'latin1' }
]

/** 分隔符字符 → 展示名（保留历史任务的 ; / | 展示口径） */
export function delimiterLabelOf(value: string): string {
  if (value === ',') return 'CSV（逗号 ,）'
  if (value === '\t') return 'TSV（制表符 Tab）'
  if (value === ';') return '分号 ;'
  if (value === '|') return '竖线 |'
  if (!value) return 'CSV（逗号 ,）'
  return `自定义 ${value}`
}

/* ------------------------------------------------------------------ */
/* ② 前端解析器(纯函数)                                               */
/* ------------------------------------------------------------------ */

/** 包围符转义方式:双写(RFC 4180)/反斜杠 */
export type ImportEscapeStyle = 'double' | 'backslash'

/**
 * 按分隔符切分一行,支持 1-3 字符分隔串与双引号包围字段。
 * - 引号内分隔符不切分
 * - double: `""` 表示一个引号
 * - backslash: `\"` 表示一个引号
 */
export function splitLine(line: string, delimiter: string, escapeStyle: ImportEscapeStyle = 'double'): string[] {
  const delim = delimiter || ','
  const out: string[] = []
  let cur = ''
  let inQuotes = false
  let i = 0
  while (i < line.length) {
    const ch = line[i]
    if (inQuotes) {
      if (escapeStyle === 'backslash' && ch === '\\' && line[i + 1] === '"') {
        cur += '"'
        i += 2
        continue
      }
      if (ch === '"') {
        if (escapeStyle === 'double' && line[i + 1] === '"') {
          cur += '"'
          i += 2
        } else {
          inQuotes = false
          i++
        }
      } else {
        cur += ch
        i++
      }
      continue
    }
    if (ch === '"') {
      inQuotes = true
      i++
      continue
    }
    if (line.startsWith(delim, i)) {
      out.push(cur)
      cur = ''
      i += delim.length
      continue
    }
    cur += ch
    i++
  }
  out.push(cur)
  return out.map(s => s.trim())
}

/** 按逻辑记录切分文本:包围符内的换行不拆行,并记录未闭合引号的逻辑行号 */
export function splitLogicalRows(
  text: string,
  escapeStyle: ImportEscapeStyle = 'double'
): { rows: string[]; physicalRows: number; quoteIssues: number[] } {
  const normalized = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n')
  const physicalRows = normalized.split('\n').filter(l => l.trim().length > 0).length
  const rows: string[] = []
  const quoteIssues: number[] = []
  let cur = ''
  let inQuotes = false
  let startPhysical = 1
  let physical = 1

  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized[i]
    if (ch === '\n') {
      if (inQuotes) {
        cur += '\n'
      } else {
        if (cur.trim().length > 0) rows.push(cur)
        cur = ''
        startPhysical = physical + 1
      }
      physical++
      continue
    }
    if (!cur) startPhysical = physical
    if (inQuotes) {
      if (escapeStyle === 'backslash' && ch === '\\' && normalized[i + 1] === '"') {
        cur += '"'
        i++
        continue
      }
      if (ch === '"') {
        if (escapeStyle === 'double' && normalized[i + 1] === '"') {
          cur += '"'
          i++
        } else {
          inQuotes = false
        }
      } else {
        cur += ch
      }
      continue
    }
    if (ch === '"') {
      inQuotes = true
      continue
    }
    cur += ch
  }
  if (cur.trim().length > 0) rows.push(cur)
  if (inQuotes) quoteIssues.push(startPhysical)
  return { rows, physicalRows, quoteIssues }
}

/** 文件指纹:文件名 + 大小 + 内容摘要(FNV-1a 32,前端防重提示用) */
export function fileFingerprintOf(fileName: string, fileSize: number, text: string): string {
  const source = `${fileName}|${fileSize}|${text.slice(0, 200000)}`
  let hash = 0x811c9dc5
  for (let i = 0; i < source.length; i++) {
    hash ^= source.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return `fp_${(hash >>> 0).toString(16).padStart(8, '0')}_${source.length.toString(16)}`
}

const RE_INT = /^-?\d+$/
const RE_FLOAT = /^-?\d+\.\d+([eE][+-]?\d+)?$/
const RE_DATE = /^\d{4}[-/]\d{1,2}[-/]\d{1,2}$/

/** 由一列的样例值推断类型 */
export function inferColumnType(values: string[]): string {
  const nonEmpty = values.filter(v => v !== '' && v != null)
  if (!nonEmpty.length) return 'string'
  if (nonEmpty.every(v => RE_INT.test(v))) {
    return nonEmpty.some(v => v.replace('-', '').length > 9) ? 'bigint' : 'int'
  }
  if (nonEmpty.every(v => RE_INT.test(v) || RE_FLOAT.test(v))) return 'double'
  if (nonEmpty.every(v => RE_DATE.test(v))) return 'date'
  const asUpper = nonEmpty.map(v => v.toUpperCase())
  if (asUpper.every(v => ['TRUE', 'FALSE', '0', '1'].includes(v))) return 'boolean'
  return 'string'
}

/**
 * 解析分隔符文本 → 预览(列定义 + 样例行 + 总行数)
 * @param text 文件文本内容
 * @param delimiter 分隔符（支持 1-3 字符分隔串）
 * @param hasHeader 首行是否为表头
 * @param maxPreview 预览行数上限
 */
export function parseDelimitedText(
  text: string,
  delimiter: string,
  hasHeader: boolean,
  maxPreview = 20,
  escapeStyle: ImportEscapeStyle = 'double'
): ImportPreview {
  const delim = delimiter || ','
  const split = splitLogicalRows(text, escapeStyle)
  const lines = split.rows

  if (!lines.length) {
    return {
      columns: [],
      sampleRows: [],
      totalRows: 0,
      headerApplied: false,
      physicalRows: split.physicalRows,
      quoteIssues: split.quoteIssues
    }
  }

  const grid = lines.map(l => splitLine(l, delim, escapeStyle))
  const colCount = grid.reduce((m, r) => Math.max(m, r.length), 0)

  let columns: ImportColumn[]
  let dataRows: string[][]
  if (hasHeader) {
    const header = grid[0]
    dataRows = grid.slice(1)
    columns = Array.from({ length: colCount }, (_, i) => ({
      index: i,
      name: (header[i] ?? '').trim() || `col_${i + 1}`,
      type: 'string',
      targetColumn: (header[i] ?? '').trim() || `col_${i + 1}`,
      enabled: true,
      sample: ''
    }))
  } else {
    dataRows = grid
    columns = Array.from({ length: colCount }, (_, i) => ({
      index: i,
      name: `col_${i + 1}`,
      type: 'string',
      targetColumn: `col_${i + 1}`,
      enabled: true,
      sample: ''
    }))
  }

  // 推断类型 + 取样例值(用前 50 数据行样本)
  const sampleSource = dataRows.slice(0, 50)
  for (const col of columns) {
    const values = sampleSource.map(r => r[col.index] ?? '')
    col.type = inferColumnType(values)
    col.sample = values.find(v => v !== '') ?? ''
  }

  return {
    columns,
    sampleRows: dataRows.slice(0, maxPreview),
    totalRows: dataRows.length,
    headerApplied: hasHeader,
    physicalRows: split.physicalRows,
    quoteIssues: split.quoteIssues
  }
}

/** 文件字节数 → 可读串 */
export function formatFileSize(bytes: number): string {
  if (!bytes) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  let v = bytes
  let u = 0
  while (v >= 1024 && u < units.length - 1) {
    v /= 1024
    u++
  }
  return `${u === 0 ? v : v.toFixed(1)} ${units[u]}`
}

/* ------------------------------------------------------------------ */
/* ③ 目标库表元数据(复用同步任务白名单)                                */
/* ------------------------------------------------------------------ */

/** 某数据源下可选的目标库 */
export function targetDatabasesOf(datasource: DataSource) {
  return ALLOWED_DATABASES.filter(d => d.datasource === datasource)
}

/** 某 数据源/集群/库 下已存在的目标表(供「写入已有表」选择) */
export function targetTablesOf(datasource: DataSource, cluster: string, database: string) {
  return SYNC_TABLES.filter(
    t => t.datasource === datasource && t.cluster === cluster && t.database === database
  )
}

/** 取某张已有表的列(名 + 类型),供字段映射下拉 */
export function tableColumnsOf(tableId: string): { name: string; type: string }[] {
  return SYNC_TABLES.find(t => t.id === tableId)?.fields ?? []
}

/* ------------------------------------------------------------------ */
/* ④ 时间/编号辅助                                                      */
/* ------------------------------------------------------------------ */

function nowOffsetDays(daysAgo: number, hour = 10, min = 5): string {
  const d = new Date()
  d.setDate(d.getDate() - daysAgo)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(hour)}:${p(min)}:00`
}

/** 构造一组演示列(新建表模式:列名/类型来自文件) */
function cols(spec: [name: string, type: string, sample: string][]): ImportColumn[] {
  return spec.map(([name, type, sample], i) => ({
    index: i,
    name,
    type,
    targetColumn: name,
    enabled: true,
    sample
  }))
}

/* ------------------------------------------------------------------ */
/* ⑤ 种子任务 + 运行记录                                                */
/* ------------------------------------------------------------------ */

/** 种子用:构造一份 StreamLoad 配置(执行账号固定为平台 ETL 服务账号) */
function streamLoadCfg(opts: {
  taskId: string
  columnSeparator: string
  columnsHeader: string
  rowsTotal: number
  batches: number
  maxFilterRatio?: number
  strictMode?: boolean
  labelExactlyOnce?: boolean
  partitions?: string
}): StreamLoadConfig {
  return {
    feHost: feHostOf('internal'),
    feHttpPort: STREAM_LOAD_FE_PORT,
    account: DORIS_ETL_SERVICE_ACCOUNT.name,
    accountKind: 'etl',
    format: 'csv',
    columnSeparator: opts.columnSeparator,
    columnsHeader: opts.columnsHeader,
    labelPrefix: 'imp',
    label: buildBatchLabel({ prefix: 'imp', taskId: opts.taskId, runSeq: 1, batchIndex: 1 }),
    rowsTotal: opts.rowsTotal,
    labelExactlyOnce: opts.labelExactlyOnce ?? true,
    strictMode: opts.strictMode ?? false,
    maxFilterRatio: opts.maxFilterRatio ?? 0.01,
    timeoutSec: 600,
    partitions: opts.partitions,
    batches: opts.batches
  }
}

/** 种子用:生成一批 StreamLoad 批次结果(确定性,与运行摘要同源) */
function seedBatches(opts: {
  cfg: StreamLoadConfig
  database: string
  taskId: string
  runSeq: number
  startedAt: string
  finishedAt: string
  /** 末批结局;缺省全部成功 */
  lastOutcome?: StreamLoadOutcome
  /** 全部批次统一结局(用于幂等拦截演示) */
  allOutcome?: StreamLoadOutcome
}): StreamLoadBatch[] {
  const { cfg } = opts
  const rows = splitRowsIntoBatches(cfg.rowsTotal, cfg.batches)
  const base = buildBatchLabel({
    prefix: cfg.labelPrefix,
    taskId: opts.taskId,
    runSeq: opts.runSeq,
    retrySeq: opts.runSeq > 1 ? opts.runSeq - 1 : undefined
  })
  return rows.map((r, i) => {
    const label = `${base}-${i + 1}`
    const outcome: StreamLoadOutcome =
      opts.allOutcome ?? (opts.lastOutcome && i === rows.length - 1 ? opts.lastOutcome : 'success')
    return {
      index: i + 1,
      label,
      rowsRead: r,
      response: synthesizeBatchResponse({
        config: cfg,
        database: opts.database,
        label,
        rowsRead: r,
        loadBytes: Math.round(r * 64),
        outcome,
        costMs: 2_400
      }),
      startedAt: opts.startedAt,
      finishedAt: opts.finishedAt
    }
  })
}

type SeedSpec = {
  id: string
  name: string
  task: Omit<
    ImportTask,
    'id' | 'name' | 'status' | 'createdAt' | 'lastRunAt' | 'creator' | 'draft'
  > & { creator: string; taskStatus?: ImportTaskStatus; draft?: boolean; createdAt: string }
  runs: {
    status: ImportRunStatus
    /** 有 batches 时由批次响应汇总派生,无需手写 */
    rowsRead?: number
    rowsWritten?: number
    rowsRejected?: number
    costMs?: number
    startedAt: string
    finishedAt: string
    errorMessage?: string
    note?: string
    /** StreamLoad 分批结果 */
    batches?: StreamLoadBatch[]
  }[]
}

const SL_CFG_001 = streamLoadCfg({
  taskId: 'IMPOT20261102-001',
  columnSeparator: ',',
  columnsHeader: '`col_01`,`col_02`,`col_03`,`col_04`,`col_05`,`col_06`',
  rowsTotal: 128_540,
  batches: 1
})

const SL_CFG_003 = streamLoadCfg({
  taskId: 'IMPOT20261104-003',
  columnSeparator: '|',
  columnsHeader: '`col_1`,`col_2`,`col_3`,`col_4`,`col_5`,`col_6`',
  rowsTotal: 512_880,
  batches: 3,
  maxFilterRatio: 0.005,
  strictMode: false
})

const SL_CFG_004 = streamLoadCfg({
  taskId: 'IMPOT20261105-004',
  columnSeparator: ',',
  columnsHeader: '`col_01`,`col_02`,`col_03`,`col_04`',
  rowsTotal: 86_400,
  batches: 1,
  maxFilterRatio: 0.02,
  labelExactlyOnce: false
})

const SEED_SPECS: SeedSpec[] = [
  {
    id: 'IMPOT20261102-001',
    name: '导入·customer_loan_2026Q3.csv',
    task: {
      targetDatasource: 'doris',
      targetCluster: 'internal',
      targetDatabase: 'ADM',
      tableMode: 'existing',
      targetTable: 'dwd_loan_daily',
      fileName: 'customer_loan_2026Q3.csv',
      fileSize: 8_342_771,
      delimiter: ',',
      delimiterLabel: '逗号 ,',
      encoding: 'utf-8',
      hasHeader: true,
      columns: cols([
        ['col_01', 'string', 'C100238'],
        ['col_02', 'double', '158000.00'],
        ['col_03', 'date', '2026-07-01'],
        ['col_04', 'int', '12'],
        ['col_05', 'string', 'RISK-A'],
        ['col_06', 'double', '0.0835']
      ]),
      writeMode: 'append',
      skipErrorRows: true,
      streamLoad: SL_CFG_001,
      creator: '王运营',
      createdAt: nowOffsetDays(6, 9, 12)
    },
    runs: [
      {
        status: 'success',
        startedAt: nowOffsetDays(6, 9, 15),
        finishedAt: nowOffsetDays(6, 9, 16),
        batches: seedBatches({
          cfg: SL_CFG_001,
          database: 'ADM',
          taskId: 'IMPOT20261102-001',
          runSeq: 1,
          startedAt: nowOffsetDays(6, 9, 15),
          finishedAt: nowOffsetDays(6, 9, 16)
        })
      }
    ]
  },
  {
    id: 'IMPOT20261103-002',
    name: '导入·risk_blacklist.tsv',
    task: {
      targetDatasource: 'hive',
      targetCluster: 'inceptor',
      targetDatabase: 'risk',
      tableMode: 'new',
      targetTable: 'risk_blacklist_import',
      fileName: 'risk_blacklist.tsv',
      fileSize: 1_204_992,
      delimiter: '\t',
      delimiterLabel: 'Tab 制表符',
      encoding: 'utf-8',
      hasHeader: true,
      columns: cols([
        ['cert_no', 'string', '3301**********1234'],
        ['reason', 'string', '欺诈'],
        ['level', 'int', '3'],
        ['effective_date', 'date', '2026-06-30'],
        ['source', 'string', '外部采购']
      ]),
      writeMode: 'overwrite',
      skipErrorRows: false,
      creator: '陈策略',
      createdAt: nowOffsetDays(3, 14, 20)
    },
    runs: [
      {
        status: 'success',
        rowsRead: 24_180,
        rowsWritten: 24_180,
        costMs: 18_900,
        startedAt: nowOffsetDays(3, 14, 22),
        finishedAt: nowOffsetDays(3, 14, 23)
      }
    ]
  },
  {
    id: 'IMPOT20261104-003',
    name: '导入·vendor_txn_pipe.txt',
    task: {
      targetDatasource: 'doris',
      targetCluster: 'internal',
      targetDatabase: 'risk',
      tableMode: 'existing',
      targetTable: 'risk_score_d',
      fileName: 'vendor_txn_pipe.txt',
      fileSize: 45_120_660,
      delimiter: '|',
      delimiterLabel: '竖线 |',
      encoding: 'gbk',
      hasHeader: false,
      columns: cols([
        ['col_1', 'bigint', '90001'],
        ['col_2', 'double', '2300.50'],
        ['col_3', 'string', '杭州'],
        ['col_4', 'date', '2026-09-15'],
        ['col_5', 'string', '成功'],
        ['col_6', 'double', '0.912']
      ]),
      writeMode: 'append',
      skipErrorRows: true,
      streamLoad: SL_CFG_003,
      creator: '张分析',
      createdAt: nowOffsetDays(1, 8, 30)
    },
    runs: [
      {
        status: 'failed',
        startedAt: nowOffsetDays(1, 8, 32),
        finishedAt: nowOffsetDays(1, 8, 33),
        note: '供应商交易流水导入',
        batches: seedBatches({
          cfg: SL_CFG_003,
          database: 'risk',
          taskId: 'IMPOT20261104-003',
          runSeq: 1,
          startedAt: nowOffsetDays(1, 8, 32),
          finishedAt: nowOffsetDays(1, 8, 33),
          lastOutcome: 'quality_failed'
        })
      }
    ]
  },
  {
    id: 'IMPOT20261105-004',
    name: '导入·score_replay_20261105.csv',
    task: {
      targetDatasource: 'doris',
      targetCluster: 'internal',
      targetDatabase: 'ADM',
      tableMode: 'existing',
      targetTable: 'ads_user_summary',
      fileName: 'score_replay_20261105.csv',
      fileSize: 5_632_000,
      delimiter: ',',
      delimiterLabel: '逗号 ,',
      encoding: 'utf-8',
      hasHeader: true,
      columns: cols([
        ['col_01', 'string', 'U900123'],
        ['col_02', 'double', '0.734'],
        ['col_03', 'date', '2026-11-05'],
        ['col_04', 'string', 'A']
      ]),
      writeMode: 'append',
      skipErrorRows: true,
      streamLoad: SL_CFG_004,
      creator: '王运营',
      createdAt: nowOffsetDays(2, 10, 5)
    },
    runs: [
      {
        status: 'success',
        startedAt: nowOffsetDays(2, 10, 8),
        finishedAt: nowOffsetDays(2, 10, 9),
        note: '首次导入',
        batches: seedBatches({
          cfg: SL_CFG_004,
          database: 'ADM',
          taskId: 'IMPOT20261105-004',
          runSeq: 1,
          startedAt: nowOffsetDays(2, 10, 8),
          finishedAt: nowOffsetDays(2, 10, 9)
        })
      },
      {
        status: 'failed',
        startedAt: nowOffsetDays(0, 9, 20),
        finishedAt: nowOffsetDays(0, 9, 21),
        note: '重跑(复用历史 label)',
        batches: seedBatches({
          cfg: SL_CFG_004,
          database: 'ADM',
          taskId: 'IMPOT20261105-004',
          runSeq: 2,
          startedAt: nowOffsetDays(0, 9, 20),
          finishedAt: nowOffsetDays(0, 9, 21),
          allOutcome: 'label_exists'
        })
      }
    ]
  }
]

/** 由 spec 生成 ImportTask 列表 */
export const SEED_IMPORT_TASKS: ImportTask[] = SEED_SPECS.map(spec => {
  // 最近一次 = 开始时间最晚的 run(与 recordFromImportTask 的倒序口径一致)
  const latest = spec.runs.length
    ? [...spec.runs].sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1))[0]
    : undefined
  return {
    id: spec.id,
    name: spec.name,
    targetDatasource: spec.task.targetDatasource,
    targetCluster: spec.task.targetCluster,
    targetDatabase: spec.task.targetDatabase,
    tableMode: spec.task.tableMode,
    targetTable: spec.task.targetTable,
    fileName: spec.task.fileName,
    fileSize: spec.task.fileSize,
    delimiter: spec.task.delimiter,
    delimiterLabel: spec.task.delimiterLabel,
    encoding: spec.task.encoding,
    hasHeader: spec.task.hasHeader,
    columns: spec.task.columns.map(c => ({ ...c })),
    writeMode: spec.task.writeMode,
    skipErrorRows: spec.task.skipErrorRows,
    streamLoad: spec.task.streamLoad,
    status: spec.task.taskStatus ?? (latest ? deriveTaskStatus(latest.status) : 'enabled'),
    creator: spec.task.creator,
    draft: spec.task.draft ?? false,
    createdAt: spec.task.createdAt,
    lastRunAt: latest?.startedAt,
    note: latest?.note
  }
})

/** mock 错误明细:失败或被过滤时给出可演示的行号/原始内容/原因 */
export function buildMockErrorRows(params: {
  status: ImportRunStatus
  rowsRejected: number
  errorMessage?: string
  fileName?: string
}): ImportErrorRow[] | undefined {
  const count = Math.min(3, Math.max(params.status === 'failed' || params.rowsRejected > 0 ? 1 : 0, Math.min(params.rowsRejected, 3)))
  if (!count) return undefined
  const prefix = params.errorMessage?.includes('label') ? 'Label Already Exists' : '导入数据校验失败'
  const reasons: ImportErrorRow['reason'][] = ['列数不符', '类型不符', '其他']
  return Array.from({ length: count }, (_, i): ImportErrorRow => ({
    lineNo: 12 + i * 7,
    raw: `${params.fileName ?? 'data.csv'} 第 ${12 + i * 7} 行样例数据 · ${prefix}`,
    reason: reasons[i] ?? '其他'
  }))
}

/** 由 spec 生成 ImportRun 列表(有批次的运行由批次响应汇总派生指标) */
export const SEED_IMPORT_RUNS: ImportRun[] = SEED_SPECS.flatMap(spec => {
  const cfg = spec.task.streamLoad
  return spec.runs.map((r, rIdx) => {
    const batches = r.batches ?? []
    const sumLoaded = batches.reduce((s, b) => s + b.response.NumberLoadedRows, 0)
    const sumFiltered = batches.reduce((s, b) => s + b.response.NumberFilteredRows, 0)
    const sumCost = batches.reduce((s, b) => s + b.response.LoadTimeMs, 0)
    const firstBatch = batches[0]
    const lastBatch = batches[batches.length - 1]
    const derivedError =
      cfg && lastBatch && r.status === 'failed'
        ? mapResponseStatusToRun(lastBatch.response, cfg).errorMessage
        : undefined
    return {
      id: `${spec.id}-R${String(rIdx + 1).padStart(3, '0')}`,
      taskId: spec.id,
      status: r.status,
      creator: spec.task.creator,
      rowsRead: r.rowsRead ?? batches.reduce((s, b) => s + b.rowsRead, 0),
      rowsWritten: r.rowsWritten ?? sumLoaded,
      rowsRejected: r.rowsRejected ?? sumFiltered,
      costMs: r.costMs ?? sumCost,
      startedAt: r.startedAt,
      finishedAt: r.finishedAt,
      errorMessage: r.errorMessage ?? derivedError,
      errorRows: buildMockErrorRows({
        status: r.status,
        rowsRejected: r.rowsRejected ?? sumFiltered,
        errorMessage: r.errorMessage ?? derivedError,
        fileName: spec.task.fileName
      }),
      note: r.note,
      loadMode: (cfg ? 'stream_load' : 'direct') as ImportLoadMode,
      batches: batches.length ? batches : undefined,
      request:
        cfg && firstBatch
          ? buildStreamLoadRequest({
              config: cfg,
              database: spec.task.targetDatabase,
              table: spec.task.targetTable,
              fileName: spec.task.fileName,
              label: firstBatch.label
            })
          : undefined
    }
  })
})

/** ImportRunStatus → ImportTaskStatus */
export function deriveTaskStatus(run: ImportRunStatus): ImportTaskStatus {
  if (run === 'running' || run === 'pending') return 'running'
  if (run === 'failed') return 'failed'
  return 'success'
}

/** 由任务 + 该任务全部 run 派生 ImportRecord 视图 */
export function recordFromImportTask(t: ImportTask, allRuns: ImportRun[]): ImportRecord {
  const taskRuns = allRuns
    .filter(r => r.taskId === t.id)
    .sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1))
  const latest = taskRuns[0]
  return {
    ...t,
    columns: t.columns.map(c => ({ ...c })),
    runStatus: latest?.status ?? 'pending',
    latestRunId: latest?.id,
    loadMode: latest?.loadMode ?? (t.streamLoad ? 'stream_load' : 'direct'),
    latestRequest: latest?.request,
    latestBatches: latest?.batches,
    rowsRead: latest?.rowsRead ?? 0,
    rowsWritten: latest?.rowsWritten ?? 0,
    rowsRejected: latest?.rowsRejected ?? 0,
    costMs: latest?.costMs ?? 0,
    startedAt: latest?.startedAt ?? t.createdAt,
    finishedAt: latest?.finishedAt ?? '',
    errorMessage: latest?.errorMessage,
    errorRows: latest?.errorRows
  }
}

/** 种子运行记录(导出供 store 初始化) */
export const SEED_IMPORT_RECORDS: ImportRecord[] = SEED_IMPORT_TASKS.map(t =>
  recordFromImportTask(t, SEED_IMPORT_RUNS)
)

/** 运行状态元信息(状态标签) */
export const IMPORT_RUN_STATUS_META: Record<ImportRunStatus, { text: string; color: string }> = {
  pending: { text: '待执行', color: 'gray' },
  running: { text: '执行中', color: 'arcoblue' },
  success: { text: '成功', color: 'green' },
  failed: { text: '失败', color: 'red' },
  interrupted: { text: '中断', color: 'orange' }
}
