<template>
  <div class="knowledge-page">
    <!-- 头部说明 -->
    <a-card class="header-card" :bordered="false">
      <div class="header-row">
        <div>
          <div class="header-title">
            知识维护
            <a-tag color="blue" size="small">knowledge-server</a-tag>
            <a-tag color="green" size="small">版本化 · 审核 · 反哺 · 召回</a-tag>
          </div>
          <div class="header-desc">
            知识维护 ≠ 元数据维护：这里管理 FAQ、使用指南、操作经验、口径解读与术语释义。
            修改不直接覆盖已发布内容，而是产生新版本草稿，owner 审核后发布；废弃走归档并指定替代知识；
            MCP 能力通过 faq:// / knowledge:// 引用，消费端只召回 top-N 并包裹信任边界。
          </div>
        </div>
        <a-button type="outline" @click="goBlueprint">
          <template #icon><icon-book /></template>
          查看体系蓝图
        </a-button>
      </div>
    </a-card>

    <!-- 统计卡片 -->
    <div class="stats-row">
      <div class="stat-card">
        <div class="stat-value">{{ entries.length }}</div>
        <div class="stat-label">知识条目总数</div>
      </div>
      <div class="stat-card" v-for="s in statusStats" :key="s.status">
        <div class="stat-value" :style="{ color: s.color }">{{ s.count }}</div>
        <div class="stat-label">{{ s.label }}</div>
      </div>
    </div>

    <!-- 维护闭环 -->
    <a-card class="section-card" title="知识维护闭环" :bordered="false">
      <template #extra>
        <span class="loop-note">调用日志 / evals 失败反哺 → 审核发布 → 按需召回</span>
      </template>
      <div class="lifecycle-flow">
        <template v-for="(step, i) in lifecycleSteps" :key="step.name">
          <div class="flow-step">
            <div class="flow-icon"><component :is="iconMap[step.icon]" /></div>
            <div class="flow-name">{{ step.name }}</div>
            <div class="flow-desc">{{ step.desc }}</div>
          </div>
          <div v-if="i < lifecycleSteps.length - 1" class="flow-arrow">→</div>
        </template>
      </div>
    </a-card>

    <!-- 主 Tabs -->
    <a-card class="section-card" :bordered="false">
      <a-tabs v-model:active-key="activeTab">
        <!-- Tab 1: 知识条目管理 -->
        <a-tab-pane key="entries" title="知识条目">
          <div class="toolbar">
            <a-select v-model="kindFilter" placeholder="全部类型" allow-clear style="width: 140px">
              <a-option v-for="(label, kind) in KIND_LABELS" :key="kind" :value="kind">{{ label }}</a-option>
            </a-select>
            <a-select v-model="statusFilter" placeholder="全部状态" allow-clear style="width: 140px">
              <a-option v-for="(label, status) in STATUS_LABELS" :key="status" :value="status">{{ label }}</a-option>
            </a-select>
            <a-select v-model="categoryFilter" placeholder="全部业务域" allow-clear style="width: 140px">
              <a-option v-for="(label, category) in CATEGORY_LABELS" :key="category" :value="category">{{ label }}</a-option>
            </a-select>
            <a-input-search v-model="keyword" placeholder="搜索标题 / 标签 / 正文" style="width: 260px" allow-clear />
            <div class="toolbar-spacer" />
            <a-button type="primary" @click="openCreate">
              <template #icon><icon-plus /></template>
              新建知识
            </a-button>
          </div>

          <a-table :data="filteredEntries" :pagination="{ pageSize: 8 }" size="medium">
            <template #columns>
              <a-table-column title="ID" data-index="id" :width="200">
                <template #cell="{ record }">
                  <a-link @click="openDetail(record)">{{ record.id }}</a-link>
                </template>
              </a-table-column>
              <a-table-column title="类型" :width="100">
                <template #cell="{ record }">
                  <a-tag :color="KIND_COLORS[record.kind]" size="small">{{ KIND_LABELS[record.kind] }}</a-tag>
                </template>
              </a-table-column>
              <a-table-column title="标题" data-index="title" ellipsis />
              <a-table-column title="业务域" :width="90">
                <template #cell="{ record }">
                  <a-tag v-if="record.category" :color="CATEGORY_COLORS[record.category]" size="small">{{ CATEGORY_LABELS[record.category] }}</a-tag>
                  <span v-else class="muted">—</span>
                </template>
              </a-table-column>
              <a-table-column title="owner" data-index="owner" :width="150" />
              <a-table-column title="版本" :width="70">
                <template #cell="{ record }"><code>v{{ record.version }}</code></template>
              </a-table-column>
              <a-table-column title="状态" :width="90">
                <template #cell="{ record }">
                  <a-tag :color="STATUS_COLORS[record.status]" size="small">{{ STATUS_LABELS[record.status] }}</a-tag>
                </template>
              </a-table-column>
              <a-table-column title="更新时间" :width="110">
                <template #cell="{ record }">{{ formatDate(record.updatedAt) }}</template>
              </a-table-column>
              <a-table-column title="操作" :width="230">
                <template #cell="{ record }">
                  <a-space size="mini">
                    <a-link v-if="record.status === 'draft'" @click="submitForReview(record)">提交审核</a-link>
                    <a-link v-if="record.status === 'pending'" @click="approve(record)">通过</a-link>
                    <a-link v-if="record.status === 'pending'" @click="reject(record)">驳回</a-link>
                    <a-link v-if="record.status === 'published'" @click="openArchive(record)">归档</a-link>
                    <a-link v-if="record.status !== 'archived'" @click="openRevise(record)">修订</a-link>
                    <a-link @click="openDetail(record)">详情</a-link>
                  </a-space>
                </template>
              </a-table-column>
            </template>
          </a-table>
        </a-tab-pane>

        <!-- Tab 2: 反哺闭环演示 -->
        <a-tab-pane key="feedback" title="反哺闭环">
          <div class="tab-hint">
            evals 失败用例 → 知识缺口 → 自动生成待审草稿。生成的草稿会出现在「知识条目」列表中（source = feedback），
            仍需 owner 补充内容并审核后才会发布——反哺不直接生效，避免污染知识库。
          </div>
          <div class="gap-grid">
            <div v-for="gap in gaps" :key="gap.caseId" class="gap-card" :class="{ 'gap-generated': generatedGapIds.has(gap.caseId) }">
              <div class="gap-head">
                <a-tag :color="gap.severity === 'high' ? 'red' : 'orange'" size="small">{{ gap.severity === 'high' ? '高优' : '中优' }}</a-tag>
                <code class="gap-case">{{ gap.caseId }}</code>
                <a-tag v-if="generatedGapIds.has(gap.caseId)" color="green" size="small">已生成草稿</a-tag>
              </div>
              <div class="gap-question">"{{ gap.utterance }}"</div>
              <div class="gap-reason">{{ gap.reason }}</div>
              <div class="gap-footer">
                <a-tag size="small">{{ KIND_LABELS[gap.suggestedKind] }}</a-tag>
                <a-button v-if="!generatedGapIds.has(gap.caseId)" type="primary" size="mini" @click="generateDraft(gap)">
                  生成草稿
                </a-button>
              </div>
            </div>
          </div>
        </a-tab-pane>

        <!-- Tab 3: 文档导入 -->
        <a-tab-pane key="import" title="文档导入">
          <div class="tab-hint">
            文档是知识源，不是知识本体：上传 PDF/MD → 解析抽取 → 候选草稿 → owner 确认 → 审核发布。
            抽取生成的条目一律为草稿（source=import），绝不直接发布；PDF 须先经解析服务提取文本，
            且强制人工确认。文档引用记录在 sourceDoc，文档更新时可定位需重新校验的知识。
          </div>
          <div class="import-layout">
            <div class="import-editor">
              <div class="subhead">粘贴文档（.md 已提取文本）</div>
              <a-textarea
                v-model="importDocName"
                placeholder="文档名，例如 risk-ops-manual.md"
                :max-length="80"
                style="margin-bottom: 8px"
              />
              <a-textarea
                v-model="importDocText"
                placeholder="粘贴 Markdown 文档或已提取文本（支持 # / ## / ### 标题切分）"
                :auto-size="{ minRows: 8, maxRows: 14 }"
              />
              <a-space style="margin-top: 8px">
                <a-button type="primary" :disabled="!importDocText.trim()" @click="runExtract">
                  解析抽取
                </a-button>
                <a-button @click="loadSample">填充示例文档</a-button>
                <a-tooltip content="PDF 原件请先经解析服务提取文本后粘贴；OCR 结果必须人工确认">
                  <a-button disabled>
                    <template #icon><icon-file /></template>
                    上传 PDF（需解析服务）
                  </a-button>
                </a-tooltip>
              </a-space>
            </div>
            <div class="import-result">
              <div class="subhead">
                抽取结果
                <a-tag v-if="extractResult" :color="extractResult.requiresHumanReview ? 'red' : 'green'" size="small">
                  {{ extractResult.requiresHumanReview ? '强制人工确认' : '建议人工确认' }}
                </a-tag>
              </div>
              <template v-if="extractResult">
                <div class="candidate-list">
                  <label v-for="c in extractResult.candidates" :key="c.id" class="candidate-card">
                    <a-checkbox v-model="selectedCandidateIds" :value="c.id" />
                    <div class="candidate-body">
                      <div class="candidate-title">{{ c.title }}</div>
                      <div class="candidate-preview">{{ c.content.slice(0, 80) }}…</div>
                    </div>
                  </label>
                  <a-empty v-if="extractResult.candidates.length === 0" description="没有可抽取的章节" style="margin: 16px 0" />
                </div>
                <div class="import-actions">
                  <span class="muted">跳过 {{ extractResult.skippedCount }} 个章节（过短 / 目录 / 代码块 / 超长）</span>
                  <a-button
                    type="primary"
                    :disabled="selectedCandidateIds.length === 0"
                    @click="importCandidates"
                  >
                    生成草稿（{{ selectedCandidateIds.length }}）
                  </a-button>
                </div>
              </template>
              <a-empty v-else description="解析后在此预览候选知识" style="margin: 24px 0" />
            </div>
          </div>
        </a-tab-pane>

        <!-- Tab 4: 召回演示 -->
        <a-tab-pane key="recall" title="召回演示">
          <div class="tab-hint">
            模拟 MCP Prompts 原语的知识召回：按问题检索已发布知识 top-N，并以信任边界包裹注入。
            草稿 / 待审核 / 已归档条目不参与召回。
          </div>
          <div class="recall-input">
            <a-input-search
              v-model="recallQuestion"
              placeholder="例如：M1 和逾期率的口径各部门有什么不同 / 怎么申请数据权限"
              search-button
              style="max-width: 560px"
              @search="runRecall"
              @press-enter="runRecall"
            />
            <a-button @click="quickRecall('M1 和逾期率口径在各部门有什么不同')">示例：口径差异</a-button>
            <a-button @click="quickRecall('如何申请数据权限')">示例：权限申请</a-button>
          </div>

          <template v-if="recallHits.length > 0">
            <div class="subhead">召回结果（top-{{ recallHits.length }}）</div>
            <div class="hit-list">
              <div v-for="hit in recallHits" :key="hit.entry.id" class="hit-card">
                <div class="hit-head">
                  <a-tag :color="KIND_COLORS[hit.entry.kind]" size="small">{{ KIND_LABELS[hit.entry.kind] }}</a-tag>
                  <span class="hit-title">{{ hit.entry.title }}</span>
                  <span class="hit-score">score {{ hit.score }}</span>
                </div>
                <div class="hit-matched">
                  <a-tag v-for="m in hit.matchedBy.slice(0, 4)" :key="m" size="small" color="gray">{{ m }}</a-tag>
                </div>
              </div>
            </div>
            <div class="subhead">注入 LLM 的上下文（信任边界）</div>
            <pre class="context-preview">{{ recallContext }}</pre>
          </template>
          <a-empty v-else-if="recallRan" description="未命中已发布知识——模型应回答「未收录」，而不是编造" style="margin: 32px 0" />
        </a-tab-pane>
      </a-tabs>
    </a-card>

    <!-- 详情抽屉 -->
    <a-drawer v-model:visible="drawerVisible" :title="detailEntry?.title" :width="520" unmount-on-close>
      <template v-if="detailEntry">
        <a-space wrap style="margin-bottom: 16px">
          <a-tag :color="KIND_COLORS[detailEntry.kind]">{{ KIND_LABELS[detailEntry.kind] }}</a-tag>
          <a-tag :color="STATUS_COLORS[detailEntry.status]">{{ STATUS_LABELS[detailEntry.status] }}</a-tag>
          <a-tag>v{{ detailEntry.version }}</a-tag>
          <a-tag v-if="detailEntry.source === 'feedback'" color="orangered">反哺生成</a-tag>
        </a-space>
        <a-descriptions :column="1" size="medium" bordered>
          <a-descriptions-item label="ID"><code>{{ detailEntry.id }}</code></a-descriptions-item>
          <a-descriptions-item label="owner">{{ detailEntry.owner }}</a-descriptions-item>
          <a-descriptions-item label="标签">
            <a-space wrap size="mini">
              <a-tag v-for="t in detailEntry.tags" :key="t" size="small">{{ t }}</a-tag>
            </a-space>
          </a-descriptions-item>
          <a-descriptions-item label="关联引用">
            <a-space wrap size="mini">
              <code v-for="r in detailEntry.relatedRefs" :key="r" class="ref-code">{{ r }}</code>
              <span v-if="detailEntry.relatedRefs.length === 0" class="muted">无</span>
            </a-space>
          </a-descriptions-item>
          <a-descriptions-item label="审核人">{{ detailEntry.reviewedBy || '—' }}</a-descriptions-item>
          <a-descriptions-item label="业务域">
            <a-tag v-if="detailEntry.category" :color="CATEGORY_COLORS[detailEntry.category]">{{ CATEGORY_LABELS[detailEntry.category] }}</a-tag>
            <span v-else class="muted">未分类</span>
          </a-descriptions-item>
          <a-descriptions-item v-if="detailEntry.sourceDoc" label="来源文档">
            <code class="ref-code">{{ detailEntry.sourceDoc }}</code>
            <span class="muted">（文档更新时需重新校验）</span>
          </a-descriptions-item>
          <a-descriptions-item v-if="detailEntry.status === 'archived'" label="替代知识">
            <a-link @click="jumpTo(detailEntry.replacement)">{{ detailEntry.replacement }}</a-link>
          </a-descriptions-item>
          <a-descriptions-item label="更新时间">{{ formatDate(detailEntry.updatedAt) }}</a-descriptions-item>
        </a-descriptions>
        <div class="subhead" style="margin-top: 16px">正文</div>
        <pre class="content-preview">{{ detailEntry.content }}</pre>
        <div class="subhead" style="margin-top: 16px">版本历史（{{ versionHistoryOf(detailEntry.id).length }}）</div>
        <div class="history-list">
          <div v-for="h in versionHistoryOf(detailEntry.id)" :key="h.version" class="history-item">
            <a-tag size="small" :color="STATUS_COLORS[h.status]">v{{ h.version }}</a-tag>
            <span class="muted">{{ formatDate(h.updatedAt) }}</span>
            <span class="muted">{{ STATUS_LABELS[h.status] }}</span>
          </div>
        </div>
      </template>
    </a-drawer>

    <!-- 修订 / 新建弹窗 -->
    <a-modal v-model:visible="editModalVisible" :title="editingId ? '修订知识（产生新版本草稿）' : '新建知识'" :width="560" @ok="saveEdit" @cancel="editModalVisible = false">
      <a-form layout="vertical">
        <a-form-item label="标题" required>
          <a-input v-model="editForm.title" placeholder="一句话描述这条知识回答什么问题" />
        </a-form-item>
        <a-form-item label="类型" required>
          <a-select v-model="editForm.kind">
            <a-option v-for="(label, kind) in KIND_LABELS" :key="kind" :value="kind">{{ label }}</a-option>
          </a-select>
        </a-form-item>
        <a-form-item label="正文" required>
          <a-textarea v-model="editForm.content" :auto-size="{ minRows: 4, maxRows: 8 }" placeholder="标准答案 / 操作步骤 / 口径说明" />
        </a-form-item>
        <a-form-item label="标签（逗号分隔）">
          <a-input v-model="editForm.tags" placeholder="例如：口径, 逾期, 风控" />
        </a-form-item>
      </a-form>
      <div class="edit-note">
        <icon-info-circle /> 修订已发布知识会产生新版本草稿并重新走审核，不会直接覆盖线上内容。
      </div>
    </a-modal>

    <!-- 归档弹窗 -->
    <a-modal v-model:visible="archiveModalVisible" title="归档知识" :width="480" @ok="confirmArchive" @cancel="archiveModalVisible = false">
      <div class="archive-warning">
        归档而非删除：归档后条目不再参与召回与 resources 暴露，且必须指定替代知识供后续引用。
      </div>
      <a-select v-model="archiveReplacement" placeholder="选择替代知识（已发布条目）" style="width: 100%">
        <a-option v-for="e in archiveCandidates" :key="e.id" :value="e.id">{{ e.title }}（{{ e.id }}）</a-option>
      </a-select>
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed } from 'vue'
import { useRouter } from 'vue-router'
import { Message } from '@arco-design/web-vue'
import {
  IconBook, IconEdit, IconSync, IconCheckCircle, IconEye, IconRefresh,
  IconUser, IconSearch, IconSafe, IconPlus, IconInfoCircle, IconFile
} from '@arco-design/web-vue/es/icon'
import {
  KIND_LABELS, KIND_COLORS, STATUS_LABELS, STATUS_COLORS,
  CATEGORY_LABELS, CATEGORY_COLORS,
  createSeedEntries, lifecycleSteps, gapCases, draftFromGap,
  simulateRetrieve, buildTrustContext, bumpVersion,
  simulateExtract, candidateToEntry, sampleMdDoc
} from './data'
import type { KnowledgeEntry, KnowledgeKind, KnowledgeStatus, KnowledgeCategory, GapCase, ImportResult } from './data'

