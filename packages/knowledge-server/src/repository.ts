import { knowledgeEntrySchema } from './types.js'
import type { KnowledgeChangeRecord, KnowledgeEntry, KnowledgeInput, KnowledgeStatus } from './types.js'

export class KnowledgeError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'KnowledgeError'
  }
}

/**
 * 知识仓库：版本化 + 审核流 + 变更审计。
 * 知识修改不直接覆盖，而是产生新版本草稿，审核通过后发布。
 */
export class KnowledgeRepository {
  private readonly current = new Map<string, KnowledgeEntry>()
  private readonly history = new Map<string, KnowledgeEntry[]>()
  private readonly changes: KnowledgeChangeRecord[] = []

  constructor(seed: readonly KnowledgeInput[] = []) {
    for (const input of seed) {
      const parsed = knowledgeEntrySchema.parse(input)
      this.current.set(parsed.id, parsed)
      this.history.set(parsed.id, [parsed])
    }
  }

  get(id: string): KnowledgeEntry | undefined {
    return this.current.get(id)
  }

  version(id: string, version: string): KnowledgeEntry | undefined {
    return this.history.get(id)?.find(e => e.version === version)
  }

  historyOf(id: string): readonly KnowledgeEntry[] {
    return this.history.get(id) ?? []
  }

  list(status?: KnowledgeStatus): readonly KnowledgeEntry[] {
    const all = [...this.current.values()]
    return status ? all.filter(e => e.status === status) : all
  }

  /** 创建或更新知识：产生新版本草稿，不直接改已发布内容 */
  upsert(input: KnowledgeInput, operator: string): KnowledgeEntry {
    const existing = this.current.get(input.id)
    const parsed = knowledgeEntrySchema.parse({
      ...input,
      status: input.status ?? 'draft',
      createdAt: input.createdAt ?? Date.now(),
      updatedAt: Date.now()
    })

    if (existing) {
      if (parsed.version === existing.version) {
        throw new KnowledgeError(`版本未变更: ${input.id}@${parsed.version}`)
      }
      this.changes.push({
        entryId: input.id,
        fromVersion: existing.version,
        toVersion: parsed.version,
        action: 'update',
        operator,
        at: Date.now()
      })
    } else {
      this.changes.push({
        entryId: input.id,
        fromVersion: '0.0.0',
        toVersion: parsed.version,
        action: 'create',
        operator,
        at: Date.now()
      })
    }

    this.current.set(input.id, parsed)
    const versions = this.history.get(input.id) ?? []
    versions.push(parsed)
    this.history.set(input.id, versions)
    return parsed
  }

  /** 审核：draft/pending → published 或 rejection 回 draft */
  review(id: string, decision: 'approve' | 'reject', reviewer: string, note?: string): KnowledgeEntry {
    const entry = this.current.get(id)
    if (!entry) throw new KnowledgeError(`知识不存在: ${id}`)
    if (entry.status === 'published' || entry.status === 'archived') {
      throw new KnowledgeError(`已${entry.status === 'published' ? '发布' : '归档'}的知识不可重复审核: ${id}`)
    }

    const next: KnowledgeEntry = decision === 'approve'
      ? { ...entry, status: 'published', reviewedBy: reviewer, reviewedAt: Date.now(), updatedAt: Date.now() }
      : { ...entry, status: 'draft', updatedAt: Date.now() }

    // 审核不新增版本，只改状态与审核元数据
    const versions = this.history.get(id) ?? []
    versions[versions.length - 1] = next
    this.history.set(id, versions)
    this.current.set(id, next)
    this.changes.push({
      entryId: id,
      fromVersion: entry.version,
      toVersion: entry.version,
      action: decision === 'approve' ? 'publish' : 'review',
      operator: reviewer,
      at: Date.now(),
      note
    })
    return next
  }

  /** 归档：废弃而非删除，必须指定替代知识 */
  archive(id: string, replacement: string, operator: string): KnowledgeEntry {
    const entry = this.current.get(id)
    if (!entry) throw new KnowledgeError(`知识不存在: ${id}`)
    if (replacement === id) throw new KnowledgeError('替代知识不能是自己')

    const next: KnowledgeEntry = { ...entry, status: 'archived', replacement, updatedAt: Date.now() }
    this.current.set(id, next)
    const versions = this.history.get(id) ?? []
    versions[versions.length - 1] = next
    this.history.set(id, versions)
    this.changes.push({
      entryId: id,
      fromVersion: entry.version,
      toVersion: entry.version,
      action: 'archive',
      operator,
      at: Date.now(),
      note: `替代: ${replacement}`
    })
    return next
  }

  auditLog(): readonly KnowledgeChangeRecord[] {
    return [...this.changes]
  }
}
