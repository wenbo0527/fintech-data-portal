import { defineStore } from 'pinia'
import { getEvaluationReports, getEvaluationReportDetail, createEvaluationReport, getRegisteredProducts, publishReport, archiveReport } from '@/modules/external-data/api/evaluation'
import { saveArchiveProduct, transitionArchiveStatus, checkTechProfileComplete } from '@/modules/external-data/api/archiveProduct'
import type { ArchiveProduct, ArchiveStatus } from '@/modules/external-data/mock/archiveProducts'
import {
  getTasks, getTaskDetail, createTask, updateTaskProgress,
  type Task, type TaskConfig,
} from '@/modules/external-data/api/task'
import { getBurndown, getWarnings } from '@/modules/external-data/api/monitor'

/** 服务申请记录的人工副本：与档案产品副本同一约定，localStorage 优先于演示种子 */
const SERVICE_RECORDS_KEY = 'external_service_records_v1'

function readServiceOverlay(): any[] {
  try {
    const raw = localStorage.getItem(SERVICE_RECORDS_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed : []
  } catch { return [] }
}

function writeServiceOverlay(list: any[]) {
  try { localStorage.setItem(SERVICE_RECORDS_KEY, JSON.stringify(list)) } catch { /* 忽略存储不可用 */ }
}

export interface Pagination { page: number; pageSize: number; total: number }
export interface EvaluationReport { id: string | number; supplier?: string; reportType?: string; status?: string; createdAt?: string; score?: number; title?: string }
export interface EvaluationDetail { id: string | number; title?: string; status?: string; score?: number; content?: unknown; fields?: Record<string, unknown> }
/**
 * 产品摘要 —— 统一为 mock/archiveProducts.ts 的 ArchiveProduct
 * 改造前 Store 自有一套窄接口，导致 budget 合同创建、对账、档案列表各自读不同字段名，
 * 类型上又互不约束；现收敛为同一事实源，保留旧导出名以免打穿引用。
 */
export type ProductSummary = ArchiveProduct
export interface BurndownPoint { granularity?: 'month' | 'quarter'; month?: string; period?: string; budget?: number; actual?: number; initialBudget?: number; cumulativeBudget?: number; cumulativeActual?: number }
export interface WarningItem { id: string | number; level: 'info' | 'warning' | 'critical'; message: string; createdAt?: string; tag?: string; businessType?: string; platform?: string; year?: string | number; targetLoan?: number; estimatedLoan?: number; actualLoan?: number; estimatedCost?: number; actualCost?: number; estimatedAnnualCost?: number; actualAnnualCost?: number; estimatedRiskFreeReturn?: number; actualRiskFreeReturn?: number; externalDataCost?: number; budgetStatus?: string }

export const useExternalDataStore = defineStore('externalData', {
  state: () => ({
    evaluationList: [] as EvaluationReport[],
    evaluationLoading: false as boolean,
    evaluationPagination: { page: 1, pageSize: 10, total: 0 } as Pagination,
    evaluationDetail: null as EvaluationDetail | null,
    products: [] as ProductSummary[],
    productsLoading: false as boolean,
    burndown: [] as BurndownPoint[],
    burndownLoading: false as boolean,
    warnings: [] as WarningItem[],
    warningsLoading: false as boolean,
    tasks: [] as Task[],
    tasksLoading: false as boolean,
    taskDetail: null as Task | null,
    creatingTask: false as boolean,
    error: null as string | null,
    targetLoanOptions: [] as number[],
    lifecycleStages: [] as any[],
    lifecycle: {} as any,
    lifecycleList: [] as any[],
    currentProductId: null as string | number | null,
    services: [] as any[],
  }),

  actions: {
    async fetchEvaluationList(params?: { page?: number; pageSize?: number; reportType?: string; keyword?: string; status?: string; startDate?: string; endDate?: string }) {
      this.evaluationLoading = true
      this.error = null
      try {
        const query = { page: params?.page ?? this.evaluationPagination.page, pageSize: params?.pageSize ?? this.evaluationPagination.pageSize, reportType: params?.reportType, keyword: params?.keyword, status: params?.status, startDate: params?.startDate, endDate: params?.endDate }
        const res = await getEvaluationReports(query as any)
        const list: EvaluationReport[] = (res?.list ?? []) as EvaluationReport[]
        const total: number = Number(res?.total ?? list.length)
        this.evaluationList = list
        this.evaluationPagination = { page: query.page, pageSize: query.pageSize, total }
      } catch (e: any) { this.error = e?.message ?? '获取评估列表失败' } finally { this.evaluationLoading = false }
    },
    async fetchEvaluationDetail(id: string | number) {
      this.evaluationLoading = true
      this.error = null
      try { const res = await getEvaluationReportDetail(id); this.evaluationDetail = (res ?? null) as EvaluationDetail | null } catch (e: any) { this.error = e?.message ?? '获取评估详情失败' } finally { this.evaluationLoading = false }
    },
    async createEvaluation(payload: Record<string, unknown>) {
      this.evaluationLoading = true
      this.error = null
      try {
        const created = await createEvaluationReport(payload)
        const item: EvaluationReport = {
          id: (created as any)?.id,
          title: (created as any)?.title,
          reportType: (created as any)?.type,
          status: (created as any)?.status,
          score: (created as any)?.score,
          createdAt: (created as any)?.createdAt
        }
        this.evaluationList = [item, ...(this.evaluationList || [])]
        this.evaluationPagination = {
          ...this.evaluationPagination,
          total: Number(this.evaluationPagination.total || 0) + 1,
          page: 1
        }
        return true
      } catch (e: any) {
        this.error = e?.message ?? '创建评估报告失败'
        return false
      } finally {
        this.evaluationLoading = false
      }
    },
    async publishEvaluation(id: string | number) { this.evaluationLoading = true; this.error = null; try { await publishReport(id); await this.fetchEvaluationList(); return true } catch (e: any) { this.error = e?.message ?? '发布评估报告失败'; return false } finally { this.evaluationLoading = false } },
    async archiveEvaluation(id: string | number) { this.evaluationLoading = true; this.error = null; try { await archiveReport(id); await this.fetchEvaluationList(); return true } catch (e: any) { this.error = e?.message ?? '归档评估报告失败'; return false } finally { this.evaluationLoading = false } },
    async fetchProducts() {
      this.productsLoading = true
      this.error = null
      try {
        const res: any = await getRegisteredProducts()
        // 统一处理标准 Mock 响应结构 { code: 200, data: [...] }，兼容直接返回数组
        const list = Array.isArray(res?.data) ? res.data : (Array.isArray(res) ? res : [])
        this.products = list as ArchiveProduct[]
      } catch (e: any) {
        this.error = e?.message ?? '获取产品列表失败'
      } finally {
        this.productsLoading = false
      }
    },
    /**
     * 写入档案（新建与编辑的唯一入口）
     * 落库后立即回灌 store.products，避免页面各自维护副本导致状态漂移。
     * 普通编辑不携带 status（R129 状态由业务事件写入），新建可携带初始状态。
     */
    async saveProduct(payload: Partial<ArchiveProduct> & { id: string }, reason?: string) {
      const saved = await saveArchiveProduct(payload, reason)
      const idx = this.products.findIndex((p) => String(p.id) === String(saved.id))
      if (idx >= 0) this.products.splice(idx, 1, saved)
      else this.products.push(saved)
      return saved
    },
    /** 状态流转（业务事件写入 + 自动留痕） */
    async transitionProductStatus(id: string, to: ArchiveStatus, reason: string) {
      const saved = await transitionArchiveStatus(id, to, reason)
      const idx = this.products.findIndex((p) => String(p.id) === String(id))
      if (idx >= 0) this.products.splice(idx, 1, saved)
      return saved
    },
    /**
     * 按技术档案齐备度校正状态（R123 / R129）
     * 供上游业务事件调用：落库映射保存后、接口/落库表配置变更后都走这一个入口，
     * 避免各页面自己拼「配齐了就置为已上线」这种重复规则。
     * @returns 发生流转时返回新产品，否则返回 undefined
     */
    async syncTechProfileStatus(id: string, reason: string) {
      const p = this.productById(id)
      if (!p) return undefined
      const target = await checkTechProfileComplete(p)
      if (!target || target === p.status) return undefined
      return this.transitionProductStatus(id, target, reason)
    },
    /** 按业务主键取产品（详情/向导共用，避免各页面自己 find） */
    productById(id: string | number | undefined): ArchiveProduct | undefined {
      if (id === undefined || id === null || id === '') return undefined
      return (this.products as ArchiveProduct[]).find((p) => String(p.id) === String(id))
    },
    async fetchBurndown(params?: { range?: 'month' | 'quarter'; productId?: string | number; businessType?: string; platform?: string; year?: string; targetLoan?: number }) {
      this.burndownLoading = true
      this.error = null
      try {
        const payload = await getBurndown(params)
        const payloadAny: any = payload as any
        const list = Array.isArray(payloadAny) ? payloadAny : (payloadAny?.list ?? payloadAny?.data ?? [])
        const normalized = Array.isArray(list) ? list : []
        this.burndown = normalized as BurndownPoint[]
      } catch (e: any) {
        this.error = e?.message ?? '获取燃尽数据失败'
        this.burndown = []
      } finally {
        this.burndownLoading = false
      }
    },
    async fetchWarnings(params?: { level?: string; productId?: string | number; businessType?: string; platform?: string; year?: string; targetLoan?: number }) { this.warningsLoading = true; this.error = null; try { const list = await getWarnings(params); this.warnings = (list ?? []) as WarningItem[] } catch (e: any) { this.error = e?.message ?? '获取预警数据失败' } finally { this.warningsLoading = false } },
    async fetchTasks() { this.tasksLoading = true; this.error = null; try { const res = await getTasks({}); this.tasks = (res?.data?.list ?? []) as Task[] } catch (e: any) { this.error = e?.message ?? '获取任务列表失败' } finally { this.tasksLoading = false } },
    async fetchTaskDetail(id: string | number) { this.tasksLoading = true; this.error = null; try { const res = await getTaskDetail(Number(id)); this.taskDetail = (res?.data ?? null) as Task | null } catch (e: any) { this.error = e?.message ?? '获取任务详情失败' } finally { this.tasksLoading = false } },
    async createTaskAction(payload: { taskName: string; config?: Partial<TaskConfig> }) { this.creatingTask = true; this.error = null; try { await createTask(payload); await this.fetchTasks(); return true } catch (e: any) { this.error = e?.message ?? '创建任务失败'; return false } finally { this.creatingTask = false } },
    async updateTaskProgressAction(id: string | number, progress: number) { this.tasksLoading = true; this.error = null; try { await updateTaskProgress(Number(id), progress); await this.fetchTaskDetail(Number(id)); return true } catch (e: any) { this.error = e?.message ?? '更新任务进度失败'; return false } finally { this.tasksLoading = false } },
    async fetchTargetLoanOptions() { const set = new Set<number>(); (this.burndown || []).forEach((p: any) => { if (typeof p.targetLoan === 'number') set.add(p.targetLoan) }); (this.warnings || []).forEach((w: any) => { if (typeof w.targetLoan === 'number') set.add(w.targetLoan) }); this.targetLoanOptions = Array.from(set).sort((a, b) => a - b) },
    async fetchLifecycleData(params?: { productId?: string | number }) {
      this.error = null
      try {
        const now = new Date()
        const fmt = (d: Date) => d.toISOString().slice(0, 10)
        if (params?.productId != null) {
          const s = [
            { stage: 'registration', status: 'completed', startDate: fmt(new Date(now.getFullYear(), 0, 2)), endDate: fmt(new Date(now.getFullYear(), 0, 5)), description: '完成注册与资产归档' },
            { stage: 'evaluation', status: 'completed', startDate: fmt(new Date(now.getFullYear(), 0, 6)), endDate: fmt(new Date(now.getFullYear(), 0, 18)), description: '完成质量与性能评估' },
            { stage: 'approval', status: 'completed', startDate: fmt(new Date(now.getFullYear(), 0, 19)), endDate: fmt(new Date(now.getFullYear(), 0, 22)), description: '审批通过' },
            { stage: 'deployment', status: 'in_progress', startDate: fmt(new Date(now.getFullYear(), 0, 23)), description: '上线发布中' },
            { stage: 'operation', status: 'pending', description: '运维监控准备' }
          ]
          this.lifecycleStages = s
          this.lifecycle = { currentStage: 'deployment', currentStatus: 'in_progress', stages: s }
          this.currentProductId = params.productId as any
        } else {
          // 不再造“产品不存在则凭空编 6 个平台产品”的兑底分支：
          // 产品主数据已由 mock/archiveProducts 确定性提供，伪造条目会让生命周期页出现档案里找不到的产品
          const base = (this.products || []) as any[]
          this.lifecycleList = base.map((p: any, i: number) => {
            const s = [
              { stage: 'registration', status: 'completed', startDate: fmt(new Date(now.getFullYear(), 0, 2)), endDate: fmt(new Date(now.getFullYear(), 0, 5)) },
              { stage: 'evaluation', status: 'completed', startDate: fmt(new Date(now.getFullYear(), 0, 6)), endDate: fmt(new Date(now.getFullYear(), 0, 18)) },
              { stage: 'approval', status: i % 3 === 0 ? 'completed' : 'in_progress', startDate: fmt(new Date(now.getFullYear(), 0, 19)) },
              { stage: 'deployment', status: i % 3 === 0 ? 'in_progress' : 'pending', startDate: fmt(new Date(now.getFullYear(), 0, 23)) },
              { stage: 'operation', status: 'pending' }
            ]
            const current = s.find((x: any) => x.status === 'in_progress')?.stage || 'approval'
            const status = s.find((x: any) => x.status === 'in_progress')?.status || 'completed'
            return { productId: p.id, name: p.name, supplier: p.supplier || '—', stages: s, currentStage: current, currentStatus: status }
          })
          this.lifecycleStages = []
          this.lifecycle = {}
          this.currentProductId = null
        }
      } catch (e: any) { this.error = e?.message ?? '获取生命周期数据失败' }
    },
    async fetchServices() {
      this.error = null
      try {
        if (!this.products.length) await this.fetchProducts()
        const now = Date.now()
        /** 每个档案各生成一条在线调用 + 一条离线回溯，日期/条数按索引确定性派生，刷新不跳变 */
        const seed = (this.products || []).flatMap((p: any, idx: number) => {
          const createdAt = new Date(now - (idx + 1) * 24 * 60 * 60 * 1000).toISOString()
          const configs = [
            {
              serviceType: '在线批量调用', label: '在线调用',
              status: idx % 2 === 0 ? 'completed' : 'executing',
              sampleCount: 35000 + (idx * 137) % 45000,
              description: `${p.name} 在线批量调用申请：用于风控策略迭代的样本核验与模型回测。`,
            },
            {
              serviceType: '外数离线回溯申请', label: '离线回溯',
              status: idx % 3 === 0 ? 'approving' : 'completed',
              sampleCount: 12000 + (idx * 311) % 38000,
              description: `${p.name} 离线回溯申请：回溯历史样本用于特征衍生与效果评估。`,
            },
          ]
          return configs.map((cfg, i) => ({
            id: `SVC-${p.productCode || p.id || idx + 1}-${i}`,
            name: `${p.name}-${cfg.label}`,
            serviceType: cfg.serviceType,
            relatedProduct: p.name || `外数产品-${idx + 1}`,
            // 稳定锚点：展示名可能改，productCode/id/接口号才是与外数档案的关联键
            relatedProductId: String(p.productCode || p.id || ''),
            relatedProductIds: [p.id, p.productCode, p.interfaceNo].filter(Boolean).map(String),
            description: cfg.description,
            status: cfg.status,
            creator: ['张三', '李四', '王五'][idx % 3],
            createdAt: new Date(new Date(createdAt).getTime() - i * 6 * 60 * 60 * 1000).toISOString(),
            completedAt: cfg.status === 'completed' ? new Date(now - (idx + 1) * 12 * 60 * 60 * 1000).toISOString() : '',
            sampleCount: cfg.sampleCount,
            applyData: { sampleSummary: { count: 1, rows: cfg.sampleCount } },
          }))
        })
        this.services = [...readServiceOverlay(), ...seed]
      } catch (e: any) {
        this.error = e?.message ?? '获取服务列表失败'
      }
    },
    async createService(payload: { name: string; serviceType?: string; description?: string; relatedProduct?: string | string[]; relatedProductId?: string; relatedProductIds?: string[]; status?: string; sampleCount?: number; completedAt?: string; accompanyPlan?: any; workflow?: any; templateKey?: string; templateTitle?: string; applyData?: any; currentStage?: string; stages?: any[] }) {
      this.error = null
      try {
        if (!this.products.length) await this.fetchProducts()
        const id = Date.now().toString()
        // 申请侧可能只带目录产品名/接口号，这里补挂档案 id，保证档案「服务记录」能反查到
        const related = Array.isArray(payload.relatedProduct) ? payload.relatedProduct : [payload.relatedProduct || '']
        const keys = [...related, ...(payload.relatedProductIds || []), payload.relatedProductId || ''].filter(Boolean).map(String)
        const archiveIds = (this.products || [])
          .filter((p: any) => keys.some((k) => k === String(p.id) || k === String(p.productCode) || k === String(p.interfaceNo) || k === String(p.name)))
          .map((p: any) => String(p.id))
        const sampleRows = Array.isArray(payload.applyData?.samples)
          ? payload.applyData.samples.reduce((sum: number, s: any) => sum + Number(s?.rows || 0), 0)
          : 0
        const sampleCount = Number(payload.sampleCount ?? payload.applyData?.sampleSummary?.rows ?? sampleRows ?? 0) || 0
        const item = {
          id,
          name: payload.name,
          serviceType: payload.serviceType || '在线批量调用',
          relatedProduct: payload.relatedProduct || '',
          relatedProductId: payload.relatedProductId || archiveIds[0] || '',
          relatedProductIds: Array.from(new Set([...(payload.relatedProductIds || []), ...archiveIds])),
          description: payload.description || '',
          status: payload.status || 'draft',
          sampleCount,
          completedAt: payload.completedAt || (payload.status === 'completed' ? new Date().toISOString() : ''),
          creator: '当前用户',
          createdAt: new Date().toISOString(),
          userCreated: true,
          accompanyPlan: payload.accompanyPlan || {},
          workflow: Array.isArray(payload.workflow) ? payload.workflow : [],
          templateKey: payload.templateKey,
          templateTitle: payload.templateTitle,
          applyData: payload.applyData || {},
          currentStage: payload.currentStage || 'preparation',
          stages: payload.stages || [
            { key: 'preparation', title: '样本表准备', status: 'process' },
            { key: 'validation', title: '样本表校验', status: 'wait' },
            { key: 'approval', title: '审批发起', status: 'wait' },
            { key: 'execution', title: '调用发起', status: 'wait' },
            { key: 'collection', title: '结果回收', status: 'wait' }
          ]
        }
        this.services = [item, ...(this.services || [])]
        writeServiceOverlay(this.services.filter((s: any) => s.userCreated))
        return true
      } catch (e: any) {
        this.error = e?.message ?? '创建服务失败'
        return false
      }
    },
    async updateService(id: string, payload: Partial<{ name: string; serviceType?: string; description?: string; relatedProduct?: string | string[]; relatedProductId?: string; relatedProductIds?: string[]; status?: string; completedAt?: string; sampleCount?: number; accompanyPlan?: any; workflow?: any; templateKey?: string; templateTitle?: string; applyData?: any; currentStage?: string; stages?: any[] }>) {
      this.error = null
      try {
        const idx = (this.services || []).findIndex((x: any) => String(x.id) === String(id))
        if (idx < 0) { this.error = '未找到服务'; return false }
        const prev = (this.services as any[])[idx] || {}
        const next = {
          ...prev,
          ...payload,
          completedAt: payload.completedAt ?? (payload.status === 'completed' && !prev.completedAt ? new Date().toISOString() : prev.completedAt || ''),
          workflow: Array.isArray(payload?.workflow) ? payload?.workflow : (prev.workflow || [])
        }
        ;(this.services as any[]).splice(idx, 1, next)
        writeServiceOverlay(this.services.filter((s: any) => s.userCreated))
        return true
      } catch (e: any) {
        this.error = e?.message ?? '更新服务失败'
        return false
      }
    },
  },
})
