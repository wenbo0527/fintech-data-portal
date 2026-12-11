import { describe, expect, it } from 'vitest'
import { extractKnowledgeFromDocument, splitSections } from '../src/import.js'
import { KnowledgeRepository } from '../src/repository.js'
import { retrieve } from '../src/retrieve.js'
import type { DocumentInput } from '../src/import.js'
import type { KnowledgeEntry } from '../src/types.js'

const mdDoc: DocumentInput = {
  name: 'risk-ops-manual.md',
  docUri: 'document://risk-ops-manual',
  mimeType: 'text/markdown',
  text: `# 风控运营手册 v2.1

## FPD30 指标解读

FPD30 指首期逾期超过 30 天的客户占比，分母为当期放款成功且到首期还款日的客户数。
FPD30 与 FPD7 的差异在于观察窗口：FPD7 覆盖资金到账后 7 天内是否首逾，对欺诈风险更敏感。
两个指标均不包含还款日当天宽限期的客户。

## Vintage 曲线注意事项

做 Vintage 曲线时必须按放款月对齐账龄 MOB，分母使用放款金额而非在贷余额。
不同放款月的曲线不可直接对比，需要剔除季节性因素后再做趋势判断。

## 目录

- 第一章 概述
- 第二章 指标体系
- 第三章 操作流程

\`\`\`sql
select * from loans where overdue_days > 30;
\`\`\`
`
}

describe('文档导入流水线', () => {
  it('按标题切分章节', () => {
    const sections = splitSections(mdDoc.text)
    expect(sections.map(s => s.heading)).toEqual([
      'FPD30 指标解读', 'Vintage 曲线注意事项', '目录'
    ])
  })

  it('抽取候选条目：draft + import + sourceDoc 溯源', () => {
    const result = extractKnowledgeFromDocument(mdDoc, { owner: 'risk-governance', category: 'risk' })
    // 目录章节被跳过（纯条目符号）；SQL 代码块章节被跳过
    expect(result.candidates.map(c => c.title)).toEqual(['FPD30 指标解读', 'Vintage 曲线注意事项'])
    expect(result.skipped.some(s => s.heading === '目录' && s.reason.includes('目录'))).toBe(true)

    for (const c of result.candidates) {
      expect(c.status).toBe('draft')
      expect(c.source).toBe('import')
      expect(c.sourceDoc).toBe('document://risk-ops-manual')
      expect(c.category).toBe('risk')
    }
    expect(result.requiresHumanReview).toBe(false)
  })

  it('候选条目入库后走正常审核流，发布前不参与召回', () => {
    const result = extractKnowledgeFromDocument(mdDoc, { owner: 'risk-governance', category: 'risk' })
    const repo = new KnowledgeRepository(result.candidates)

    // 未发布：召回不可见
    const q = 'FPD30 和 FPD7 的区别'
    const before = retrieve(q, repo.list())
    expect(before.length).toBe(0)

    // 审核 → 发布 → 可召回
    repo.review(result.candidates[0]!.id, 'approve', 'risk-owner')
    const after = retrieve(q, repo.list())
    expect(after.length).toBeGreaterThan(0)
    expect(after[0]!.entry.sourceDoc).toBe('document://risk-ops-manual')
  })

  it('文本类 PDF（已提取文本）强制人工确认标记', () => {
    const pdfExtracted: DocumentInput = {
      name: 'compliance-report.pdf',
      docUri: 'document://compliance-report',
      mimeType: 'text/plain',
      text: `监管报送口径\n\n90 天+ 逾期率用于监管报送，内部管理看板使用 M1+ 口径。\n报送口径不允许包含宽限期调整，两套数字不可互相替代。\n\n报送频率\n\n监管数据按月报送，每月 5 日前完成初稿，数据治理 owner 复核后提交。`
    }
    const result = extractKnowledgeFromDocument(pdfExtracted, { owner: 'gov-owner' })
    expect(result.candidates.length).toBeGreaterThan(0)
    expect(result.requiresHumanReview).toBe(true)
  })

  it('文档过短或超长的章节进入 skipped 待人工处理', () => {
    const doc: DocumentInput = {
      name: 'broken-doc.md',
      docUri: 'document://broken-doc',
      mimeType: 'text/markdown',
      text: `# 碎片文档\n\n## 太短\n\n只有一句话。\n\n## 超长章节\n\n${'这是一段超长内容。'.repeat(500)}`
    }
    const result = extractKnowledgeFromDocument(doc, { owner: 'x' })
    expect(result.candidates.length).toBe(0)
    expect(result.skipped.some(s => s.reason.includes('过短'))).toBe(true)
    expect(result.skipped.some(s => s.reason.includes('过长'))).toBe(true)
  })

  it('schema 校验：category 为合法枚举，sourceDoc 可选', () => {
    const result = extractKnowledgeFromDocument(mdDoc, { owner: 'risk-governance' })
    const repo = new KnowledgeRepository(result.candidates)
    const entry = repo.get(result.candidates[0]!.id) as KnowledgeEntry
    expect(entry.category).toBeUndefined()
    expect(entry.sourceDoc).toBeDefined()
  })
})
