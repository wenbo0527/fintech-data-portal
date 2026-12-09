import type { CapabilityRegistry } from '@app/capability-registry'
import type { AuthContext } from '../auth/types.js'
import type { McpServer, ToolCallRequest } from '../server.js'
import { GoldenSet } from './golden-set.js'
import { checkGate, computeMetrics } from './metrics.js'
import { extractFacts, scoreCase } from './scorers.js'
import type { CaseScore, EvalObservation, Judge, QualityMetrics } from './types.js'

export interface ReplayFn {
  (testCase: { utterance: string; expectedTool: string; expectedArgs: Record<string, unknown> }): Promise<{
    actualTool: string | null
    actualArgs: Record<string, unknown> | null
    success: boolean
    errorCode?: string
    resultFacts?: Record<string, unknown>
  }>
}

export interface EvalReport {
  scores: readonly CaseScore[]
  metrics: QualityMetrics
  gate: { passed: boolean; failedCases: string[] }
}

/**
 * 离线回放评估：golden set → 回放 → 评分 → 指标 → CI 门禁
 * ReplayFn 由调用方注入（可接 LLM 选工具的真实链路，测试中用确定性回放）
 */
export async function runEvaluation(options: {
  goldenSet?: GoldenSet
  replay: ReplayFn
  judge?: Judge
}): Promise<EvalReport> {
  const goldenSet = options.goldenSet ?? new GoldenSet()
  const cases = goldenSet.list()
  const scores: CaseScore[] = []
  const observations: EvalObservation[] = []

  for (const testCase of cases) {
    const started = Date.now()
    const result = await options.replay(testCase)
    const observation: EvalObservation = {
      caseId: testCase.id,
      ...result,
      latencyMs: Date.now() - started
    }
    observations.push(observation)
    scores.push(await scoreCase(testCase, observation, options.judge))
  }

  return {
    scores,
    metrics: computeMetrics(scores, observations, cases),
    gate: checkGate(scores, cases)
  }
}

/** 直接对 McpServer 回放：把期望参数作为调用入参，验证工具是否按预期执行 */
export function createServerReplay(options: {
  server: McpServer
  registry: CapabilityRegistry
  context: AuthContext
  token: string
}): ReplayFn {
  return async (testCase) => {
    const result = await options.server.handleToolCall({
      toolName: testCase.expectedTool,
      token: options.token,
      args: testCase.expectedArgs
    } as ToolCallRequest)
    return {
      actualTool: testCase.expectedTool,
      actualArgs: testCase.expectedArgs,
      success: result.ok,
      errorCode: result.ok ? undefined : result.code,
      resultFacts: result.ok ? extractFacts(result.data) : undefined
    }
  }
}