const router = useRouter()

const iconMap: Record<string, any> = {
  eye: IconEye, edit: IconEdit, sync: IconSync, check: IconCheckCircle,
  search: IconSearch, safe: IconSafe, user: IconUser, book: IconBook, refresh: IconRefresh
}

/* ── 条目状态 ─────────────────────────── */
const entries = ref<KnowledgeEntry[]>(createSeedEntries())
const historyMap = reactive<Record<string, KnowledgeEntry[]>>(
  Object.fromEntries(entries.value.map(e => [e.id, [{ ...e }]]))
)

const activeTab = ref('entries')
const kindFilter = ref<KnowledgeKind | undefined>()
const statusFilter = ref<KnowledgeStatus | undefined>()
const categoryFilter = ref<KnowledgeCategory | undefined>()
const keyword = ref('')

const statusStats = computed(() => {
  const counts: Record<KnowledgeStatus, { count: number; color: string }> = {
    draft: { count: 0, color: '#86909c' },
    pending: { count: 0, color: '#ff7d00' },
    published: { count: 0, color: '#00b42a' },
    archived: { count: 0, color: '#f53f3f' }
  }
  for (const e of entries.value) counts[e.status].count++
  return (Object.keys(counts) as KnowledgeStatus[]).map(status => ({
    status, label: STATUS_LABELS[status], ...counts[status]
  }))
})

