/**
 * ============================================================
 * dca 统一搜索实现（Demo · 纯前端 Mock）
 * ============================================================
 * 表侧结果唯一读 TableCatalogStore（发现域=已上线，审核中一并返回并带 status）；
 * 指标/业务概念/外数属专题过渡层，沿用各自 mock 源；
 * 治理对象（标准/质量/服务/权限/血缘）统一聚合到 governance 切片，可搜、可跳。
 * 返回形状与 search 页 performSearch 消费契约对齐。
 * ============================================================
 */
import { TableCatalogStore, type LogicalTable } from '@/mock-dca/shared/table-catalog-store'
import { BusinessConceptStore } from '@/mock-dca/shared/business-concept-store'
import { StandardStore } from '@/mock-dca/shared/standard-store'
import { PermissionStore } from '@/mock-dca/shared/permission-store'
import { normalizeStandardCode } from '@/mock-dca/shared/standard-code'
import { DataQualityAPI } from '@/mock-dca/api/dataQuality'
import { UnifiedMetricStore } from '@/mock-shared/unified-metric-store'
import { externalResources } from '@/mock-dca/external-resources'
import { buildRoutePath } from '@/composables/useCrossNav'
import { TableTagMappingStore } from '@/mock-shared/table-tag-mapping'

const mockDelay = <T>(data: T, ms = 120): Promise<T> =>
  new Promise(resolve => setTimeout(() => resolve(data), ms))

export interface SearchFilters {
  assetType?: 'asset' | 'resource'
  domain?: string
  storage?: string
  sensitivity?: string
}

/** 治理对象统一结果形状（标准 / 质量 / 服务 / 权限 / 血缘） */
export interface GovernanceItem {
  type: 'standard' | 'quality' | 'service' | 'permission' | 'lineage'
  typeLabel: string
  id: string
  title: string
  subtitle: string
  desc: string
  meta: string[]
  to: string
}

/** LogicalTable → 搜索页卡片形状 */
function toCard(t: LogicalTable) {
  return {
    tableId: t.tableId,
    name: t.name,
    cnName: t.cnName,
    description: t.description,
    owner: t.owner,
    updateTime: t.onTime || '',
    domain: t.domain,
    tags: t.tags,
    tagChips: TableTagMappingStore.toSearchCardTags(t),
    heat: t.heat,
    qualityScore: t.qualityScore,
    assetType: t.assetType,
    layer: t.layer,
    storage: t.storage,
    sourceSystem: t.sourceSystem,
    sourceType: t.storage.toLowerCase(),
    dbType: t.storage,
    sensitivity: t.sensitivity,
    status: t.status
  }
}

