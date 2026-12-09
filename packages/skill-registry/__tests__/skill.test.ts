import { describe, expect, it } from 'vitest'
import { CapabilityRegistry, exampleCapabilities } from '@app/capability-registry'
import { KnowledgeRepository, knowledgeSeed } from '@app/knowledge-server'
import { SkillRepository, SkillError } from '../src/repository.js'
import { skillManifestSchema } from '../src/types.js'
import { validateSkill } from '../src/validate.js'
import { buildExecutionPlan } from '../src/executor.js'
import { skillSeed } from '../src/seed.js'
import type { SkillInput } from '../src/types.js'

const registry = new CapabilityRegistry(exampleCapabilities)
const knowledge = new KnowledgeRepository(knowledgeSeed)

function skill(overrides: Partial<SkillInput> = {}): SkillInput {
  return {
    id: 'test-skill', name: '测试技能', description: '用于测试',
    triggers: ['测试'], version: '1.0.0', status: 'draft', owner: 'tester',
    category: 'analysis', allowedTools: ['get_metric_definition'],
    knowledgeRefs: [],
    inputs: [{ name: 'code', description: '指标编码', required: true }],
    steps: [{ id: 'lookup', tool: 'get_metric_definition', description: '查定义', args: { code: '{{input.code}}' }, captures: ['definition'] }],
    outputTemplate: '定义：{{steps.lookup.output.definition}}',
    source: 'manual', createdAt: Date.now(), updatedAt: Date.now(),
    ...overrides
  }
}

describe('Skill schema 与仓库', () => {
  it('拒绝白名单外的步骤工具', () => {
    expect(() => skillManifestSchema.parse(skill({
      steps: [{ id: 'bad', tool: 'unknown_tool', description: 'x', args: {}, captures: [] }]
    }))).toThrow(/白名单外/)
  })

  it('发布必须经过审核，归档必须声明替代', () => {
    expect(() => new SkillRepository([skill({ status: 'published' })])).toThrow()
    expect(() => new SkillRepository([skill({ status: 'archived' })])).toThrow()
  })

  it('修订产生新版本草稿，审核后发布', () => {
    const repo = new SkillRepository(skillSeed)
    const original = repo.get('metric-glossary-explain')!
    const updated = repo.upsert({ ...original, version: '1.1.0', status: 'draft', description: '更新描述' }, 'editor-a')
    expect(updated.status).toBe('draft')
    expect(repo.version('metric-glossary-explain', '1.0.0')).toBeDefined()
    expect(repo.historyOf('metric-glossary-explain').length).toBe(2)
    expect(() => repo.upsert({ ...original, version: '1.1.0' }, 'editor-b')).toThrow(SkillError)

    const published = repo.review('metric-glossary-explain', 'approve', 'reviewer-a')
    expect(published.status).toBe('published')
    expect(published.reviewedBy).toBe('reviewer-a')
  })

  it('归档保留替代 Skill 指向', () => {
    const repo = new SkillRepository(skillSeed)
    const archived = repo.archive('metric-glossary-explain', 'asset-discovery-brief')
    expect(archived.status).toBe('archived')
    expect(archived.replacement).toBe('asset-discovery-brief')
  })
})

describe('Skill 交叉校验', () => {
  it('种子中已发布的 Skill 全部校验通过', () => {
    const repo = new SkillRepository(skillSeed)
    for (const s of repo.list('published')) {
      const result = validateSkill(s, registry, knowledge)
      expect(result.valid, `${s.id}: ${result.issues.map(i => i.message).join('; ')}`).toBe(true)
    }
  })

  it('未注册工具被拦截', () => {
    const result = validateSkill(
      skillManifestSchema.parse(skill({ allowedTools: ['not_registered'], steps: [{ id: 'x', tool: 'not_registered', description: 'x', args: {}, captures: [] }] })),
      registry, knowledge
    )
    expect(result.valid).toBe(false)
    expect(result.issues.some(i => i.code === 'UNKNOWN_TOOL')).toBe(true)
  })

  it('未发布知识引用被拦截', () => {
    const result = validateSkill(skillManifestSchema.parse(skill({ knowledgeRefs: ['knowledge://kb-draft-only'] })), registry, knowledge)
    expect(result.issues.some(i => i.code === 'KNOWLEDGE_NOT_PUBLISHED')).toBe(true)
  })

  it('未声明输入与未知步骤引用被拦截', () => {
    const result = validateSkill(skillManifestSchema.parse(skill({
      steps: [{ id: 'lookup', tool: 'get_metric_definition', description: 'x', args: { code: '{{input.missing}}', other: '{{steps.ghost.output.x}}' }, captures: [] }]
    })), registry, knowledge)
    expect(result.issues.some(i => i.code === 'UNDECLARED_INPUT')).toBe(true)
    expect(result.issues.some(i => i.code === 'UNKNOWN_STEP_REF')).toBe(true)
  })

  it('写工具未声明 dryRun 时给出告警', () => {
    const ackSkill = skillManifestSchema.parse(skill({
      allowedTools: ['acknowledge_alert'],
      steps: [{ id: 'ack', tool: 'acknowledge_alert', description: 'x', args: {}, captures: [] }]
    }))
    const result = validateSkill(ackSkill, registry, knowledge)
    expect(result.issues.some(i => i.code === 'WRITE_WITHOUT_DRYRUN' && i.level === 'warning')).toBe(true)
  })
})

describe('执行计划编排', () => {
  it('未发布 Skill 不生成执行计划', () => {
    const repo = new SkillRepository(skillSeed)
    const result = buildExecutionPlan(repo.get('customer-risk-review')!, registry, { customerId: 'C1' }, knowledge)
    expect(result.ok).toBe(false)
  })

  it('已发布 Skill 展开为带 scope 与 dryRun 标记的调用序列', () => {
    const repo = new SkillRepository(skillSeed)
    const result = buildExecutionPlan(
      repo.get('metric-query-with-caliber')!, registry,
      { metricCode: 'overdue_rate', dateRange: '最近30天' }, knowledge
    )
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.plan.steps.length).toBe(2)
    expect(result.plan.steps[0]!.requiredScopes).toContain('metric:read')
    expect(result.plan.steps[1]!.requiresDryRun).toBe(true)
    expect(result.plan.steps[1]!.args).toMatchObject({ code: 'overdue_rate', dateRange: '最近30天', dryRun: true })
    expect(result.plan.containsWriteOperation).toBe(true)
  })

  it('输入插值保留未知占位符，交由运行时处理', () => {
    const repo = new SkillRepository(skillSeed)
    const result = buildExecutionPlan(repo.get('metric-glossary-explain')!, registry, {}, knowledge)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.plan.steps[0]!.args.code).toBe('{{input.metricCode}}')
  })
})
