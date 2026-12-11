/**
 * 指标统一事实源（第一阶段：读路径归一）
 *
 * 权威定义来自 metrics-center；旧 listing-store 作为补充来源保留，
 * 通过 alias 与旧编码兼容各页面的历史深链。旧导出全部不动，页面按需切换。
 */
import { MetricsCenterStore } from '../metrics-center/store'
import type { MetricItem as CenterMetric } from '../metrics-center/types'
import { mockMetrics, type MockMetric } from '../listing-store'
import { FavoriteStore } from './favorite-store'
import {
  MetricType, RegulatoryCategory, REGULATORY_CATEGORY_LABELS,
  type MetricItem as LegacyMetricItem
} from '@/types-dca/metrics'

export type UnifiedMetricStatus = 'active' | 'inactive'
export type ShelfStatus = 'active' | 'onShelf' | 'offShelf'

export interface UnifiedMetric {
  id: string
  code: string
  aliases: string[]
  name: string
  type: 'business' | 'regulatory'
  domain: string
  scenario: string
  category: string
  description: string
  rawDefinition: string
  owner: string
  technicalOwner: string
  resultTable: string
  queryCode: string
  status: UnifiedMetricStatus
  shelfStatus: ShelfStatus
  calculationFrequency: string
  version: string
  updateTime: string
  source: 'center' | 'listing'
  reportName: string
}

const ALIASES: Record<string, string[]> = {
  CREDIT_PASS_RATE: ['A00043'],
  DAU: ['USER_001'],
  CAR: ['REG_001']
}

const stripHtml = (html: string) =>
  String(html || '')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim()

const freqLabel = (freq: string) => ({
  realtime: '实时', 'T+1': 'T+1', 'T+2': 'T+2', weekly: '周更新', monthly: '月更新'
} as Record<string, string>)[freq] || freq || '—'

function fromCenter (m: CenterMetric): UnifiedMetric {
  return {
    id: m.id,
    code: m.code,
    aliases: ALIASES[m.code] || [],
    name: m.name,
    type: m.type,
    domain: m.domain,
    scenario: m.scenario,
    category: m.scenario || m.domain,
    description: stripHtml(m.businessDefinition),
    rawDefinition: m.businessDefinition,
    owner: m.businessOwner || m.technicalOwner,
    technicalOwner: m.technicalOwner,
    resultTable: m.resultTable,
    queryCode: m.queryCode,
    status: m.status,
    shelfStatus: m.status === 'active' ? 'onShelf' : 'offShelf',
    calculationFrequency: freqLabel(m.calculationFrequency),
    version: String(m.version ?? 1),
    updateTime: m.updatedAt,
    source: 'center',
    reportName: m.reportLocations?.[0]?.name || m.reportMounts?.[0]?.reportId || '—'
  }
}

function fromListing (m: MockMetric): UnifiedMetric {
  return {
    id: `listing-${m.metricCode}`,
    code: m.metricCode,
    aliases: [],
    name: m.metricName,
    type: 'business',
    domain: m.category,
    scenario: m.category,
    category: m.category,
    description: m.description,
    rawDefinition: m.description,
    owner: m.owner,
    technicalOwner: m.publisher,
    resultTable: '',
    queryCode: '',
    status: m.status === 'offShelf' ? 'inactive' : 'active',
    shelfStatus: m.status,
    calculationFrequency: '—',
    version: '1',
    updateTime: m.onShelfTime || m.registerTime,
    source: 'listing',
    reportName: '—'
  }
}

const CENTER_ITEMS = MetricsCenterStore.getAll().map(fromCenter)
const LISTING_ITEMS = mockMetrics.map(fromListing)
const ALL_ITEMS: UnifiedMetric[] = [
  ...CENTER_ITEMS,
  ...LISTING_ITEMS.filter(l => !CENTER_ITEMS.some(c => c.code === l.code || c.aliases.includes(l.code)))
]

function matches (m: UnifiedMetric, kw: string) {
  if (!kw) {return true}
  const lower = kw.trim().toLowerCase()
  return [m.name, m.code, ...m.aliases, m.domain, m.scenario, m.description]
    .some(v => String(v || '').toLowerCase().includes(lower))
}