const filteredEntries = computed(() => {
  const kw = keyword.value.trim().toLowerCase()
  return entries.value.filter(e => {
    if (kindFilter.value && e.kind !== kindFilter.value) return false
    if (statusFilter.value && e.status !== statusFilter.value) return false
    if (categoryFilter.value && e.category !== categoryFilter.value) return false
    if (!kw) return true
    return e.title.toLowerCase().includes(kw) ||
      e.content.toLowerCase().includes(kw) ||
      e.tags.some(t => t.toLowerCase().includes(kw))
  })
})

/* ── 状态机操作 ───────────────────────── */
const REVIEWER = 'demo-admin'

function submitForReview(entry: KnowledgeEntry) {
  entry.status = 'pending'
  entry.updatedAt = Date.now()
  historyMap[entry.id]?.push({ ...entry })
  Message.success(`已提交审核：${entry.id}（等待 owner 审核）`)
}

function approve(entry: KnowledgeEntry) {
  entry.status = 'published'
  entry.reviewedBy = REVIEWER
  entry.reviewedAt = Date.now()
  entry.updatedAt = Date.now()
  historyMap[entry.id]?.push({ ...entry })
  Message.success(`审核通过并发布：${entry.id} v${entry.version}，已进入召回范围`)
}

function reject(entry: KnowledgeEntry) {
  entry.status = 'draft'
  entry.updatedAt = Date.now()
  historyMap[entry.id]?.push({ ...entry })
  Message.warning(`已驳回：${entry.id} 回到草稿状态，请补充内容后重新提交`)
}