export const searchApi = {
  async search(keyword: string, filters: SearchFilters = {}) {
    const kw = (keyword || '').trim()
    const lower = kw.toLowerCase()
    const normKw = normalizeStandardCode(kw)
    const match = (...values: Array<string | undefined>) =>
      values.some(v => String(v || '').toLowerCase().includes(lower))

    // 1. 表（唯一事实源：已上线 + 审核中）
    let tables = TableCatalogStore.search(kw)
    if (filters.assetType) {tables = tables.filter(t => t.assetType === filters.assetType)}
    if (filters.domain) {tables = tables.filter(t => t.domain === filters.domain)}
    if (filters.storage) {tables = tables.filter(t => t.storage === filters.storage)}
    if (filters.sensitivity) {tables = tables.filter(t => t.sensitivity === filters.sensitivity)}

    // 2. 字段级检索
    const fields = kw ? TableCatalogStore.searchFields(kw).map(h => ({
      tableName: h.table.name,
      tableCnName: h.table.cnName,
      tableId: h.table.tableId,
      name: h.field.name,
      cnName: h.field.cnName || h.field.description,
      type: h.field.type,
      description: h.field.description,
      sensitivity: h.field.sensitivity,
      isPrimaryKey: h.field.isPrimaryKey || false,
      domain: h.table.domain
    })) : []

    // 3. 业务概念（域/实体/要素）—— 过渡期保留
    const matchedDomains = BusinessConceptStore.getDomains().filter(d =>
      match(d.name, d.description))
    const matchedEntities = BusinessConceptStore.getEntities().filter(e =>
      match(e.name, e.description))
    const matchedElements = BusinessConceptStore.getElements().filter(e =>
      match(e.name))

    // 4. 指标 —— 过渡期保留
    const matchedMetrics = lower ? UnifiedMetricStore.search(kw) : UnifiedMetricStore.all()

    // 5. 外部数据 —— 过渡期保留
    const matchedExternal = lower ? externalResources.filter(e =>
      match(e.dataName, e.supplier, e.interfaceId, e.dataType)) : externalResources

    // 6. 治理对象：标准 / 质量 / 服务 / 权限 / 血缘
    const governance: GovernanceItem[] = []

    StandardStore.getStandards()
      .filter(s => normalizeStandardCode(s.standardNo).includes(normKw) || match(s.cnName, s.name, s.domain))
      .forEach(s => governance.push({
        type: 'standard',
        typeLabel: '数据标准',
        id: normalizeStandardCode(s.standardNo),
        title: s.cnName || s.name,
        subtitle: normalizeStandardCode(s.standardNo),
        desc: `${s.domain || '未分域'} · ${s.status === 'effective' ? '生效' : s.status === 'draft' ? '草稿' : '废止'}`,
        meta: [`数据域 ${s.domain || '—'}`, `标准编号 ${normalizeStandardCode(s.standardNo)}`],
        to: buildRoutePath('management:data-standard', {
          context: { focus: normalizeStandardCode(s.standardNo) }
        })
      }))

    const qualityRes = await DataQualityAPI.getTasks({ page: 1, pageSize: 100, name: kw })
    const qualityTasks = qualityRes.data?.list || []
    qualityTasks
      .filter(t => match(t.name, t.id, t.source.datasourceName))
      .forEach(t => governance.push({
        type: 'quality',
        typeLabel: '质量任务',
        id: t.id,
        title: t.name,
        subtitle: t.id,
        desc: `${t.rules[0]?.type || '规则校验'} · ${t.status === 'active' ? '启用' : '停用'}`,
        meta: [`数据源 ${t.source.datasourceName || '—'}`, `状态 ${t.status || '—'}`],
        to: buildRoutePath('management:quality-task', { context: { focus: t.id } })
      }))

    TableCatalogStore.all().forEach(table => {
      table.services.forEach(service => {
        if (!match(service.name, service.endpoint, service.kind, table.name, table.cnName)) {return}
        governance.push({
          type: 'service',
          typeLabel: '数据服务',
          id: service.id,
          title: service.name,
          subtitle: service.endpoint,
          desc: `${service.kind} · ${service.status === 'online' ? '已上线' : '已下线'} · ${table.cnName}`,
          meta: [`所属表 ${table.name}`, `状态 ${service.status}`],
          to: buildRoutePath('management:service', { context: { focus: service.id } })
        })
      })
      table.upstream.forEach(source => {
        if (!match(source, table.name, table.cnName)) {return}
        governance.push({
          type: 'lineage',
          typeLabel: '表血缘',
          id: `${source}->${table.name}`,
          title: `${source} → ${table.name}`,
          subtitle: '上游依赖边',
          desc: `${table.cnName} 的上游血缘，来自权威表目录`,
          meta: [`上游 ${source}`, `下游 ${table.name}`],
          to: buildRoutePath('discovery:lineage', {
            context: { from: source, to: table.name }
          })
        })
      })
    })

    PermissionStore.all()
      .filter(a => match(a.id, a.applicant, a.tableName, a.tableCnName))
      .forEach(a => governance.push({
        type: 'permission',
        typeLabel: '权限申请',
        id: a.id,
        title: `${a.tableCnName || a.tableName} · ${a.applicant}`,
        subtitle: a.id,
        desc: `申请 ${a.scope === 'write' ? '读写' : '只读'} 权限，用于${a.purpose || '业务用途'}`,
        meta: [`状态 ${a.status}`, `数据表 ${a.tableName}`],
        to: buildRoutePath('management:permission-management', { context: { focus: a.id } })
      }))

    const tablesOut = tables.map(toCard)
    const metricsOut = matchedMetrics.map(m => UnifiedMetricStore.toSearchMetric(m))

    return mockDelay({
      data: {
        tables: tablesOut,
        fields,
        metrics: metricsOut,
        tags: [],
        concepts: { domains: matchedDomains, entities: matchedEntities, elements: matchedElements },
        external: matchedExternal,
        governance,
        dashboards: [],
        total: tablesOut.length + fields.length + metricsOut.length + matchedDomains.length +
          matchedEntities.length + matchedElements.length + matchedExternal.length + governance.length
      }
    })
  }
}