export const UnifiedMetricStore = {
  all (): UnifiedMetric[] {return ALL_ITEMS.map(m => ({ ...m, aliases: [...m.aliases] }))},
  byId (id: string): UnifiedMetric | undefined {return ALL_ITEMS.find(m => m.id === id)},
  byCodeOrAlias (code: string): UnifiedMetric | undefined {
    return ALL_ITEMS.find(m => m.code === code || m.aliases.includes(code))
  },
  search (kw: string): UnifiedMetric[] {return ALL_ITEMS.filter(m => matches(m, kw))},

  /** 统一搜索页：沿用 MockMetric 字段，同时补 name/id 与统一状态 */
  toSearchMetric (m: UnifiedMetric): MockMetric & { name: string, id: string, unifiedStatus: UnifiedMetricStatus } {
    return {
      metricName: m.name,
      metricCode: m.code,
      category: m.category,
      systemId: m.domain === '监管域' ? 'risk' : 'core',
      clusterType: 'HIVE',
      owner: m.owner,
      registerTime: m.updateTime,
      status: m.shelfStatus,
      publisher: m.owner,
      description: m.description,
      name: m.name,
      id: m.code,
      unifiedStatus: m.status
    }
  },
  toSearchMetrics (): Array<MockMetric & { name: string, id: string, unifiedStatus: UnifiedMetricStatus }> {
    return ALL_ITEMS.map(m => UnifiedMetricStore.toSearchMetric(m))
  },

  /** 管理侧指标管理页 */
  toManagementItems () {
    return ALL_ITEMS.map(m => ({
      id: m.id,
      name: m.name,
      code: m.code,
      type: m.type === 'regulatory' ? MetricType.REGULATORY : MetricType.BUSINESS_CORE,
      category: m.category,
      businessDomain: m.domain,
      businessDefinition: m.description,
      owner: m.owner,
      businessOwner: m.owner,
      technicalOwner: m.technicalOwner,
      version: m.version,
      versionStatus: m.status,
      versionDescription: '统一指标事实源',
      useCase: m.description,
      statisticalPeriod: m.calculationFrequency,
      sourceTable: m.resultTable,
      processingLogic: m.queryCode,
      fieldDescription: '',
      reports: [{ name: m.reportName, url: '' }],
      storageLocation: m.resultTable,
      queryCode: m.queryCode,
      status: m.status,
      updateTime: m.updateTime,
      regulatoryCategory: m.type === 'regulatory'
        ? RegulatoryCategory.CBIRC_BANKING
        : undefined
    }))
  },

  /** 发现域指标字典页 */
  toDictItems () {
    return ALL_ITEMS.map(m => ({
      id: m.code,
      name: m.name,
      type: m.type === 'regulatory' ? 'regulatory' : 'business_core',
      regulatoryCategory: m.domain === '监管域' ? '银保监会' : '业务核心',
      reportName: m.reportName,
      businessDefinition: m.description,
      statisticalPeriod: m.calculationFrequency,
      businessOwner: m.owner,
      technicalOwner: m.technicalOwner,
      baseTable: m.resultTable || undefined
    }))
  },

  /** 消费侧 dataset 兼容形状（指标看板等按 用户/交易/风控/营销 分组） */
  toDatasetMetrics () {
    const domainOf = (m: UnifiedMetric) => {
      if (/日活|月活|活跃|留存|用户/.test(m.name)) {return '用户域'}
      if (/营销|渠道|获客|ROI|CAC/i.test(m.name)) {return '营销域'}
      if (/风控|风险|授信|不良|逾期|资本|流动性/.test(m.name)) {return '风控域'}
      if (/放款|余额|交易|GMV|转化/.test(m.name)) {return '交易域'}
      return m.domain || '业务域'
    }
    return ALL_ITEMS.map((m, idx) => ({
      code: m.code,
      name: m.name,
      layer: (m.type === 'regulatory' ? 'L3' : 'L2') as 'L1' | 'L2' | 'L3' | 'L4',
      type: /WITH|SELECT|AVG|COUNT|SUM/i.test(m.queryCode) ? 'derived' as const : 'atomic' as const,
      owner: m.owner,
      formula: m.queryCode || m.description,
      category: domainOf(m),
      domain: domainOf(m),
      unit: '—',
      updateFrequency: (m.calculationFrequency === 'T+1' ? 'daily'
        : m.calculationFrequency === 'T+2' ? 'daily'
          : m.calculationFrequency === 'weekly' ? 'weekly'
            : m.calculationFrequency === 'monthly' ? 'monthly'
              : m.calculationFrequency === 'realtime' ? 'realtime' : 'daily') as 'daily' | 'hourly' | 'realtime' | 'weekly' | 'monthly',
      tags: [m.scenario || '统一指标', ...(idx % 3 === 0 ? ['核心'] : [])],
      description: m.description
    }))
  },

  /** 旧 Mock API（metrics-map / unified-metrics / detail）兼容形状 */
  toLegacyApiMetrics (): Array<LegacyMetricItem & { status: UnifiedMetricStatus }> {
    return ALL_ITEMS.map(m => ({
      id: m.id,
      type: m.type === 'regulatory' ? MetricType.REGULATORY : MetricType.BUSINESS_CORE,
      name: m.name,
      code: m.code,
      category: m.category,
      businessDomain: m.domain,
      businessDefinition: `<p>${m.description}</p>`,
      useCase: m.description,
      statisticalPeriod: m.calculationFrequency,
      sourceTable: m.resultTable,
      processingLogic: m.queryCode,
      fieldDescription: '',
      reportInfo: m.reportName,
      reportName: m.reportName,
      storageLocation: m.resultTable,
      queryCode: m.queryCode,
      versions: [{ date: String(m.updateTime || '').slice(0, 10), description: '统一指标事实源' }],
      status: m.status,
      isFavorite: FavoriteStore.isFavorited(
        FavoriteStore.getCurrentUser(), 'metric', m.code
      ) || m.aliases.some(alias =>
        FavoriteStore.isFavorited(FavoriteStore.getCurrentUser(), 'metric', alias)
      ),
      owner: m.owner,
      businessOwner: m.owner,
      technicalOwner: m.technicalOwner,
      regulatoryCategory: m.type === 'regulatory'
        ? RegulatoryCategory.CBIRC_BANKING
        : undefined
    }))
  },

  /** 替代 mock/metrics.ts 的 /api/metrics/list 响应 */
  queryLegacy (params: {
    page?: string, pageSize?: string, name?: string, category?: string,
    businessDomain?: string, type?: string, regulatoryCategory?: string, reportName?: string,
    status?: string, isFavorite?: boolean
  }) {
    let list: Array<LegacyMetricItem & { status: UnifiedMetricStatus }> = UnifiedMetricStore.toLegacyApiMetrics()
    if (params.name) {list = list.filter(m => m.name.includes(params.name!))}
    if (params.category) {list = list.filter(m => m.category === params.category)}
    if (params.businessDomain) {list = list.filter(m => m.businessDomain === params.businessDomain)}
    if (params.type) {list = list.filter(m => m.type === params.type)}
    if (params.regulatoryCategory) {
      const byLabel = (Object.keys(REGULATORY_CATEGORY_LABELS) as Array<keyof typeof REGULATORY_CATEGORY_LABELS>)
        .find(k => REGULATORY_CATEGORY_LABELS[k] === params.regulatoryCategory)
      const category = byLabel || params.regulatoryCategory
      list = list.filter(m => m.regulatoryCategory === category)
    }
    if (params.reportName) {list = list.filter(m => m.reportName === params.reportName)}
    if (params.status) {list = list.filter(m => m.status === params.status)}
    if (params.isFavorite) {list = list.filter(m => m.isFavorite)}
    const page = Math.max(1, Number(params.page) || 1)
    const pageSize = Math.max(1, Number(params.pageSize) || 10)
    const start = (page - 1) * pageSize
    return {
      code: 200,
      message: 'success',
      data: { list: list.slice(start, start + pageSize), total: list.length }
    }
  }
}

export default UnifiedMetricStore
