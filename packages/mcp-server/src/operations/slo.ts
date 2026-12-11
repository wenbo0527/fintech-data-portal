/**
 * SLO 运营（P2）
 *
 * 基于质量看板快照持续检测 SLO 违规，产生告警与运营建议。
 * 与 evals/dashboard 联动：每次评估后调用 evaluateSlo 判断是否需要介入。
 */
import type { DashboardSnapshot } from '../evals/dashboard.js'

export interface SloTarget {
  name: string
  metric: 'toolSelectionAccuracy' | 'taskSuccessRate' | 'passRate' | 'p95LatencyMs'
  operator: 'gte' | 'lte'
  threshold: number
  /** 连续几个周期违规才告警，避免抖动 */
  consecutiveBreaches: number
}

export const DEFAULT_SLO_TARGETS: readonly SloTarget[] = [
  { name: '工具选择准确率', metric: 'toolSelectionAccuracy', operator: 'gte', threshold: 0.95, consecutiveBreaches: 2 },
  { name: '任务成功率', metric: 'taskSuccessRate', operator: 'gte', threshold: 0.90, consecutiveBreaches: 2 },
  { name: '整体通过率', metric: 'passRate', operator: 'gte', threshold: 0.85, consecutiveBreaches: 3 },
  { name: 'P95 延迟', metric: 'p95LatencyMs', operator: 'lte', threshold: 3000, consecutiveBreaches: 3 }
]

export interface SloAlert {
  target: string
  actual: number
  threshold: number
  message: string
  severity: 'warning' | 'critical'
}

function isBreach(actual: number, target: SloTarget): boolean {
  return target.operator === 'gte' ? actual < target.threshold : actual > target.threshold
}

/** 单周期 SLO 检测 */
export function detectSloViolations(
  snapshot: DashboardSnapshot,
  targets: readonly SloTarget[] = DEFAULT_SLO_TARGETS
): SloAlert[] {
  const alerts: SloAlert[] = []
  for (const target of targets) {
    const actual = target.metric === 'p95LatencyMs'
      ? snapshot.latency.p95
      : snapshot.metrics[target.metric]
    if (isBreach(actual, target)) {
      const deviation = target.operator === 'gte'
        ? ((target.threshold - actual) / target.threshold)
        : ((actual - target.threshold) / target.threshold)
      alerts.push({
        target: target.name,
        actual,
        threshold: target.threshold,
        message: `${target.name} 未达标：实际 ${actual.toFixed(3)}，目标 ${target.operator === 'gte' ? '>=' : '<='} ${target.threshold}`,
        severity: deviation > 0.2 ? 'critical' : 'warning'
      })
    }
  }
  return alerts
}

/** 连续周期检测：避免单次抖动触发告警 */
export function detectConsecutiveViolations(
  snapshots: readonly DashboardSnapshot[],
  targets: readonly SloTarget[] = DEFAULT_SLO_TARGETS
): SloAlert[] {
  if (snapshots.length === 0) return []
  const alerts: SloAlert[] = []

  for (const target of targets) {
    let streak = 0
    for (let i = snapshots.length - 1; i >= 0; i--) {
      const actual = target.metric === 'p95LatencyMs'
        ? snapshots[i]!.latency.p95
        : snapshots[i]!.metrics[target.metric]
      if (!isBreach(actual, target)) break
      streak++
    }
    if (streak >= target.consecutiveBreaches) {
      const latest = snapshots[snapshots.length - 1]!
      const actual = target.metric === 'p95LatencyMs'
        ? latest.latency.p95
        : latest.metrics[target.metric]
      alerts.push({
        target: target.name,
        actual,
        threshold: target.threshold,
        message: `${target.name} 连续 ${streak} 个周期未达标，需立即介入`,
        severity: 'critical'
      })
    }
  }
  return alerts
}

/** 运营建议：基于失败用例与延迟给出下一步动作 */
export function suggestActions(snapshot: DashboardSnapshot): string[] {
  const suggestions: string[] = []
  if (snapshot.topFailures.length > 0) {
    suggestions.push(`补齐 golden set 用例 ${snapshot.topFailures[0]!.caseId} 对应的元数据或工具描述`)
  }
  if (!snapshot.slo.toolSelectionMet) suggestions.push('检查工具 whenToUse / whenNotToUse 描述是否清晰')
  if (!snapshot.slo.taskSuccessMet) suggestions.push('检查 handler 返回事实是否充分，必要时接入 LLM-as-judge')
  if (snapshot.latency.p95 > 3000) suggestions.push('排查慢调用，考虑缓存语义上下文或增加超时保护')
  if (suggestions.length === 0) suggestions.push('SLO 全部达标，维持当前运营节奏')
  return suggestions
}