function archiveCandidates() {
  return entries.value.filter(e => e.status === 'published' && e.id !== archivingEntry.value?.id)
}

const archiveModalVisible = ref(false)
const archivingEntry = ref<KnowledgeEntry>()
const archiveReplacement = ref<string>()

function openArchive(entry: KnowledgeEntry) {
  archivingEntry.value = entry
  archiveReplacement.value = undefined
  archiveModalVisible.value = true
}

function confirmArchive() {
  if (!archivingEntry.value || !archiveReplacement.value) {
    Message.error('归档必须指定替代知识（废弃而非删除）')
    return
  }
  const entry = archivingEntry.value
  entry.status = 'archived'
  entry.replacement = archiveReplacement.value
  entry.updatedAt = Date.now()
  historyMap[entry.id]?.push({ ...entry })
  archiveModalVisible.value = false
  Message.success(`已归档：${entry.id}，替代知识 → ${entry.replacement}`)
}

/* ── 修订 / 新建 ──────────────────────── */
const editModalVisible = ref(false)
const editingId = ref<string | undefined>()
const editForm = reactive({ title: '', kind: 'faq' as KnowledgeKind, content: '', tags: '' })

function openCreate() {
  editingId.value = undefined
  editForm.title = ''
  editForm.kind = 'faq'
  editForm.content = ''
  editForm.tags = ''
  editModalVisible.value = true
}

