/**
 * 血缘展示统一入口（Demo · 纯前端）
 *
 * 权威边：TableCatalogStore 的 upstream/downstream（与搜索、生命周期、下线检查同源）。
 * 字段级打标：FieldLinkStore 仅作为字段元数据补充，不再单独维护一套血缘图。
 * 旧 lineage-data.ts 的静态边退化为节点样式/文案工具，不再作为取数源。
 */
import { TableCatalogStore } from '@/mock-dca/shared/table-catalog-store'
import { FieldLinkStore } from '@/mock-dca/shared/lineage'
import type { DataLineage } from '@/mock-dca/shared/lineage-data'

export interface LineageSourceInfo {
  source: string
  target: string
  relationFields: string[]
  updateFrequency: string
  lastExecuted: string
}

/** 从权威表目录派生 X6 血缘图所需的 DataLineage[] */
export function getUnifiedLineageConfig(): DataLineage[] {
  const tables = TableCatalogStore.all()
  const byName = new Map(tables.map(t => [t.name, t]))
  const edges: DataLineage[] = []

  tables.forEach(table => {
    table.upstream.forEach(sourceName => {
      const source = byName.get(sourceName)
      edges.push({
        id: `lineage-${sourceName}-${table.name}`,
        sourceTable: sourceName,
        targetTable: table.name,
        relationFields: source?.fields.filter(f => f.isPrimaryKey).map(f => f.name).slice(0, 3) || [],
        relationType: 'one_to_many',
        dataFlow: 'downstream',
        transformationLogic: `由 ${source?.cnName || sourceName} 加工生成 ${table.cnName}（权威目录表级边）`,
        dependencies: [sourceName],
        updateFrequency: table.updateFrequency || source?.updateFrequency || 'T+1',
        lastExecuted: table.onTime || ''
      })
    })
  })
  return edges
}

/** 字段级打标补充（合规/标准），只用于详情展示，不参与边的生成 */
export function getFieldLinksForTable(tableName: string) {
  return FieldLinkStore.byTable(tableName)
}

/** 血缘边统计口径：与元数据首页统计卡一致 */
export function lineageStats() {
  return {
    edges: getUnifiedLineageConfig().length,
    tables: TableCatalogStore.all().filter(t => t.upstream.length || t.downstream.length).length
  }
}
