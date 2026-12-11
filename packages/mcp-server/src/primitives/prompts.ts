/**
 * Prompts 原语：知识召回驱动的提示模板。
 *
 * 与"整块塞 prompt"不同：getPrompt 时按 args 召回 top-N 知识，
 * 通过 buildKnowledgeContext 包裹信任边界后注入，防注入与知识污染。
 */
import type { KnowledgeRepository } from '@app/knowledge-server'
import { retrieve, buildKnowledgeContext } from '@app/knowledge-server'

export interface PromptArgument {
  name: string
  description: string
  required: boolean
}

export interface PromptDescriptor {
  name: string
  title: string
  description: string
  args: readonly PromptArgument[]
}

export interface PromptMessage {
  role: 'user' | 'assistant'
  content: string
}

type PromptBuilder = (args: Record<string, string>, knowledge: KnowledgeRepository | undefined) => PromptMessage[]

interface PromptDefinition extends PromptDescriptor {
  build: PromptBuilder
}

/** 内置知识驱动提示模板 */
const PROMPT_DEFINITIONS: readonly PromptDefinition[] = [
  {
    name: 'explain-metric-caliber',
    title: '解释指标口径',
    description: '按部门语境解释指标口径差异，引用已发布口径解读知识',
    args: [{ name: 'metricCode', description: '指标编码，如 active_user', required: true }],
    build: (args, knowledge) => {
      const question = `请解释指标 ${args.metricCode ?? ''} 的口径，说明不同部门语境下的差异与适用场景。`
      const hits = retrieve(
        `${args.metricCode ?? ''} 口径 部门语境`,
        knowledge?.list() ?? [],
        { topK: 3, kinds: ['caliber-note', 'term'] }
      )
      return [
        ...(hits.length > 0 ? [{ role: 'user' as const, content: buildKnowledgeContext(hits) }] : []),
        { role: 'user' as const, content: question }
      ]
    }
  },
  {
    name: 'choose-right-tool',
    title: '工具选择引导',
    description: '根据员工问题推荐应使用的 MCP 工具，引用工具选择 FAQ',
    args: [{ name: 'question', description: '员工的原始问题', required: true }],
    build: (args, knowledge) => {
      const hits = retrieve(args.question ?? '', knowledge?.list() ?? [], { topK: 3, kinds: ['faq', 'guide'] })
      return [
        ...(hits.length > 0 ? [{ role: 'user' as const, content: buildKnowledgeContext(hits) }] : []),
        { role: 'user' as const, content: `员工问题：${args.question ?? ''}\n请结合上述知识（如有）推荐合适的工具与调用参数，无匹配知识时明确回答"未收录"。` }
      ]
    }
  },
  {
    name: 'permission-request-guide',
    title: '权限申请引导',
    description: '引导员工走合规的数据权限申请流程',
    args: [{ name: 'assetId', description: '资产 ID，如 T1001', required: false }],
    build: (args, knowledge) => {
      const hits = retrieve('权限 申请 审批', knowledge?.list() ?? [], { topK: 2, kinds: ['guide'] })
      return [
        ...(hits.length > 0 ? [{ role: 'user' as const, content: buildKnowledgeContext(hits) }] : []),
        { role: 'user' as const, content: `员工需要资产 ${args.assetId ?? '(待确认)'} 的访问权限。请按流程引导其提交申请单，明确说明 dry_run 预览与审批环节。` }
      ]
    }
  }
]

export class PromptManager {
  constructor(private readonly knowledge: KnowledgeRepository | undefined) {}

  list(): readonly PromptDescriptor[] {
    return PROMPT_DEFINITIONS.map(({ build: _build, ...descriptor }) => descriptor)
  }

  get(name: string, args: Record<string, string> = {}): PromptMessage[] {
    const definition = PROMPT_DEFINITIONS.find(p => p.name === name)
    if (!definition) {
      throw new Error(`提示模板不存在: ${name}`)
    }
    for (const arg of definition.args) {
      if (arg.required && !args[arg.name]) {
        throw new Error(`缺少必填参数: ${arg.name}`)
      }
    }
    return definition.build(args, this.knowledge)
  }
}
