import type { CaseScore, GoldenCase, QualityMetrics } from './types.js'
import type { EvalObservation } from './types.js'

function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0
  const sorted = [...values].sort((a, b) => a - b)
  const index = Math.min(sorted.length - 1, Math.ceil(sorted.length * p) - 1)
  return sorted[index] ?? 0
}

function rate(predicate: (score: CaseScore) => boolean, scores: readonly CaseScore[]): number {
  if (scores.length === 0) return 0
  return scores.filter(predicate).length / scores.length
}

/** 聚合质量指标：工具选择 / 参数 / 任务成功率 + P95 延迟 + 场景分布 */
export function computeMetrics(
  scores: readonly CaseScore[],
  observations: readonly EvalObservation[],
  cases: readonly GoldenCase[]
): QualityMetrics {
  const caseMap = new Map(cases.map(c => [c.id, c]))

  const scenarioGroups = new Map<string, CaseScore[]>()
  for (const score of scores) {
    const scenario = caseMap.get(score.caseId)?.scenario ?? 'unknown'
    const group = scenarioGroups.get(scenario) ?? []
    group.push(score)
    scenarioGroups.set(scenario, group)
  }

  const byScenario: Record<string, { total: number; passRate: number }> = {}
  for (const [scenario, group] of scenarioGroups) {
    byScenario[scenario] = {
      total: group.length,
      passRate: rate(s => s.passed, group)
    }
  }

  return {
    total: scores.length,
    toolSelectionAccuracy: rate(s => s.toolSelection === 1, scores),
    paramAccuracy: scores.length > 0
      ? scores.reduce((sum, s) => sum + s.paramAccuracy, 0) / scores.length
      : 0,
    taskSuccessRate: rate(s => s.taskSuccess >= 0.8, scores),
    passRate: rate(s => s.passed, scores),
    p95LatencyMs: percentile(observations.map(o => o.latencyMs), 0.95),
    byScenario
  }
}

/** CI 门禁：blocking 用例全部通过才允许发布 */
export function checkGate(
  scores: readonly CaseScore[],
  cases: readonly GoldenCase[]
): { passed: boolean; failedCases: string[] } {
  const blockingIds = new Set(cases.filter(c => c.blocking).map(c => c.id))
  const failedCases = scores
    .filter(s => blockingIds.has(s.caseId) && !s.passed)
    .map(s => s.caseId)
  return { passed: failedCases.length === 0, failedCases }
}
