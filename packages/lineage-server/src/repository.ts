import {
  tableLineageEdgeSchema, columnLineageEdgeSchema, tableMetadataSchema,
  lineageQuerySchema, parseAsset
} from './types.js'
import type {
  TableLineageEdge, ColumnLineageEdge, TableMetadata,
  LineageNode, ImpactResult, LineageQuery
} from './types.js'

/**
 * 血缘仓库：表级 + 字段级，支持多度上下游追踪与递归影响分析。
 * 数据源来自数字社区 UI 已有的 mock（lineage-data.ts / column-lineage.ts / table-catalog-store.ts），
 * 服务端化后供 MCP 的 get_lineage 工具与 lineage:// 资源读取使用。
 */
export class LineageRepository {
  private readonly tableEdges: TableLineageEdge[]
  private readonly columnEdges: ColumnLineageEdge[]
  private readonly tables: Map<string, TableMetadata>

  constructor(
    tableEdges: readonly TableLineageEdge[] = [],
    columnEdges: readonly ColumnLineageEdge[] = [],
    tables: readonly TableMetadata[] = []
  ) {
    this.columnEdges = columnEdges.map(e => columnLineageEdgeSchema.parse(e))
    // 表级与字段级血缘在 UI 里是两份独立 mock：字段边隐含了表边（如 apply_amt → total_credit）。
    // 这里自动派生并去重，保证表级多度追踪不会漏掉只存在于字段级的关系。
    const derived = this.deriveTableEdges(this.columnEdges, tableEdges)
    this.tableEdges = [...tableEdges, ...derived].map(e => tableLineageEdgeSchema.parse(e))
    this.tables = new Map(tables.map(t => {
      const parsed = tableMetadataSchema.parse(t)
      return [parsed.name, parsed]
    }))
  }

  private deriveTableEdges(
    columnEdges: readonly ColumnLineageEdge[],
    existing: readonly TableLineageEdge[]
  ): TableLineageEdge[] {
    const seen = new Set(existing.map(e => `${e.sourceTable}->${e.targetTable}`))
    const result: TableLineageEdge[] = []
    for (const edge of columnEdges) {
      if (edge.sourceTable === edge.targetTable) continue // 自环不产生新表边
      const key = `${edge.sourceTable}->${edge.targetTable}`
      if (seen.has(key)) continue
      seen.add(key)
      result.push({
        id: `derived-${edge.id}`,
        sourceTable: edge.sourceTable,
        targetTable: edge.targetTable,
        relationFields: [edge.sourceColumn, edge.targetColumn],
        relationType: 'one_to_one',
        transformationLogic: `字段级血缘派生: ${edge.transform}`,
        dependencies: [],
        updateFrequency: '未知'
      })
    }
    return result
  }

  stats() {
    const tableNames = new Set<string>()
    for (const e of this.tableEdges) { tableNames.add(e.sourceTable); tableNames.add(e.targetTable) }
    return {
      tableEdges: this.tableEdges.length,
      derivedTableEdges: this.tableEdges.filter(e => e.id.startsWith('derived-')).length,
      columnEdges: this.columnEdges.length,
      tables: tableNames.size,
      directColumns: this.columnEdges.filter(e => e.isDirect).length,
      derivedColumns: this.columnEdges.filter(e => !e.isDirect).length
    }
  }

  getTable(name: string): TableMetadata | undefined {
    return this.tables.get(name)
  }

  listTables(): readonly TableMetadata[] {
    return [...this.tables.values()]
  }

  /** 表级上游（source ← target 方向） */
  tableUpstream(table: string, depth = 2): LineageNode[] {
    return this.walk('upstream', { table }, depth, 'table')
  }

  /** 表级下游 */
  tableDownstream(table: string, depth = 2): LineageNode[] {
    return this.walk('downstream', { table }, depth, 'table')
  }

  /** 字段级上游 */
  columnUpstream(table: string, column: string, depth = 2): LineageNode[] {
    return this.walk('upstream', { table, column }, depth, 'column')
  }

  /** 字段级下游 */
  columnDownstream(table: string, column: string, depth = 2): LineageNode[] {
    return this.walk('downstream', { table, column }, depth, 'column')
  }