function openRevise(entry: KnowledgeEntry) {
  editingId.value = entry.id
  editForm.title = entry.title
  editForm.kind = entry.kind
  editForm.content = entry.content
  editForm.tags = entry.tags.join(', ')
  editModalVisible.value = true
}

function saveEdit() {
  if (!editForm.title.trim() || !editForm.content.trim()) {
    Message.error('标题与正文不能为空')
    return
  }
  const tags = editForm.tags.split(/[,，]/).map(t => t.trim()).filter(Boolean)

  if (editingId.value) {
    const entry = entries.value.find(e => e.id === editingId.value)
    if (!entry) return
    entry.title = editForm.title
    entry.kind = editForm.kind
    entry.content = editForm.content
    entry.tags = tags
    entry.version = bumpVersion(entry.version)
    entry.status = 'draft'
    entry.reviewedBy = undefined
    entry.updatedAt = Date.now()
    historyMap[entry.id]?.push({ ...entry })
    Message.success(`修订已保存：${entry.id} → v${entry.version}（草稿，需重新审核）`)
  } else {
    const id = `kb-${Date.now().toString(36)}`
    const now = Date.now()
    entries.value.unshift({
      id, kind: editForm.kind, title: editForm.title, content: editForm.content,
      tags, relatedRefs: [], owner: REVIEWER, status: 'draft', version: '0.1.0',
      source: 'manual', createdAt: now, updatedAt: now
    })
    historyMap[id] = [{ ...entries.value[0]! }]
    Message.success(`已创建：${id}（草稿，提交审核后发布）`)
  }
  editModalVisible.value = false
}

