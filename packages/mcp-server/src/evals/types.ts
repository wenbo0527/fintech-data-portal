/**
 * 评估体系类型定义
 *
 * 评估维度：工具选择准确率 / 参数正确率 / 任务成功率
 * 数据来源：golden set（离线回放）+ 线上调用 trace（在线观测）
 */

export interface GoldenCase {
  id: string
  /** 员工原始问法（自然语言） */
  utterance: string
  /** 期望选中的工具 */
  expectedTool: string
  /** 期望参数（键名匹配，值支持精确/包含匹配） */
  expectedArgs: Record<string, unknown>
  /** 期望成功执行 */
  expectSuccess: boolean
  /** 用例分组，便于按场景统计 */
  scenario: 'metadata' | 'query' | 'analysis' | 'action'
  /** 是否纳入 CI 门禁 */
  blocking: boolean
}

export interface EvalObservation {
  caseId: string
  actualTool: string | null
  actualArgs: Record<string, unknown> | null
  success: boolean
  errorCode?: string
  latencyMs: number
  /** 工具返回的关键事实，用于结果正确性判定 */
  resultFacts?: Record<string, unknown>
}

/** 单项评分结果 */
export interface CaseScore {
  caseId: string
  toolSelection: number
  paramAccuracy: number
  taskSuccess: number
  /** 0-1 综合得分 */
  score: number
  passed: boolean
}

/** 聚合质量指标 */
export interface QualityMetrics {
  total: number
  toolSelectionAccuracy: number
  paramAccuracy: number
  taskSuccessRate: number
  /** 整体通过率 */
  passRate: number
  /** P95 延迟（毫秒） */
  p95LatencyMs: number
  byScenario: Record<string, {
    total: number
    passRate: number
  }>
}

/** LLM-as-judge 判定结果（可接入外部模型，默认用确定性规则） */
export interface JudgeVerdict {
  relevant: boolean
  reason: string
  score: number
}

export interface Judge {
  judge(question: string, facts: Record<string, unknown> | undefined): Promise<JudgeVerdict> | JudgeVerdict
}
