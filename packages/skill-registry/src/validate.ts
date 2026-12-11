/**
 * Skill 交叉校验：Skill 层不能自成孤岛，必须对齐注册中心与知识层。
 *
 * 校验项：
 * - allowedTools 每个都必须在 capability-registry 中存在且为 active
 * - 步骤引用的工具必须在白名单内（schema 已校验，这里再做运行时防线）
 * - knowledgeRefs 格式合法，knowledge:// 引用必须存在且已发布
 * - 编排到写操作（audit=write）时必须包含 dryRun 步骤提示
 * - 输入模板 {{input.x}} 必须在 inputs 声明；步骤引用 {{steps.<id>...}} 必须存在
 */
import type { CapabilityRegistry } from '@app/capability-registry'
import type { KnowledgeRepository } from '@app/knowledge-server'
import type { SkillManifest, ValidationIssue, ValidationResult } from './types.js'

export function validateSkill(
  skill: SkillManifest,
  registry: CapabilityRegistry,
  knowledge?: KnowledgeRepository
): ValidationResult {
  const issues: ValidationIssue[] = []

  for (const tool of skill.allowedTools) {
    let capability
    try {
      capability = registry.get(tool)
    } catch {
      issues.push({ level: 'error', code: 'UNKNOWN_TOOL', message: `工具未在注册中心注册: ${tool}`, field: 'allowedTools' })
      continue
    }
    if (capability.audit === 'write' && !capability.dryRun) {
      issues.push({
        level: 'warning', code: 'WRITE_WITHOUT_DRYRUN',
        message: `写工具 ${tool} 未声明 dryRun 门禁，Skill 步骤应明确二次确认提示`, field: 'allowedTools'
      })
    }
  }

  const toolSet = new Set(skill.allowedTools)
  const stepIds = new Set<string>()
  for (const step of skill.steps) {
    if (!toolSet.has(step.tool)) {
      issues.push({ level: 'error', code: 'TOOL_NOT_ALLOWED', message: `步骤 ${step.id} 使用白名单外工具 ${step.tool}`, field: 'steps' })
    }
    stepIds.add(step.id)
  }

  for (const ref of skill.knowledgeRefs) {
    if (!/^(knowledge|faq|doc|metric|asset):\/\/[A-Za-z0-9_.-]+$/.test(ref)) {
      issues.push({ level: 'error', code: 'INVALID_KNOWLEDGE_REF', message: `知识引用格式非法: ${ref}`, field: 'knowledgeRefs' })
      continue
    }
    if (ref.startsWith('knowledge://') && knowledge) {
      const entry = knowledge.get(ref.slice('knowledge://'.length))
      if (!entry || entry.status !== 'published') {
        issues.push({ level: 'error', code: 'KNOWLEDGE_NOT_PUBLISHED', message: `引用的知识不存在或未发布: ${ref}`, field: 'knowledgeRefs' })
      }
    }
  }

  const declaredInputs = new Set(skill.inputs.map(i => i.name))
  const allTemplates = [
    ...skill.steps.flatMap(s => Object.values(s.args).map(v => typeof v === 'string' ? v : '')),
    skill.outputTemplate
  ].join('\n')

  for (const match of allTemplates.matchAll(/\{\{input\.([a-zA-Z0-9_]+)\}\}/g)) {
    if (!declaredInputs.has(match[1]!)) {
      issues.push({ level: 'error', code: 'UNDECLARED_INPUT', message: `引用了未声明的输入参数: ${match[1]}`, field: 'inputs' })
    }
  }
  for (const match of allTemplates.matchAll(/\{\{steps\.([a-zA-Z0-9_-]+)\./g)) {
    if (!stepIds.has(match[1]!)) {
      issues.push({ level: 'error', code: 'UNKNOWN_STEP_REF', message: `引用了不存在的步骤: ${match[1]}`, field: 'steps' })
    }
  }

  return {
    valid: !issues.some(i => i.level === 'error'),
    issues
  }
}
