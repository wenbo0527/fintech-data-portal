import { defineStore } from 'pinia'
import { getEvaluationReports, getEvaluationReportDetail, createEvaluationReport, getRegisteredProducts, publishReport, archiveReport } from '@/modules/external-data/api/evaluation'
import { saveArchiveProduct, transitionArchiveStatus, transitionExternalStatus, checkTechProfileComplete } from '@/modules/external-data/api/archiveProduct'
import type { ArchiveProduct, ArchiveStatus, ExternalStatus } from '@/modules/external-data/mock/archiveProducts'
import { buildOfflineApprovalSeed } from '@/modules/external-data/mock/offlineApproval'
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

/**
 * 任务列表精选演示数据：3 条即可覆盖「审批中 / 已完成 / 执行中」，
 * 离线回溯工单带有基础信息、费用快参考与落库信息，在线任务保留申请内容供对照。
 * 不写 localStorage，刷新后与档案、服务记录里的确定性种子保持一致。
 */
const demoServiceApplicationsMock: any[] = [
  {
    id: 'SVC-DEMO-OFF-001',
    backid: 'BACK20261208001',
    name: '百行征信有限公司-外数离线回溯（审批中）',
    serviceType: '外数离线回溯申请',
    relatedProduct: ['朴道小额反欺诈', '京东盘古分', '度小满定制分', '学信网', '字节17176'],
    relatedProductIds: ['IF-0003', 'IF-0012', 'IF-0015', 'IF-0021', 'IF-0022'],
    description: '两批历史样本离线回溯：核验字段可用性并对比外数回落结果。',
    status: 'approving',
    currentStage: 'approval',
    creator: '赵敏',
    createdAt: '2026-12-08T09:20:00.000Z',
    completedAt: '',
    sampleCount: 1001000,
    applyData: {
      agency: { id: 'AG-001', name: '百行征信有限公司', code: 'BH', licenseNo: 'JC证-JXKP-2023-0001' },
      samples: [
        {
          kind: 'library', name: 'database.ws_table1', database: 'dw_ods', table: 'ods_ext_retro_online_std',
          rows: 1000000, columns: 29, skipped: 0,
          externalData: ['朴道小额反欺诈', '京东盘古分', '度小满定制分'],
          bindings: { name: 'cust_name', mobile: 'mobile', certNo: 'cert_no' },
          checks: [
            { field: '姓名', column: 'cust_name', hitCount: 998000, total: 1000000 },
            { field: '手机号', column: 'mobile', hitCount: 1000000, total: 1000000 },
            { field: '身份证号', column: 'cert_no', hitCount: 999500, total: 1000000 },
          ],
        },
        {
          kind: 'library', name: 'database.ws_table2', database: 'dw_ods', table: 'ods_ext_retro_batch_std',
          rows: 1000000, columns: 28, skipped: 0,
          externalData: ['学信网', '字节17176'],
          bindings: { name: 'cust_name', certNo: 'cert_no' },
          checks: [
            { field: '姓名', column: 'cust_name', hitCount: 980, total: 1000 },
            { field: '身份证号', column: 'cert_no', hitCount: 1000, total: 1000 },
          ],
        },
      ],
      sampleSummary: { count: 2, rows: 1001000 },
      externalData: [
        { name: '朴道小额反欺诈', interfaceId: 'IF-0003', agency: '朴道', source: '朴道', unitPrice: 0.01, requiredParams: ['mobile', 'certNo'] },
        { name: '京东盘古分', interfaceId: 'IF-0012', agency: '京东', source: '京东', unitPrice: 0.15, requiredParams: ['mobile', 'certNo'] },
        { name: '度小满定制分', interfaceId: 'IF-0015', agency: '腾讯', source: '腾讯', unitPrice: 0.02, requiredParams: ['name', 'certNo'] },
        { name: '学信网', interfaceId: 'IF-0021', agency: '学信网', source: '学信网', unitPrice: 0.01, requiredParams: ['name', 'certNo'] },
        { name: '字节17176', interfaceId: 'IF-0022', agency: '字节', source: '字节', unitPrice: 0.02, requiredParams: ['name', 'certNo'] },
      ],
      approval: {
        workOrderNo: 'WO-OFF-20261208-001',
        status: '审批中',
        nodes: [
          { title: '工单信息与费用确认', role: '提交人', assignee: '赵敏', status: '完成', time: '2026-12-08 09:20:00', comment: '' },
          { title: '团队审批（费用审核）', role: '费用审核人', assignee: '王莉', status: '进行中', time: '', comment: '请快速推进。请快速推进。请快速推进' },
          { title: '邮件外发', role: '系统', assignee: '系统自动处理', status: '待审批', time: '', comment: '' },
        ],
        email: {
          contacts: ['pd_003@pd.com', '123@pd.com'],
          cc: 'pd-risk@pd.com',
          path: '/data/external_backtrack/BACK20261208001/',
          subject: '【外数离线回溯】WO-OFF-20261208-001 样本外发确认',
          body: '您好，\n本次外数离线回溯外发文件已保存至整体路径：/data/external_backtrack/BACK20261208001/\n\n关联外数：朴道小额反欺诈、京东盘古分、度小满定制分、学信网、字节17176\n样本数：2 个；外发有效样本量合计：1,001,000 条\n\n样本数据 database.ws_table1：外发有效样本量 1,000,000 条，关联外数 朴道小额反欺诈、京东盘古分、度小满定制分。\n样本数据 database.ws_table2：外发有效样本量 1,000 条，关联外数 学信网、字节17176。\n\n请按上述外数与有效样本量进行回溯处理。',
        },
        samples: [
          { name: 'database.ws_table1', externalData: '朴道小额反欺诈、京东盘古分、度小满定制分', agency: '百行', validRows: 1000000, totalRows: 1000000 },
          { name: 'database.ws_table2', externalData: '学信网、字节17176', agency: '百行', validRows: 1000, totalRows: 1000000 },
        ],
        fees: [
          { sampleName: 'database.ws_table1', externalData: '朴道小额反欺诈', source: '朴道', unitPrice: 0.01 },
          { sampleName: 'database.ws_table1', externalData: '京东盘古分', source: '京东', unitPrice: 0.15 },
          { sampleName: 'database.ws_table1', externalData: '度小满定制分', source: '腾讯', unitPrice: 0.02 },
          { sampleName: 'database.ws_table2', externalData: '学信网', source: '学信网', unitPrice: 0.01 },
          { sampleName: 'database.ws_table2', externalData: '字节17176', source: '字节', unitPrice: 0.02 },
        ],
        storage: {
          samples: [
            { name: 'database.ws_table1', kind: '样本库表', rows: 1000000, columns: 29, status: '已外发' },
            { name: 'database.ws_table2', kind: '样本库表', rows: 1000000, columns: 28, status: '待外发' },
          ],
          externalData: [
            { name: '朴道小额反欺诈', source: '朴道', interfaceId: 'IF-0003', unitPrice: 0.01 },
            { name: '京东盘古分', source: '京东', interfaceId: 'IF-0012', unitPrice: 0.15 },
            { name: '度小满定制分', source: '腾讯', interfaceId: 'IF-0015', unitPrice: 0.02 },
            { name: '学信网', source: '学信网', interfaceId: 'IF-0021', unitPrice: 0.01 },
            { name: '字节17176', source: '字节', interfaceId: 'IF-0022', unitPrice: 0.02 },
          ],
          checks: [
            { item: '必填字段命中率', result: '通过', detail: '姓名 99.8% / 手机号 100% / 身份证号 99.95%' },
            { item: '样本外发行数', result: '通过', detail: '外发 1,001,000 行，与申请样本一致' },
            { item: '外数回落行数', result: '待检查', detail: 'table2 尚未执行外发，等待审批通过后校验' },
          ],
          files: [
            { name: 'BACK20261208001_外发回溯文件.zip', rows: 1000000, time: '2026-12-08 11:12:40', status: '已生成' },
          ],
        },
      },
    },
  },
  {
    id: 'SVC-DEMO-OFF-002',
    backid: 'BACK20261206002',
    name: '百行征信有限公司-外数离线回溯（已完成）',
    serviceType: '外数离线回溯申请',
    relatedProduct: ['百行-信用评分标准版'],
    relatedProductIds: ['IF-0002'],
    description: '信用评分历史回溯已完成外发与回落校验。',
    status: 'completed',
    currentStage: 'collection',
    creator: '陈昊',
    createdAt: '2026-12-06T02:40:00.000Z',
    completedAt: '2026-12-07T03:15:00.000Z',
    sampleCount: 50000,
    applyData: {
      agency: { id: 'AG-001', name: '百行征信有限公司', code: 'BH', licenseNo: 'JC证-JXKP-2023-0001' },
      samples: [{
        kind: 'upload', name: 'BH_RETRO_1206.csv', rows: 50000, columns: 6, skipped: 0,
        externalData: ['百行-信用评分标准版'],
        bindings: { mobile: 'mobile', certNo: 'cert_no' },
        checks: [
          { field: '手机号', column: 'mobile', hitCount: 50000, total: 50000 },
          { field: '身份证号', column: 'cert_no', hitCount: 49980, total: 50000 },
        ],
      }],
      sampleSummary: { count: 1, rows: 50000 },
      externalData: [{ name: '百行-信用评分标准版', interfaceId: 'IF-0002', agency: '百行', source: '百行', unitPrice: 0.02, requiredParams: ['mobile', 'certNo'] }],
      approval: {
        workOrderNo: 'WO-OFF-20261206-002',
        status: '已通过',
        nodes: [
          { title: '工单信息与费用确认', role: '提交人', assignee: '陈昊', status: '完成', time: '2026-12-06 10:40:00', comment: '' },
          { title: '团队审批（费用审核）', role: '费用审核人', assignee: '王莉', status: '完成', time: '2026-12-06 14:05:18', comment: '费用与样本量核对一致，同意外发' },
          { title: '邮件外发', role: '系统', assignee: '系统自动处理', status: '完成', time: '2026-12-07 11:15:00', comment: '' },
        ],
        email: {
          contacts: ['chenhao@pd.com'],
          cc: 'pd-risk@pd.com',
          path: '/data/external_backtrack/BACK20261206002/',
          subject: '【外数离线回溯】WO-OFF-20261206-002 样本外发确认',
          body: '您好，\n本次外数离线回溯外发文件已保存至整体路径：/data/external_backtrack/BACK20261206002/\n\n关联外数：百行-信用评分标准版\n样本数：1 个；外发有效样本量合计：49,980 条\n\n样本数据 BH_RETRO_1206.csv：外发有效样本量 49,980 条，关联外数 百行-信用评分标准版。\n\n请按上述外数与有效样本量进行回溯处理。',
        },
        samples: [
          { name: 'BH_RETRO_1206.csv', externalData: '百行-信用评分标准版', agency: '百行', validRows: 49980, totalRows: 50000 },
        ],
        fees: [
          { sampleName: 'BH_RETRO_1206.csv', externalData: '百行-信用评分标准版', source: '百行', unitPrice: 0.02 },
        ],
        storage: {
          samples: [{ name: 'BH_RETRO_1206.csv', kind: 'CSV', rows: 50000, columns: 6, status: '已落库' }],
          externalData: [{ name: '百行-信用评分标准版', source: '百行', interfaceId: 'IF-0002', unitPrice: 0.02 }],
          checks: [
            { item: '必填字段命中率', result: '通过', detail: '手机号 100% / 身份证号 99.96%' },
            { item: '样本外发行数', result: '通过', detail: '外发 50,000 行' },
            { item: '外数回落行数', result: '通过', detail: '回落 50,000 行，无差异' },
          ],
          files: [{ name: 'BACK20261206002_外发回溯文件.zip', rows: 50000, time: '2026-12-07 11:15:00', status: '已生成' }],
        },
      },
    },
  },
  {
    id: 'SVC-DEMO-ON-001',
    name: '钱塘征信有限公司-外数在线调用（执行中）',
    serviceType: '在线批量调用',
    relatedProduct: ['钱塘-企业征信画像'],
    relatedProductIds: ['IF-0007'],
    description: '企业征信画像在线调用，按企业名称与证件号批量查询。',
    status: 'executing',
    currentStage: 'execution',
    creator: '孙浩',
    createdAt: '2026-12-08T01:10:00.000Z',
    completedAt: '',
    sampleCount: 80,
    applyData: {
      agency: { id: 'AG-003', name: '钱塘征信有限公司', code: 'QT', licenseNo: 'JC证-JXKP-2021-0018' },
      samples: [{
        kind: 'upload', name: 'QT_ONLINE_1208.csv', rows: 80, columns: 5, skipped: 0,
        externalData: ['钱塘-企业征信画像'],
        bindings: { name: 'cust_name', certNo: 'cert_no' },
        checks: [
          { field: '姓名', column: 'cust_name', hitCount: 78, total: 80 },
          { field: '身份证号', column: 'cert_no', hitCount: 80, total: 80 },
        ],
      }],
      sampleSummary: { count: 1, rows: 80 },
      externalData: [{ name: '钱塘-企业征信画像', interfaceId: 'IF-0007', agency: '钱塘征信有限公司', source: '钱塘', unitPrice: 0.01, requiredParams: ['name', 'certNo'] }],
    },
  },
]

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
     * 普通编辑不携带两个状态字段，新建可携带初始状态。
     */
    async saveProduct(payload: Partial<ArchiveProduct> & { id: string }, reason?: string) {
      const saved = await saveArchiveProduct(payload, reason)
      const idx = this.products.findIndex((p) => String(p.id) === String(saved.id))
      if (idx >= 0) this.products.splice(idx, 1, saved)
      else this.products.push(saved)
      return saved
    },
    /** 档案状态流转（业务事件写入 + 自动留痕） */
    async transitionProductStatus(id: string, to: ArchiveStatus, reason: string) {
      const saved = await transitionArchiveStatus(id, to, reason)
      const idx = this.products.findIndex((p) => String(p.id) === String(id))
      if (idx >= 0) this.products.splice(idx, 1, saved)
      return saved
    },
    /** 外数状态流转（外数接入事件写入） */
    async transitionExternalStatus(id: string, to: ExternalStatus, reason: string) {
      const saved = await transitionExternalStatus(id, to, reason)
      const idx = this.products.findIndex((p) => String(p.id) === String(id))
      if (idx >= 0) this.products.splice(idx, 1, saved)
      return saved
    },
    /**
     * 按技术档案齐备度校正档案状态（R123 / R129）
     * 供上游业务事件调用：落库映射保存后、接口/落库表配置变更后都走这一个入口，
     * 避免各页面自己拼「配齐了就置为已上线」这种重复规则。
     * @returns 发生流转时返回新产品，否则返回 undefined
     */
    async syncTechProfileStatus(id: string, reason: string) {
      const p = this.productById(id)
      if (!p) return undefined
      const target = await checkTechProfileComplete(p)
      if (!target || target === p.archiveStatus) return undefined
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
        const seed = (this.products || []).slice(0, 3).flatMap((p: any, idx: number) => {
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
          return configs.map((cfg, i) => {
            const itemCreatedAt = new Date(new Date(createdAt).getTime() - i * 6 * 60 * 60 * 1000).toISOString()
            const serviceName = `${p.name}-${cfg.label}`
            const backid = cfg.serviceType === '外数离线回溯申请'
              ? `BACK${itemCreatedAt.slice(0, 10).replace(/-/g, '')}${String(idx + 1).padStart(3, '0')}`
              : ''
            const completedAt = cfg.status === 'completed' ? new Date(now - (idx + 1) * 12 * 60 * 60 * 1000).toISOString() : ''
            // 离线回溯补齐审批流 mock（审批节点 / 费用快参考 / 邮件正文 / 落库校验），在线调用无审批流
            const applyData = cfg.serviceType === '外数离线回溯申请'
              ? buildOfflineApprovalSeed({
                  backid,
                  serviceName,
                  productName: p.name || `外数产品-${idx + 1}`,
                  productCode: String(p.productCode || p.id || ''),
                  interfaceNo: String(p.interfaceNo || ''),
                  cooperationOrg: String(p.cooperationOrg || ''),
                  supplier: String(p.supplier || ''),
                  unitPrice: Number(p.unitPrice || 0.01),
                  sampleRows: cfg.sampleCount,
                  status: cfg.status as 'approving' | 'completed',
                  creator: ['张三', '李四', '王五'][idx % 3] || '当前用户',
                  createdAt: itemCreatedAt,
                  completedAt,
                })
              : { sampleSummary: { count: 1, rows: cfg.sampleCount } }
            return {
              id: `SVC-${p.productCode || p.id || idx + 1}-${i}`,
              name: serviceName,
              serviceType: cfg.serviceType,
              backid,
              relatedProduct: p.name || `外数产品-${idx + 1}`,
              // 稳定锚点：展示名可能改，productCode/id/接口号才是与外数档案的关联键
              relatedProductId: String(p.productCode || p.id || ''),
              relatedProductIds: [p.id, p.productCode, p.interfaceNo].filter(Boolean).map(String),
              description: cfg.description,
              status: cfg.status,
              creator: ['张三', '李四', '王五'][idx % 3],
              createdAt: itemCreatedAt,
              completedAt,
              sampleCount: cfg.sampleCount,
              applyData,
            }
          })
        })
        this.services = [...readServiceOverlay(), ...demoServiceApplicationsMock.map((s) => ({ ...s })), ...seed]
      } catch (e: any) {
        this.error = e?.message ?? '获取服务列表失败'
      }
    },
    async createService(payload: { name: string; serviceType?: string; description?: string; relatedProduct?: string | string[]; relatedProductId?: string; relatedProductIds?: string[]; status?: string; sampleCount?: number; completedAt?: string; accompanyPlan?: any; workflow?: any; templateKey?: string; templateTitle?: string; applyData?: any; currentStage?: string; stages?: any[]; backid?: string }) {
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
        const now = new Date()
        const ymd = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`
        const backid = payload.backid || (payload.serviceType === '外数离线回溯申请'
          ? `BACK${ymd}${String(now.getTime() % 1000).padStart(3, '0')}`
          : '')
        const item = {
          id,
          backid,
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