/* ── 详情抽屉 ─────────────────────────── */
const drawerVisible = ref(false)
const detailEntry = ref<KnowledgeEntry>()

function openDetail(entry: KnowledgeEntry) {
  detailEntry.value = entry
  drawerVisible.value = true
}

function jumpTo(id?: string) {
  const entry = entries.value.find(e => e.id === id)
  if (!entry) return
  detailEntry.value = entry
}

function versionHistoryOf(id: string): KnowledgeEntry[] {
  return historyMap[id] ?? []
}

/* ── 反哺闭环 ─────────────────────────── */
const gaps = ref<GapCase[]>(gapCases.map(g => ({ ...g })))
const generatedGapIds = ref(new Set<string>())

function generateDraft(gap: GapCase) {
  entries.value.unshift(draftFromGap(gap))
  historyMap[gap.draftId] = [{ ...entries.value[0]! }]
  generatedGapIds.value.add(gap.caseId)
  Message.success(`已生成待审草稿：${gap.draftId}（source=feedback，需 owner 补充后审核）`)
}

/* ── 文档导入 ─────────────────────────── */
const importDocName = ref('risk-ops-manual.md')
const importDocText = ref('')
const extractResult = ref<ImportResult>()
const selectedCandidateIds = ref<string[]>([])

function runExtract() {
  extractResult.value = simulateExtract(importDocName.value || 'doc.md', importDocText.value)
  selectedCandidateIds.value = []
}

