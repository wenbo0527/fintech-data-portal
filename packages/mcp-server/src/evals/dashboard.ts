import type { EvalObservation, QualityMetrics } from './types.js'

/** 质量看板数据：从 evals 指标与线上 trace 聚合，供前端可视化消费 */
export interface DashboardSnapshot {
  generatedAt: number
  metrics: QualityMetrics
  /** 趋势（最近 N 次评估的通过率） */
  passRateTrend: number[]
  /** 失败用例 TOP（按失败次数） */
  topFailures: Array<{ caseId: string; failures: number }>
  /** 延迟分布 */
  latency: { p50: number; p95: number; p99: number; max: number }
  /** SLO 达成情况 */
  slo: {
    toolSelectionTarget: number
    toolSelectionActual: number
    toolSelectionMet: boolean
    taskSuccessTarget: number
    taskSuccessActual: number
    taskSuccessMet: boolean
  }
}

function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * p) - 1)] ?? 0
}

/** 默认 SLO：工具选择 95%，任务成功 90% */
export function buildDashboard(
  metrics: QualityMetrics,
  observations: readonly EvalObservation[],
  historyPassRates: readonly number[] = [],
  failedCaseIds: readonly string[] = []
): DashboardSnapshot {
  const latencies = observations.map(o => o.latencyMs)
  const selectionActual = metrics.toolSelectionAccuracy
  const successActual = metrics.taskSuccessRate

  const failureCounts = new Map<string, number>()
  for (const id of failedCaseIds) failureCounts.set(id, (failureCounts.get(id) ?? 0) + 1)

  return {
    generatedAt: Date.now(),
    metrics,
    passRateTrend: [...historyPassRates],
    topFailures: [...failureCounts.entries()]
      .map(([caseId, failures]) => ({ caseId, failures }))
      .sort((a, b) => b.failures - a.failures)
      .slice(0, 10),
    latency: {
      p50: percentile(latencies, 0.5),
      p95: percentile(latencies, 0.95),
      p99: percentile(latencies, 0.99),
      max: latencies.length ? Math.max(...latencies) : 0
    },
    slo: {
      toolSelectionTarget: 0.95,
      toolSelectionActual: selectionActual,
      toolSelectionMet: selectionActual >= 0.95,
      taskSuccessTarget: 0.90,
      taskSuccessActual: successActual,
      taskSuccessMet: successActual >= 0.90
    }
  }
}
