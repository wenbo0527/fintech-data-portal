/**
 * 知识反哺闭环：把评估失败与员工追问转成知识缺口，再生成待审知识草稿。
 * 这是蓝图里"调用日志反哺元数据/知识"的真正实现。
 */
import type { KnowledgeEntry, KnowledgeGap, KnowledgeInput, KnowledgeKind } from './types.js'

/** 结构类型：只依赖评估结果的形状，不依赖 mcp-server 包（避免循环依赖） */
interface EvalScoreLike {
  caseId: string
  toolSelection: number
  paramAccuracy: number
  passed: boolean
}

interface GoldenCaseLike {
  id: string
  utterance: string
}

/** 从评估结果中提取知识缺口 */
export function detectKnowledgeGaps(
  scores: readonly EvalScoreLike[],
  cases: readonly GoldenCaseLike[]
): KnowledgeGap[] {
  const caseMap = new Map(cases.map(c => [c.id, c]))
  const gaps: KnowledgeGap[] = []

  for (const score of scores) {
    if (score.passed) continue
    const testCase = caseMap.get(score.caseId)
    if (!testCase) continue

    let reason: string
    let kind: KnowledgeKind
    let severity: KnowledgeGap['severity']

    if (score.toolSelection === 0) {
      reason = '模型选错工具，可能缺少工具选择场景说明或 when-to-use 知识'
      kind = 'guide'
      severity = 'high'
    } else if (score.paramAccuracy < 0.8) {
      reason = '模型填参错误，可能缺少参数含义与示例的知识'
      kind = 'faq'
      severity = 'medium'
    } else {
      reason = '任务结果不可判定，可能缺少口径解读或结果使用说明'
      kind = 'caliber-note'
      severity = 'medium'
    }

    gaps.push({
      id: `gap-${testCase.id}`,
      sourceCaseId: testCase.id,
      question: testCase.utterance,
      reason,
      suggestedKind: kind,
      severity,
      detectedAt: Date.now()
    })
  }

  return gaps
}

/** 由知识缺口生成待审知识草稿（不直接发布，必须走审核） */
export function draftFromGap(gap: KnowledgeGap, owner: string): KnowledgeInput {
  const id = `kb-${gap.sourceCaseId}`
  return {
    id,
    kind: gap.suggestedKind,
    title: `知识补全：${gap.question}`,
    content: [
      `【触发问题】${gap.question}`,
      `【缺口原因】${gap.reason}`,
      '【待补充】请 owner 补充标准答案、适用场景与关联指标/资产。'
    ].join('\n'),
    tags: ['feedback', gap.sourceCaseId],
    relatedRefs: [],
    owner,
    status: 'draft',
    version: '0.1.0',
    source: 'feedback',
    createdAt: gap.detectedAt,
    updatedAt: gap.detectedAt
  }
}

/** 判断缺口是否已被现有知识覆盖，避免重复反哺 */
export function isGapCovered(gap: KnowledgeGap, entries: readonly KnowledgeEntry[]): boolean {
  const needle = gap.question.toLowerCase()
  return entries.some(e =>
    e.status === 'published' &&
    (e.title.toLowerCase().includes(needle.slice(0, 8)) || e.tags.includes(gap.sourceCaseId))
  )
}