function loadSample() {
  importDocName.value = 'external-data-ops.md'
  importDocText.value = sampleMdDoc
  extractResult.value = undefined
  selectedCandidateIds.value = []
}

function importCandidates() {
  if (!extractResult.value) return
  const category: KnowledgeCategory = categoryFilter.value ?? 'governance'
  const picked = extractResult.value.candidates.filter(c => selectedCandidateIds.value.includes(c.id))
  for (const c of picked) {
    entries.value.unshift(candidateToEntry(c, extractResult.value, category, REVIEWER))
    historyMap[c.id] = [{ ...entries.value[0]! }]
  }
  Message.success(`已生成 ${picked.length} 条导入草稿（source=import，sourceDoc=${extractResult.value.docUri}），需 owner 确认后提交审核`)
  extractResult.value = undefined
  selectedCandidateIds.value = []
  activeTab.value = 'entries'
}

/* ── 召回演示 ─────────────────────────── */
const recallQuestion = ref('')
const recallHits = ref<ReturnType<typeof simulateRetrieve>>([])
const recallContext = ref('')
const recallRan = ref(false)

function runRecall() {
  recallHits.value = simulateRetrieve(recallQuestion.value, entries.value)
  recallContext.value = buildTrustContext(recallHits.value)
  recallRan.value = true
}

function quickRecall(q: string) {
  recallQuestion.value = q
  runRecall()
}

