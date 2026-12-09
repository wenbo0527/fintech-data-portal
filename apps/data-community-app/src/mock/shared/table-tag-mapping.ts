/**
 * 管理侧标签定义 ↔ 发现侧表标签映射
 *
 * 不修改 TableCatalogStore 的持久化结构，只做展示适配与显式绑定桥接。
 */
import { AssetTagStore } from './asset-tags'
import { TableCatalogStore, type LogicalTable } from './table-catalog-store'

export interface UnifiedTableTag {
  id: string
  name: string
  category: string
  color: string
  source: 'definition' | 'free' | 'binding'
  bindingId?: string
}

const RULES: Record<string, { keywords: string[], domains: string[] }> = {
  T001: { keywords: ['用户', '客户', '维度表', '主档'], domains: ['用户域', '客户域'] },
  T002: { keywords: ['征信', '外部'], domains: [] },
  T003: { keywords: ['交易', '授信', '合同', '放款', '明细', '流水'], domains: ['交易域', '信贷域'] },
  T004: { keywords: ['风控', '风险', '评分', '逾期'], domains: ['风控域'] },
  T005: { keywords: ['营销', '触达', '活动'], domains: ['营销域'] }
}

function inferDefinitions (table: LogicalTable): UnifiedTableTag[] {
  const text = [table.name, table.cnName, table.domain, ...table.tags].join(' ').toLowerCase()
  return AssetTagStore.definitions()
    .filter(tag => {
      const rule = RULES[tag.id]
      if (!rule) {return false}
      return rule.keywords.some(k => text.includes(k.toLowerCase())) ||
        rule.domains.some(d => d === table.domain)
    })
    .map(tag => ({
      id: tag.id,
      name: tag.name,
      category: tag.category,
      color: tag.color,
      source: 'definition' as const
    }))
}

function boundDefinitions (tableName: string): UnifiedTableTag[] {
  const defs = AssetTagStore.definitions()
  const out: UnifiedTableTag[] = []
  for (const b of AssetTagStore.bindings()) {
    if (b.resourceType !== 'table' || b.resourceId !== tableName) {continue}
    const def = defs.find(d => d.id === b.tagId)
    if (!def) {continue}
    out.push({
      id: def.id,
      name: def.name,
      category: def.category,
      color: def.color,
      source: 'binding',
      bindingId: b.id
    })
  }
  return out
}

export const TableTagMappingStore = {
  definitions (): UnifiedTableTag[] {
    return AssetTagStore.definitions().map(t => ({
      id: t.id, name: t.name, category: t.category, color: t.color, source: 'definition'
    }))
  },

  byTableName (tableName: string): UnifiedTableTag[] {
    const table = TableCatalogStore.byName(tableName)
    if (!table) {return []}
    const merged = new Map<string, UnifiedTableTag>()
    ;[...inferDefinitions(table), ...boundDefinitions(tableName)].forEach(t => {
      merged.set(t.id, t)
    })
    const knownNames = new Set([...merged.values()].map(t => t.name))
    table.tags
      .filter(tag => !tag.startsWith('产品:'))
      .forEach((tag, idx) => {
        const id = `free-${idx}-${tag}`
        if (!knownNames.has(tag)) {
          merged.set(id, { id, name: tag, category: '自由标签', color: 'gray', source: 'free' })
        }
      })
    return [...merged.values()]
  },

  toSearchCardTags (table: LogicalTable): Array<{ label: string, color: string }> {
    return TableTagMappingStore.byTableName(table.name)
      .slice(0, 3)
      .map((t: UnifiedTableTag) => ({ label: t.name, color: t.color }))
  },

  /** 显式绑定：同时写管理侧绑定表；未上线表可同步补自由标签，已上线表只走治理流程 */
  bindDefinitionToTable (tagId: string, tableName: string) {
    const def = AssetTagStore.definitions().find(d => d.id === tagId)
    const table = TableCatalogStore.byName(tableName)
    if (!def || !table) {return { ok: false, message: '标签或表不存在' }}
    const binding = AssetTagStore.apply(tagId, 'table', tableName, 'current-user', '当前用户', '发现侧表详情打标')
    if (table.status !== 'online' && !table.tags.includes(def.name)) {
      TableCatalogStore.updateMeta(table.tableId, { tags: [...table.tags, def.name] })
    }
    return { ok: true, binding, message: `已绑定「${def.name}」` }
  }
}

export default TableTagMappingStore
