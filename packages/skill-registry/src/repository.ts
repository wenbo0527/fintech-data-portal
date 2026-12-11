import { skillManifestSchema } from './types.js'
import type { SkillInput, SkillManifest, SkillStatus } from './types.js'

export class SkillError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'SkillError'
  }
}

/**
 * Skill 仓库：版本化 + 审核流 + 变更历史。
 * 与 KnowledgeRepository 同构——发布后修改产生新版本草稿，不直接覆盖。
 */
export class SkillRepository {
  private readonly current = new Map<string, SkillManifest>()
  private readonly history = new Map<string, SkillManifest[]>()

  constructor(seed: readonly SkillInput[] = []) {
    for (const input of seed) {
      const parsed = skillManifestSchema.parse(input)
      this.current.set(parsed.id, parsed)
      this.history.set(parsed.id, [parsed])
    }
  }

  get(id: string): SkillManifest | undefined {
    return this.current.get(id)
  }

  version(id: string, version: string): SkillManifest | undefined {
    return this.history.get(id)?.find(s => s.version === version)
  }

  historyOf(id: string): readonly SkillManifest[] {
    return this.history.get(id) ?? []
  }

  list(status?: SkillStatus): readonly SkillManifest[] {
    const all = [...this.current.values()]
    return status ? all.filter(s => s.status === status) : all
  }

  /** 创建或更新：产生新版本草稿 */
  upsert(input: SkillInput, operator: string): SkillManifest {
    const existing = this.current.get(input.id)
    const parsed = skillManifestSchema.parse({
      ...input,
      status: input.status ?? 'draft',
      createdAt: input.createdAt ?? Date.now(),
      updatedAt: Date.now()
    })

    if (existing && existing.version === parsed.version) {
      throw new SkillError(`版本未变更: ${input.id}@${parsed.version}`)
    }
    this.current.set(input.id, parsed)
    const versions = this.history.get(input.id) ?? []
    versions.push(parsed)
    this.history.set(input.id, versions)
    return parsed
  }

  review(id: string, decision: 'approve' | 'reject', reviewer: string): SkillManifest {
    const skill = this.current.get(id)
    if (!skill) throw new SkillError(`Skill 不存在: ${id}`)
    if (skill.status === 'published' || skill.status === 'archived') {
      throw new SkillError(`已${skill.status}的 Skill 不可重复审核: ${id}`)
    }

    const next: SkillManifest = decision === 'approve'
      ? { ...skill, status: 'published', reviewedBy: reviewer, reviewedAt: Date.now(), updatedAt: Date.now() }
      : { ...skill, status: 'draft', updatedAt: Date.now() }

    const versions = this.history.get(id) ?? []
    versions[versions.length - 1] = next
    this.history.set(id, versions)
    this.current.set(id, next)
    return next
  }

  archive(id: string, replacement: string): SkillManifest {
    const skill = this.current.get(id)
    if (!skill) throw new SkillError(`Skill 不存在: ${id}`)
    if (replacement === id) throw new SkillError('替代 Skill 不能是自己')

    const next: SkillManifest = { ...skill, status: 'archived', replacement, updatedAt: Date.now() }
    const versions = this.history.get(id) ?? []
    versions[versions.length - 1] = next
    this.history.set(id, versions)
    this.current.set(id, next)
    return next
  }
}