/* ── 工具 ─────────────────────────────── */
function formatDate(ts: number): string {
  const d = new Date(ts)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function goBlueprint() {
  router.push({ name: 'mcp-blueprint' })
}
</script>

<style scoped>
.knowledge-page {
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.header-card :deep(.arco-card-body) {
  padding: 16px 20px;
}

.header-row {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 16px;
}

.header-title {
  font-size: 18px;
  font-weight: 600;
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
}

.header-desc {
  font-size: 13px;
  color: #4e5969;
  line-height: 1.7;
  max-width: 760px;
}

.stats-row {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 12px;
}

.stat-card {
  background: #fff;
  border: 1px solid #e5e6eb;
  border-radius: 6px;
  padding: 14px;
  text-align: center;
}

.stat-value {
  font-size: 24px;
  font-weight: 700;
  color: #165dff;
}

.stat-label {
  font-size: 12px;
  color: #86909c;
  margin-top: 4px;
}

.section-card {
  border-radius: 6px;
}

.loop-note {
  font-size: 12px;
  color: #86909c;
}

.lifecycle-flow {
  display: flex;
  align-items: stretch;
  gap: 4px;
}

.flow-step {
  flex: 1;
  border: 1px solid #e5e6eb;
  border-radius: 6px;
  padding: 12px 8px;
  text-align: center;
  background: linear-gradient(180deg, #f0f5ff 0%, #fff 100%);
}

.flow-icon {
  font-size: 18px;
  color: #165dff;
}

.flow-name {
  font-size: 13px;
  font-weight: 600;
  margin: 4px 0;
}

.flow-desc {
  font-size: 11px;
  color: #4e5969;
  line-height: 1.4;
}

.flow-arrow {
  display: flex;
  align-items: center;
  color: #165dff;
  font-size: 16px;
}

.toolbar {
  display: flex;
  gap: 8px;
  align-items: center;
  margin-bottom: 12px;
}

.toolbar-spacer {
  flex: 1;
}

.tab-hint {
  font-size: 12px;
  color: #4e5969;
  background: #f0f5ff;
  border: 1px solid #bedaff;
  border-radius: 6px;
  padding: 8px 14px;
  line-height: 1.7;
  margin-bottom: 14px;
}

.subhead {
  font-size: 13px;
  font-weight: 600;
  margin-bottom: 8px;
}

.gap-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 12px;
}

.gap-card {
  border: 1px solid #e5e6eb;
  border-radius: 6px;
  padding: 12px;
  background: #fff;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.gap-card.gap-generated {
  border-color: #00b42a;
  background: #f7fff4;
}

.gap-head {
  display: flex;
  align-items: center;
  gap: 6px;
}

.gap-case {
  font-size: 11px;
  color: #722ed1;
}

.gap-question {
  font-size: 13px;
  font-weight: 600;
  line-height: 1.5;
}

.gap-reason {
  font-size: 11px;
  color: #4e5969;
  line-height: 1.5;
  flex: 1;
}

.gap-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.import-layout {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
}

.import-editor :deep(.arco-textarea) {
  font-size: 12px;
}

.candidate-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-bottom: 12px;
}

.candidate-card {
  display: flex;
  gap: 8px;
  align-items: flex-start;
  border: 1px solid #e5e6eb;
  border-left: 3px solid #165dff;
  border-radius: 6px;
  padding: 8px 10px;
  background: #fff;
  cursor: pointer;
}

.candidate-body {
  flex: 1;
  min-width: 0;
}

.candidate-title {
  font-size: 13px;
  font-weight: 600;
  margin-bottom: 4px;
}

.candidate-preview {
  font-size: 11px;
  color: #86909c;
  line-height: 1.5;
}

.import-actions {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.recall-input {
  display: flex;
  gap: 8px;
  align-items: center;
  margin-bottom: 16px;
  flex-wrap: wrap;
}

.hit-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-bottom: 16px;
}

.hit-card {
  border: 1px solid #e5e6eb;
  border-left: 3px solid #165dff;
  border-radius: 6px;
  padding: 10px 12px;
  background: #fff;
}

.hit-head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;
}

.hit-title {
  font-size: 13px;
  font-weight: 600;
  flex: 1;
}

.hit-score {
  font-size: 11px;
  color: #165dff;
  font-weight: 600;
}

.hit-matched {
  display: flex;
  gap: 4px;
  flex-wrap: wrap;
}

.context-preview {
  background: #f7f8fa;
  border: 1px solid #e5e6eb;
  border-radius: 6px;
  padding: 12px;
  font-size: 12px;
  line-height: 1.6;
  white-space: pre-wrap;
  word-break: break-all;
  max-height: 300px;
  overflow: auto;
}

.content-preview {
  background: #f7f8fa;
  border: 1px solid #e5e6eb;
  border-radius: 6px;
  padding: 12px;
  font-size: 12px;
  line-height: 1.7;
  white-space: pre-wrap;
  word-break: break-all;
}

.ref-code {
  font-size: 11px;
  color: #165dff;
  background: #f7f9ff;
  border-radius: 3px;
  padding: 2px 6px;
}

.history-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.history-item {
  display: flex;
  align-items: center;
  gap: 10px;
}

.muted {
  font-size: 12px;
  color: #86909c;
}

.edit-note {
  font-size: 12px;
  color: #4e5969;
  background: #fff7e8;
  border: 1px solid #ffd591;
  border-radius: 4px;
  padding: 8px 10px;
  display: flex;
  align-items: center;
  gap: 6px;
}

.archive-warning {
  font-size: 12px;
  color: #4e5969;
  background: #fff2f2;
  border: 1px solid #fdcdcda3;
  border-radius: 4px;
  padding: 8px 10px;
  margin-bottom: 12px;
  line-height: 1.6;
}
</style>