  /** 递归影响分析（字段级，带环路检测） */
  impact(table: string, column?: string): ImpactResult {
    const source = { table, column }
    const cycles: string[] = []
    const visited = new Set<string>([this.key(table, column)])

    const traverse = (t: string, c: string | undefined, depth: number, acc: LineageNode[]) => {
      const next = this.neighbors('downstream', t, c, c ? 'column' : 'table')
      for (const edge of next) {
        const key = this.key(edge.table, edge.column)
        if (visited.has(key)) {
          cycles.push(key)
          continue
        }
        visited.add(key)
        acc.push({ ...edge, depth })
        traverse(edge.table, edge.column, depth + 1, acc)
      }
    }

    const nodes: LineageNode[] = []
    traverse(table, column, 1, nodes)
    return { source, totalAffected: nodes.length, nodes, cycles: [...new Set(cycles)] }
  }

  /** 统一查询入口（get_lineage 工具调用） */
  query(input: LineageQuery): { nodes: LineageNode[]; impact?: ImpactResult } {
    const q = lineageQuerySchema.parse(input)
    const { table, column } = parseAsset(q.asset)
    const granularity = column ? 'column' : 'table'

    if (q.direction === 'impact') {
      return { nodes: [], impact: this.impact(table, column) }
    }
    return { nodes: this.walk(q.direction, { table, column }, q.depth, granularity) }
  }

  /** 生成 lineage:// 资源内容（供 ResourceReader 读取） */
  readResource(uri: string): { uri: string; table?: string; column?: string; upstream: LineageNode[]; downstream: LineageNode[]; metadata?: TableMetadata; note?: string } {
    const asset = uri.replace(/^lineage:\/\//, '')
    if (!asset) throw new Error(`非法 lineage URI: ${uri}`)
    const { table, column } = parseAsset(asset)

    return {
      uri,
      table,
      column,
      upstream: column ? this.columnUpstream(table, column, 3) : this.tableUpstream(table, 3),
      downstream: column ? this.columnDownstream(table, column, 3) : this.tableDownstream(table, 3),
      metadata: this.getTable(table),
      note: this.getTable(table) ? undefined : '该表未在元数据目录中登记（血缘边仍可追溯）'
    }
  }

  private key(table: string, column?: string): string {
    return column ? `${table}.${column}` : `table:${table}`
  }

  /** 广度优先的 N 度邻居遍历 */
  private walk(
    direction: 'upstream' | 'downstream',
    from: { table: string; column?: string },
    depth: number,
    granularity: 'table' | 'column'
  ): LineageNode[] {
    const result: LineageNode[] = []
    const visited = new Set<string>([this.key(from.table, from.column)])
    let frontier: Array<{ table: string; column?: string; depth: number }> = [{ ...from, depth: 1 }]

    while (frontier.length > 0 && result.length < 100) {
      const next: typeof frontier = []
      for (const node of frontier) {
        if (node.depth > depth) continue
        for (const neighbor of this.neighbors(direction, node.table, node.column, granularity)) {
          const key = this.key(neighbor.table, neighbor.column)
          if (visited.has(key)) continue
          visited.add(key)
          result.push({ ...neighbor, depth: node.depth })
          next.push({ table: neighbor.table, column: neighbor.column, depth: node.depth + 1 })
        }
      }
      frontier = next
    }
    return result
  }

  /** 取一跳邻居（上游 = 指向当前节点的边；下游 = 从当前节点出发的边） */
  private neighbors(
    direction: 'upstream' | 'downstream',
    table: string,
    column: string | undefined,
    granularity: 'table' | 'column'
  ): LineageNode[] {
    if (granularity === 'column' && column) {
      return this.columnEdges
        .filter(e => direction === 'downstream'
          ? (e.sourceTable === table && e.sourceColumn === column)
          : (e.targetTable === table && e.targetColumn === column))
        .map(e => ({
          table: direction === 'downstream' ? e.targetTable : e.sourceTable,
          column: direction === 'downstream' ? e.targetColumn : e.sourceColumn,
          depth: 1,
          transform: e.transform,
          evidence: e.evidence,
          isDirect: e.isDirect
        }))
    }
    return this.tableEdges
      .filter(e => direction === 'downstream' ? e.sourceTable === table : e.targetTable === table)
      .map(e => ({
        table: direction === 'downstream' ? e.targetTable : e.sourceTable,
        depth: 1,
        transform: e.transformationLogic,
        evidence: e.relationFields.join(', '),
        isDirect: true
      }))
  }
}
