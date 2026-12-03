/**
 * 数据任务服务(一期) · 统一执行实例视图 Store
 *
 * 文档 §模块 D:同步与调度的执行记录合并为同一份列表。
 *
 * 来自两个数据源:
 *   - 调度任务:useUqTaskStore().history(TaskExecHistory[])
 *   - 同步任务:useSyncTaskStore().records(SyncRecord[])
 *
 * 由于 store 之间不直接相互 import,这里做一个轻量 adapter 把两份数据
 * 投影成同一种 TaskInstance 形状。主表用统一列展示,类型专属字段塞到
 * extra(扩展信息)里。
 *
 * 兼容:
 *   - 类型筛选(全部 / 同步 / 调度)(R02)
 *   - 状态筛选(全部 / 排队 / 运行中 / 成功 / 失败 / 已取消)
 *   - 时间范围筛选(E12 默认近 30 天,可扩展)
 */
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { useSyncTaskStore } from '@/stores-dca/management/sync-task'
import { useImportTaskStore } from '@/stores-dca/management/import-task'
import { useUqTaskStore } from '@/stores-dca/unified-query/task'

export type TaskInstanceTrigger = 'manual' | 'cron' | 'dependency' | 'external'

export type TaskInstanceStatus = 'queued' | 'running' | 'success' | 'failed' | 'cancelled'

/** 类型 R25:文档要求两端语义统一,本 store 派生所有上报字段 */
export interface TaskInstance {
  /** 实例 ID,跨任务唯一 */
  id: string
  /** 任务 ID(调度任务或同步任务在其自有 store 里的 id) */
  taskId: string
  /** 任务名 */
  taskName: string
  /** 类型(同步/调度/导入) */
  taskType: 'sync' | 'schedule' | 'import'
  /** 触发方式 */
  trigger: TaskInstanceTrigger
  /** 实例状态 */
  status: TaskInstanceStatus
  /** 发起人(displayName) */
  creator: string
  /** 开始时间 YYYY-MM-DD HH:mm:ss */
  startedAt: string
  /** 结束时间(运行中则为空) */
  finishedAt: string
  /** 耗时 ms */
  costMs: number
  /** 失败原因(failure reason,仅失败时有) */
  errorMessage?: string
  /** 类型专属的扩展信息(R27) */
  extra?: {
    /** 同步实例 */
    sourceTable?: string
    targetTable?: string
    rowsCopied?: number
    direction?: string
    /** 调度实例 */
    durationLabel?: string
    rowCount?: number
    /** 导入实例:写入链路(StreamLoad / 直写) */
    loadMode?: 'stream_load' | 'direct'
  }
}

export interface TaskInstanceFilter {
  keyword: string
  type: 'all' | 'sync' | 'schedule' | 'import'
  status: 'all' | TaskInstanceStatus
  trigger: 'all' | TaskInstanceTrigger
  /** 时间范围(E12 默认近 30 天) */
  days: number
}

const DEFAULT_FILTER: TaskInstanceFilter = {
  keyword: '',
  type: 'all',
  status: 'all',
  trigger: 'all',
  days: 30
}

const DEFAULT_TASK_FILTER = {
  keyword: '',
  type: 'all' as 'all' | 'sync' | 'schedule' | 'import',
  /** 任务级状态(对齐需求 R05 启用/停用/归档,本期暂存为启用/停用/失败/运行中/执行中) */
  status: 'all' as string,
  datasource: 'all' as 'all' | 'hive' | 'doris',
  creator: ''
}

/** 任务列表筛选 */
export interface TaskListFilter {
  keyword: string
  type: 'all' | 'sync' | 'schedule' | 'import'
  status: string
  /** 导入任务目标端筛选;同步/调度任务不参与该筛选 */
  datasource: 'all' | 'hive' | 'doris'
  /** 创建人筛选 */
  creator: string
}

/**
 * 任务列表里的一行(单表合并:同步 + 调度)
 * 整合方案:同一条记录同时携带两类需要的字段,
 *   - 通用列:taskId / taskName / type / status / creator / lastRunAt
 *   - 类型专属(列内容条件渲染):schedule/sourceTable
 */
export interface TaskSummary {
  /** 任务 ID(与其所属 store 的 id 一致) */
  taskId: string
  taskName: string
  taskType: 'sync' | 'schedule' | 'import'
  /** 派生自 TaskStatus/SyncStatus/ImportRunStatus */
  status: string
  statusText: string
  statusColor: string
  creator: string
  /** 统一展示「最近执行」 */
  lastRunAt: string
  /** 调度任务专属 */
  schedule?: string
  nextRun?: string
  scriptName?: string
  /** 同步任务专属 */
  direction?: string
  sourceTable?: string
  targetTable?: string
  /** 导入任务专属(R27 扩展字段) */
  importFileName?: string
  importDelimiter?: string
  importDatasource?: string
  importTargetDatasource?: 'hive' | 'doris'
  /** 导入行数:写入 / 读取 */
  importRowsWritten?: number
  importRowsRead?: number
  /** 覆盖写入标记 */
  overwrite?: boolean
  /** 创建时间;导入任务用于列表展示 */
  createdAt?: string
  // 拓展字段:调度任务的 schedule 字段、cron 表达式
  cronExpression?: string
}

