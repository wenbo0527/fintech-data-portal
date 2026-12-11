import type {
  CaseScore,
  EvalObservation,
  GoldenCase,
  Judge,
  JudgeVerdict
} from './types.js'

/** 默认确定性 judge：校验结果事实非空且无错误；生产可替换为 LLM-as-judge */
export class DeterministicJudge implements Judge {
  judge(_question: string, facts: Record<string, unknown> | undefined): JudgeVerdict {
    if (!facts || Object.keys(facts).length === 0) {
      return { relevant: false, reason: '工具返回为空，无法判定任务完成', score: 0 }
    }
    return { relevant: true, reason: '返回包含有效结果事实', score: 1 }
  }
}

/** 参数值匹配：支持精确相等与数组/字符串包含 */
function valueMatch(expected: unknown, actual: unknown): boolean {
  if (expected === actual) return true
  if (Array.isArray(expected) && Array.isArray(actual)) {
    return expected.every(e => actual.includes(e))
  }
  if (typeof expected === 'string' && typeof actual === 'string') {
    return actual.includes(expected)
  }
  return false
}

/** 参数正确率：期望键的命中比例（actual 缺失记 0） */
export function scoreParamAccuracy(expected: Record<string, unknown>, actual: Record<string, unknown> | null): number {
  const keys = Object.keys(expected)
  if (keys.length === 0) return 1
  if (!actual) return 0
  const matched = keys.filter(key => valueMatch(expected[key], actual[key])).length
  return matched / keys.length
}

/**
 * 单用例评分：工具选择 40% + 参数 25% + 任务成功 35%
 * 结果正确性由 Judge 判定（LLM-as-judge 或确定性规则）
 */
export async function scoreCase(
  testCase: GoldenCase,
  observation: EvalObservation,
  judge: Judge = new DeterministicJudge()
): Promise<CaseScore> {
  const toolSelection = observation.actualTool === testCase.expectedTool ? 1 : 0
  const paramAccuracy = scoreParamAccuracy(testCase.expectedArgs, observation.actualArgs)

  let taskSuccess = observation.success && testCase.expectSuccess ? 1 : 0
  if (taskSuccess === 1) {
    const verdict = await judge.judge(testCase.utterance, observation.resultFacts)
    taskSuccess = verdict.score
  }

  const score = toolSelection * 0.4 + paramAccuracy * 0.25 + taskSuccess * 0.35
  const passed = toolSelection === 1 && paramAccuracy >= 0.8 && taskSuccess >= 0.8

  return {
    caseId: testCase.id,
    toolSelection,
    paramAccuracy,
    taskSuccess,
    score,
    passed
  }
}

/** 将工具调用的返回值压缩为可判定的事实集合 */
export function extractFacts(data: unknown): Record<string, unknown> | undefined {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return undefined
  return data as Record<string, unknown>
}
