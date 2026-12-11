/**
 * 文档导入流水线：文档是知识源，不是知识本体。
 *
 * 链路：上传 → 解析抽取 → 原子化候选条目（draft）→ owner 确认 → 审核 → 发布
 *
 * 设计边界：
 * - MD 文档：结构化程度高，自动抽取章节 → 候选条目，人工确认后进审核流
 * - PDF：必须先做文本提取/OCR，抽取结果不可靠，"人工确认抽取"是强制环节；
 *   本模块只接收已提取的纯文本（DocumentInput.text），PDF 前置解析由外部服务完成
 * - 抽取生成的条目一律 status=draft、source=import，绝不直接发布
 * - 记录 sourceDoc，文档更新时可定位需重新校验的知识（变更可感知）
 */
import type { KnowledgeInput, KnowledgeCategory, KnowledgeKind } from './types.js'

/** 统一文档输入：PDF 须先经外部解析成 text 再传入 */
export interface DocumentInput {
  /** 文档名，如 ops-manual.pdf */
  name: string
  /** document:// URI（溯源引用） */
  docUri: string
  mimeType: 'text/markdown' | 'text/plain'
  /** 已提取的纯文本（PDF 由解析服务提供） */
  text: string
}

export interface DocumentExtractResult {
  docUri: string
  /** 生成的候选条目（全部 draft / source=import） */
  candidates: KnowledgeInput[]
  /** 被丢弃的章节（过短/目录/代码块为主），供人工复核抽取质量 */
  skipped: Array<{ heading: string; reason: string }>
  /** 提取器提示：PDF 等不可靠格式强制人工确认 */
  requiresHumanReview: boolean
}

const MIN_SECTION_CHARS = 40
const MAX_SECTION_CHARS = 4000

function looksLikeNavigation(heading: string, body: string): boolean {
  // 纯目录（正文以条目符号为主且无句号）或代码块为主的章节没有独立知识价值
  const sentences = body.split(/[。！？.!?]/).filter(s => s.trim().length > 6).length
  if (sentences <= 1 && body.length > 100) return true
  const codeChars = (body.match(/```[\s\S]*?```/g) ?? []).join('').length
  return codeChars > body.length * 0.6
}

/** 按标题切分为章节（MD：#/##/###；纯文本：单行短标题 + 空行） */
export function splitSections(text: string): Array<{ heading: string; body: string }> {
  const lines = text.split(/\r?\n/)
  const sections: Array<{ heading: string; body: string }> = []
  let heading = '(序章)'
  let buffer: string[] = []

  const flush = () => {
    const body = buffer.join('\n').trim()
    if (body) sections.push({ heading, body })
    buffer = []
  }

  for (const line of lines) {
    if (/^#{1,3}\s+\S/.test(line)) {
      flush()
      heading = line.replace(/^#+\s+/, '').trim()
    } else {
      buffer.push(line)
    }
  }
  flush()
  return sections
}

/**
 * 从文档抽取候选知识条目。
 * 抽取是启发式的：结果只作为草稿素材，owner 必须逐条确认/补全 tags 与 kind。
 */
export function extractKnowledgeFromDocument(
  input: DocumentInput,
  options: { owner: string; category?: KnowledgeCategory; defaultKind?: KnowledgeKind } = { owner: 'import-operator' }
): DocumentExtractResult {
  const sections = splitSections(input.text)
  const candidates: KnowledgeInput[] = []
  const skipped: DocumentExtractResult['skipped'] = []
  const now = Date.now()

  sections.forEach((section, index) => {
    const body = section.body
    if (body.length < MIN_SECTION_CHARS) {
      skipped.push({ heading: section.heading, reason: '内容过短（<40 字）' })
      return
    }
    if (body.length > MAX_SECTION_CHARS) {
      skipped.push({ heading: section.heading, reason: '章节过长，需人工拆分为多条知识' })
      return
    }
    if (looksLikeNavigation(section.heading, body)) {
      skipped.push({ heading: section.heading, reason: '疑似目录/代码块章节' })
      return
    }

    candidates.push({
      id: `kb-${slug(input.name)}-${index + 1}`,
      kind: options.defaultKind ?? 'guide',
      title: section.heading,
      content: body,
      tags: ['import'],
      relatedRefs: [],
      owner: options.owner,
      status: 'draft',
      version: '0.1.0',
      source: 'import',
      createdAt: now,
      updatedAt: now,
      category: options.category,
      sourceDoc: input.docUri
    })
  })

  return {
    docUri: input.docUri,
    candidates,
    skipped,
    // PDF 抽取不可靠：只要不是纯 MD 都强制人工确认
    requiresHumanReview: input.mimeType !== 'text/markdown' || candidates.length > 10
  }
}

function slug(name: string): string {
  return name.replace(/\.[^.]+$/, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24) || 'doc'
}