function buildSummaryFromSync(r: {
  id: string
  sourceTable: string
  sourceDatabase: string
  targetDatabase: string
  direction: string
  status: string
  creator: string
  startedAt: string
}): TaskSummary {
  const map: Record<string, { text: string; color: string }> = {
    success: { text: '成功', color: 'green' },
    failed: { text: '失败', color: 'red' },
    timeout: { text: '超时', color: 'orange' },
    running: { text: '执行中', color: 'arcoblue' },
    pending: { text: '待执行', color: 'gray' }
  }
  return {
    taskId: r.id,
    taskName: `同步·${r.sourceTable}`,
    taskType: 'sync',
    status: r.status,
    statusText: map[r.status]?.text ?? r.status,
    statusColor: map[r.status]?.color ?? 'gray',
    creator: r.creator,
    lastRunAt: r.startedAt,
    direction: r.direction === 'doris-to-hive' ? 'Doris → Hive' : 'Hive → Doris',
    sourceTable: `${r.sourceDatabase}.${r.sourceTable}`,
    targetTable: r.targetDatabase
  }
}

function buildSummaryFromSchedule(t: {
  id: string
  name: string
  status: string
  schedule: string
  cronExpression: string
  lastRun: string | null
  nextRun: string | null
  scriptName: string
}, creator: string): TaskSummary {
  const map: Record<string, { text: string; color: string }> = {
    success: { text: '成功', color: 'green' },
    failed: { text: '失败', color: 'red' },
    running: { text: '运行中', color: 'arcoblue' },
    disabled: { text: '已停用', color: 'gray' }
  }
  return {
    taskId: t.id,
    taskName: t.name,
    taskType: 'schedule',
    status: t.status,
    statusText: map[t.status]?.text ?? t.status,
    statusColor: map[t.status]?.color ?? 'gray',
    creator,
    lastRunAt: t.lastRun || '—',
    schedule: t.schedule,
    cronExpression: t.cronExpression,
    nextRun: t.nextRun || '—',
    scriptName: t.scriptName
  }
}

/**
 * 导入任务汇总行
 * - 无独立实例概念(单次),但每次执行产出一条 run,列行以最近一次 run 状态为准
 * - 文件信息 / 分隔符 / 目标表落库放在导入专属字段
 */
function buildSummaryFromImport(r: {
  id: string
  name: string
  fileName: string
  delimiterLabel: string
  targetDatasource: 'hive' | 'doris'
  targetDatabase: string
  targetTable: string
  runStatus: string
  creator: string
  startedAt: string
  rowsRead: number
  rowsWritten: number
  writeMode: 'append' | 'overwrite'
  createdAt: string
}): TaskSummary {
  const map: Record<string, { text: string; color: string }> = {
    draft: { text: '草稿', color: 'gray' },
    queued: { text: '待执行', color: 'gray' },
    interrupted: { text: '中断', color: 'orange' },
    success: { text: '成功', color: 'green' },
    failed: { text: '失败', color: 'red' },
    running: { text: '执行中', color: 'arcoblue' },
    pending: { text: '待执行', color: 'gray' }
  }
  return {
    taskId: r.id,
    taskName: r.name,
    taskType: 'import',
    status: r.runStatus,
    statusText: map[r.runStatus]?.text ?? r.runStatus,
    statusColor: map[r.runStatus]?.color ?? 'gray',
    creator: r.creator,
    lastRunAt: r.startedAt,
    createdAt: r.createdAt,
    importFileName: r.fileName,
    importDelimiter: r.delimiterLabel,
    importDatasource: r.targetDatasource === 'doris' ? 'Doris' : 'Hive',
    importTargetDatasource: r.targetDatasource,
    importRowsWritten: r.rowsWritten,
    importRowsRead: r.rowsRead,
    overwrite: r.writeMode === 'overwrite',
    targetTable: `${r.targetDatabase}.${r.targetTable}`
  }
}

/** 状态文本+R27 颜色配置 */
export const INSTANCE_STATUS_META: Record<TaskInstanceStatus, { text: string; color: string }> = {
  queued: { text: '排队', color: 'gray' },
  running: { text: '运行中', color: 'arcoblue' },
  success: { text: '成功', color: 'green' },
  failed: { text: '失败', color: 'red' },
  cancelled: { text: '已取消', color: 'orange' }
}

