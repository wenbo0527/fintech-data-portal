/**
 * Skill 执行计划生成：把任务剧本展开为有序的 MCP 工具调用序列。
 *
 * 关键：执行计划不绕过 MCP Server 的认证、scope、dryRun 门禁——
 * 每个 PlannedStep 带上从注册中心查出的 requiredScopes / requiresDryRun，
 * 实际调用仍由 McpServer.handleToolCall 逐一校验。
 */
import type { CapabilityRegistry } from '@app/capability-registry'
import type { ExecutionPlan, PlannedStep, SkillManifest } from './types.js'
import { validateSkill } from './validate.js'
import type { KnowledgeRepository } from '@app/knowledge-server'

/** 递归插值 {{input.x}}；步骤输出引用保留到运行时解析 */
function interpolateArgs(value: unknown, input: Record<string, string>): unknown {
  if (typeof value === 'string') {
    return value.replace(/\{\{input\.([a-zA-Z0-9_]+)\}\}/g, (_, key: string) => input[key] ?? `{{input.${key}}}`)
  }
  if (Array.isArray(value)) return value.map(v => interpolateArgs(v, input))
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, interpolateArgs(v, input)]))
  }
  return value
}

export function buildExecutionPlan(
  skill: SkillManifest,
  registry: CapabilityRegistry,
  input: Record<string, string>,
  knowledge?: KnowledgeRepository
): { ok: true; plan: ExecutionPlan } | { ok: false; issues: string[] } {
  // 构建执行计划前必须校验通过（未发布 Skill 不生成计划）
  if (skill.status !== 'published') {
    return { ok: false, issues: ['Skill 未发布，不可生成执行计划'] }
  }
  const validation = validateSkill(skill, registry, knowledge)
  if (!validation.valid) {
    return { ok: false, issues: validation.issues.map(i => `${i.code}: ${i.message}`) }
  }

  const steps: PlannedStep[] = skill.steps.map((step, index) => {
    const capability = registry.get(step.tool)
    return {
      seq: index + 1,
      stepId: step.id,
      tool: step.tool,
      description: step.description,
      args: interpolateArgs(step.args, input) as Record<string, unknown>,
      captures: step.captures,
      continueOnError: step.continueOnError,
      requiresDryRun: capability.dryRun,
      requiredScopes: [...capability.requiredScopes]
    }
  })

  return {
    ok: true,
    plan: {
      skillId: skill.id,
      version: skill.version,
      input,
      steps,
      knowledgeRefs: [...skill.knowledgeRefs],
      outputTemplate: skill.outputTemplate,
      containsWriteOperation: steps.some(s => {
        const capability = registry.get(s.tool)
        return capability.audit === 'write'
      })
    }
  }
}
