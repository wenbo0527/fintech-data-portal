import type { ColumnMetadata, ColumnRepository } from './types.js'

/**
 * 列级元数据仓库：LLM 友好的列描述（同义词 / 脱敏样例 / join 提示 / 分级分类）。
 * 这是元数据维护体系在 MCP 侧的落点：字段语义在此维护，工具只引用。
 */
export class InMemoryColumnRepository implements ColumnRepository {
  private readonly columns = new Map<string, ColumnMetadata>()

  constructor(seed: readonly ColumnMetadata[] = []) {
    for (const item of seed) this.upsert(item)
  }

  private key(assetId: string, column: string): string {
    return `${assetId}.${column}`
  }

  upsert(item: ColumnMetadata): void {
    this.columns.set(this.key(item.assetId, item.column), item)
  }

  get(assetId: string, column: string): ColumnMetadata | undefined {
    return this.columns.get(this.key(assetId, column))
  }

  byAsset(assetId: string): readonly ColumnMetadata[] {
    return [...this.columns.values()].filter(c => c.assetId === assetId)
  }

  search(keyword: string): readonly ColumnMetadata[] {
    const kw = keyword.trim().toLowerCase()
    if (!kw) return []
    return [...this.columns.values()].filter(c =>
      c.column.toLowerCase().includes(kw) ||
      c.description.toLowerCase().includes(kw) ||
      c.synonyms.some(s => s.toLowerCase().includes(kw))
    )
  }
}

/**
 * 构建 LLM 上下文片段：列级元数据 + 信任边界包裹（不在 prompt 里塞整个数据字典）。
 * 敏感级别高的列只输出结构，不输出样例值。
 */
export function buildColumnContext(
  repo: ColumnRepository,
  assetId: string,
  options: { maxColumns?: number } = {}
): string {
  const max = options.maxColumns ?? 20
  const columns = repo.byAsset(assetId).slice(0, max)
  if (columns.length === 0) return ''

  return columns.map(c => {
    const samples = c.classification === 'public' || c.classification === 'internal'
      ? `样例：${c.sampleValues.slice(0, 2).join(' / ')}`
      : '样例：已脱敏（敏感字段不输出样例）'
    return [
      `- ${c.table}.${c.column} (${c.dataType}) ${c.description}`,
      `  同义词：${c.synonyms.join('、') || '无'}；${samples}`,
      `  分级：${c.classification}；Owner：${c.owner}`,
      c.joinHints.length ? `  关联提示：${c.joinHints.join('；')}` : ''
    ].filter(Boolean).join('\n')
  }).join('\n')
}