export const INSTANCE_TRIGGER_META: Record<TaskInstanceTrigger, { text: string; color: string }> = {
  manual: { text: '手动', color: 'arcoblue' },
  cron: { text: '定时', color: 'purple' },
  dependency: { text: '依赖上游', color: 'cyan' },
  external: { text: '外部调用', color: 'magenta' }
}

/** 把字符串时长(label,如 '1.2s' / '0.8s')解析为毫秒;解析失败返回 0 */
function parseCostMs(label: string | undefined): number {
  if (!label) return 0
  const m = label.match(/^([\d.]+)\s*(ms|s|m)$/)
  if (!m) return 0
  const v = parseFloat(m[1])
  switch (m[2]) {
    case 'ms':
      return v
    case 's':
      return v * 1000
    case 'm':
      return v * 60_000
    default:
      return 0
  }
}

/** 把 schedule 字段值映射到 trigger:本期调度全部默认为 cron,手动/外部 是后续 */
function scheduleToTrigger(schedule: string): TaskInstanceTrigger {
  if (!schedule) return 'manual'
  if (/每天|每周|每月|\d{1,2}:\d{2}/.test(schedule)) return 'cron'
  return 'manual'
}

export const useTaskInstanceStore = defineStore('taskInstance', () => {
  const filter = ref<TaskInstanceFilter>({ ...DEFAULT_FILTER })

  /** 全量(派生):从两个 source store 中拼出统一实例列表 */
  const all = computed<TaskInstance[]>(() => {
    const syncStore = useSyncTaskStore()
    const importStore = useImportTaskStore()
    const uqStore = useUqTaskStore()

    const out: TaskInstance[] = []

    // 同步实例
    for (const r of syncStore.records) {
      const direction = r.direction === 'doris-to-hive' ? 'Doris → Hive' : 'Hive → Doris'
      out.push({
        id: r.id,
        taskId: r.id,
        taskName: `同步·${r.sourceTable}`,
        taskType: 'sync',
        trigger: 'manual',
        status: r.status === 'timeout' ? 'failed' : (r.status as TaskInstanceStatus),
        creator: r.creator,
        startedAt: r.startedAt,
        finishedAt: r.finishedAt,
        costMs: r.costMs,
        errorMessage: r.errorMessage,
        extra: {
          sourceTable: r.sourceDatabase,
          targetTable: r.targetDatabase,
          rowsCopied: r.rowsCopied,
          direction
        }
      })
    }

    // 导入实例(单次任务:每个任务取最近一次 run 作为一条实例)
    for (const r of importStore.records) {
      const mappedStatus: TaskInstanceStatus =
        r.runStatus === 'pending' ? 'queued' : (r.runStatus as TaskInstanceStatus)
      out.push({
        id: r.latestRunId ?? r.id,
        taskId: r.id,
        taskName: r.name,
        taskType: 'import',
        trigger: 'manual',
        status: mappedStatus,
        creator: r.creator,
        startedAt: r.startedAt,
        finishedAt: r.finishedAt,
        costMs: r.costMs,
        errorMessage: r.errorMessage,
        extra: {
          sourceTable: r.fileName,
          targetTable: `${r.targetDatabase}.${r.targetTable}`,
          rowsCopied: r.rowsWritten,
          direction: r.delimiterLabel,
          loadMode: r.loadMode
        }
      })
    }

    // 调度实例(Timer 最近 30 天内,F34)
    for (const h of uqStore.history) {
      const t = uqStore.list.find(x => x.id === h.taskId)
      out.push({
        id: h.id,
        taskId: h.taskId,
        taskName: t?.name ?? h.taskId,
        taskType: 'schedule',
        trigger: scheduleToTrigger(t?.schedule ?? ''),
        status: h.status === 'success' ? 'success' : h.status === 'failed' ? 'failed' : (h.status as TaskInstanceStatus),
        creator: '王运营',
        startedAt: h.runAt,
        finishedAt: h.runAt,
        costMs: parseCostMs(h.duration),
        errorMessage: h.errorMsg,
        extra: {
          durationLabel: h.duration,
          rowCount: h.rowCount
        }
      })
    }
    return out
  })

  const filtered = computed(() => {
    const f = filter.value
    const kw = f.keyword.trim().toLowerCase()
    const nowMs = Date.now()
    const daysMs = (f.days || 365) * 86400_000
    return all.value.filter(i => {
      if (f.type !== 'all' && i.taskType !== f.type) return false
      if (f.status !== 'all' && i.status !== f.status) return false
      if (f.trigger !== 'all' && i.trigger !== f.trigger) return false
      if (kw) {
        const hay = [i.id, i.taskName, i.creator, i.extra?.sourceTable, i.extra?.targetTable, i.errorMessage ?? '']
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
        if (!hay.includes(kw)) return false
      }
      // 时间范围
      const startMs = Date.parse(i.startedAt.replace(' ', 'T'))
      if (!Number.isNaN(startMs) && nowMs - startMs > daysMs) return false
      return true
    })
  })

  /** 概览统计 */
  const stats = computed(() => {
    const list = filtered.value
    return {
      total: list.length,
      success: list.filter(i => i.status === 'success').length,
      failed: list.filter(i => i.status === 'failed').length,
      running: list.filter(i => i.status === 'running').length
    }
  })

  /** 按 taskId 进一步筛选实例(用于「按任务过滤」场景,如 task-scheduler 行点击) */
  function filterByTask(taskId: string) {
    filter.value.type = 'all'
    filter.value.status = 'all'
    filter.value.trigger = 'all'
    filter.value.keyword = taskId
  }

  function resetFilter() {
    filter.value = { ...DEFAULT_FILTER }
  }

  /* ─────────── ② 任务汇总列表(单表方案) ─────────── */

  /** 任务级别筛选 */
  const taskFilter = ref<TaskListFilter>({ ...DEFAULT_TASK_FILTER })

  /** 单表任务列表:同步 + 调度合并为同一份 rows */
  const tasks = computed<TaskSummary[]>(() => {
    const syncStore = useSyncTaskStore()
    const importStore = useImportTaskStore()
    const uqStore = useUqTaskStore()
    const list: TaskSummary[] = []

    for (const r of syncStore.records) {
      list.push(
        buildSummaryFromSync({
          id: r.id,
          sourceTable: r.sourceTable,
          sourceDatabase: r.sourceDatabase,
          targetDatabase: r.targetDatabase,
          direction: r.direction,
          status: r.status,
          creator: r.creator,
          startedAt: r.startedAt
        })
      )
    }
    for (const r of importStore.records) {
      list.push(
        buildSummaryFromImport({
          id: r.id,
          name: r.name,
          fileName: r.fileName,
          delimiterLabel: r.delimiterLabel,
          targetDatasource: r.targetDatasource,
          targetDatabase: r.targetDatabase,
          targetTable: r.targetTable,
          runStatus: r.draft ? 'draft' : r.runStatus,
          creator: r.creator,
          startedAt: r.startedAt,
          rowsRead: r.rowsRead,
          rowsWritten: r.rowsWritten,
          writeMode: r.writeMode,
          createdAt: r.createdAt
        })
      )
    }
    for (const t of uqStore.list) {
      list.push(buildSummaryFromSchedule(t, '王运营'))
    }
    return list
  })

  /** 经任务级别筛选后的列表 */
  const filteredTasks = computed(() => {
    const f = taskFilter.value
    const kw = f.keyword.trim().toLowerCase()
    return tasks.value
      .filter(t => {
        if (f.type !== 'all' && t.taskType !== f.type) return false
        if (f.status !== 'all' && t.status !== f.status) return false
        if (f.datasource !== 'all') {
          if (t.taskType !== 'import' || t.importTargetDatasource !== f.datasource) return false
        }
        if (f.creator && t.creator !== f.creator) return false
        if (kw) {
          const hay = [t.taskId, t.taskName, t.creator, t.sourceTable ?? '', t.targetTable ?? '', t.scriptName ?? '', t.importFileName ?? '', t.importDelimiter ?? '']
            .filter(Boolean)
            .join(' ')
            .toLowerCase()
          if (!hay.includes(kw)) return false
        }
        return true
      })
      // 默认按最近执行倒序(R06)
      .sort((a, b) => (a.lastRunAt < b.lastRunAt ? 1 : a.lastRunAt > b.lastRunAt ? -1 : 0))
  })

  /** 任务级别 stats */
  const taskStats = computed(() => {
    const list = tasks.value
    return {
      total: list.length,
      schedule: list.filter(t => t.taskType === 'schedule').length,
      sync: list.filter(t => t.taskType === 'sync').length,
      import: list.filter(t => t.taskType === 'import').length,
      success: list.filter(t => t.status === 'success').length,
      failed: list.filter(t => t.status === 'failed' || t.status === 'timeout').length,
      running: list.filter(t => t.status === 'running').length
    }
  })

  function resetTaskFilter() {
    taskFilter.value = { ...DEFAULT_TASK_FILTER }
  }

  return {
    // 实例查询
    filter,
    all,
    filtered,
    stats,
    resetFilter,
    filterByTask,
    // 任务查询(单表合并)
    taskFilter,
    tasks,
    filteredTasks,
    taskStats,
    resetTaskFilter
  }
})
