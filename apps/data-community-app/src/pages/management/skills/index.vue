<template>
  <div class="skills-page">
    <a-card class="header-card" :bordered="false">
      <div class="header-row">
        <div>
          <div class="header-title">
            技能维护
            <a-tag color="blue" size="small">Skill over MCP</a-tag>
            <a-tag color="green" size="small">任务剧本 · 版本化 · 审核 · 校验</a-tag>
          </div>
          <div class="header-desc">
            MCP 提供原子能力（Tools / Resources / Prompts），Skill 把复合员工意图编排成可复用剧本。
            Skill 不重复实现能力：工具白名单必须在注册中心存在，知识只引用不复制，写操作不绕过 dryRun 与人工确认。
          </div>
        </div>
        <a-space>
          <a-button type="outline" @click="goKnowledge">
            <template #icon><icon-book /></template>
            知识维护
          </a-button>
          <a-button type="outline" @click="goBlueprint">
            <template #icon><icon-eye /></template>
            体系蓝图
          </a-button>
        </a-space>
      </div>
    </a-card>

    <!-- 数字社区能力类型谱系 -->
    <a-card class="section-card" title="数字社区能力类型谱系（从员工任务视角）" :bordered="false">
      <div class="capability-grid">
        <div v-for="c in capabilityTypes" :key="c.category" class="capability-card" :style="{ borderTopColor: c.tone }">
          <div class="cap-name">{{ c.name }}</div>
          <div class="cap-tasks">{{ c.tasks }}</div>
          <div class="cap-layer">{{ c.layer }}</div>
        </div>
      </div>
      <div class="capability-note">
        <icon-info-circle />
        当前 MCP 注册中心已覆盖检索 / 指标定义 / 指标查询 / 权限申请 / 告警确认；
        <b>客户洞察、血缘图谱、质量校验、上下架操作</b>仍是空白——Skill 层先以已注册工具编排，空白能力注册后即可补充剧本。
      </div>
    </a-card>

    <!-- 统计 -->
    <div class="stats-row">
      <div class="stat-card">
        <div class="stat-value">{{ skills.length }}</div>
        <div class="stat-label">Skill 总数</div>
      </div>
      <div v-for="s in statusStats" :key="s.status" class="stat-card">
        <div class="stat-value" :style="{ color: s.color }">{{ s.count }}</div>
        <div class="stat-label">{{ s.label }}</div>
      </div>
    </div>

    <a-card class="section-card" :bordered="false">
      <div class="toolbar">
        <a-select v-model="categoryFilter" placeholder="全部能力类型" allow-clear style="width: 150px">
          <a-option v-for="(label, category) in CATEGORY_LABELS" :key="category" :value="category">{{ label }}</a-option>
        </a-select>
        <a-select v-model="statusFilter" placeholder="全部状态" allow-clear style="width: 130px">
          <a-option v-for="(label, status) in STATUS_LABELS" :key="status" :value="status">{{ label }}</a-option>
        </a-select>
        <a-input-search v-model="keyword" placeholder="搜索名称 / 触发词 / 工具" style="width: 240px" allow-clear />
        <div class="toolbar-spacer" />
        <a-button type="primary" @click="openCreate">
          <template #icon><icon-plus /></template>
          新建 Skill
        </a-button>
      </div>

      <a-table :data="filteredSkills" :pagination="{ pageSize: 8 }" size="medium">
        <template #columns>
          <a-table-column title="名称" :width="200">
            <template #cell="{ record }">
              <a-link @click="openDetail(record)">{{ record.name }}</a-link>
              <div class="skill-id">{{ record.id }}</div>
            </template>
          </a-table-column>
          <a-table-column title="类型" :width="110">
            <template #cell="{ record }">
              <a-tag :color="CATEGORY_COLORS[record.category]" size="small">{{ CATEGORY_LABELS[record.category] }}</a-tag>
            </template>
          </a-table-column>
          <a-table-column title="触发词" ellipsis>
            <template #cell="{ record }">
              <a-space wrap size="mini">
                <a-tag v-for="t in record.triggers.slice(0, 3)" :key="t" size="small" color="gray">{{ t }}</a-tag>
              </a-space>
            </template>
          </a-table-column>
          <a-table-column title="MCP 工具" :width="180">
            <template #cell="{ record }">
              <a-space wrap size="mini">
                <a-tag v-for="t in record.allowedTools" :key="t" size="small" color="arcoblue">{{ t }}</a-tag>
              </a-space>
            </template>
          </a-table-column>
          <a-table-column title="版本" :width="70">
            <template #cell="{ record }"><code>v{{ record.version }}</code></template>
          </a-table-column>
          <a-table-column title="状态" :width="85">
            <template #cell="{ record }">
              <a-tag :color="STATUS_COLORS[record.status]" size="small">{{ STATUS_LABELS[record.status] }}</a-tag>
            </template>
          </a-table-column>
          <a-table-column title="操作" :width="220">
            <template #cell="{ record }">
              <a-space size="mini">
                <a-link v-if="record.status === 'draft'" @click="submitForReview(record)">提交审核</a-link>
                <a-link v-if="record.status === 'pending'" @click="approve(record)">通过</a-link>
                <a-link v-if="record.status === 'pending'" @click="reject(record)">驳回</a-link>
                <a-link v-if="record.status === 'published'" @click="openPlan(record)">执行计划</a-link>
                <a-link v-if="record.status === 'published'" @click="openArchive(record)">归档</a-link>
                <a-link v-if="record.status !== 'archived'" @click="openRevise(record)">修订</a-link>
                <a-link @click="openDetail(record)">详情</a-link>
              </a-space>
            </template>
          </a-table-column>
        </template>
      </a-table>
    </a-card>

    <!-- 详情抽屉 -->
    <a-drawer v-model:visible="drawerVisible" :title="detailSkill?.name" :width="640" unmount-on-close>
      <template v-if="detailSkill">
        <a-space wrap style="margin-bottom: 14px">
          <a-tag :color="CATEGORY_COLORS[detailSkill.category]">{{ CATEGORY_LABELS[detailSkill.category] }}</a-tag>
          <a-tag :color="STATUS_COLORS[detailSkill.status]">{{ STATUS_LABELS[detailSkill.status] }}</a-tag>
          <a-tag>v{{ detailSkill.version }}</a-tag>
        </a-space>
        <p class="detail-desc">{{ detailSkill.description }}</p>

        <div class="subhead">校验结果（对齐 skill-registry validateSkill）</div>
        <div class="validation-list">
          <template v-if="detailIssues.length === 0">
            <a-tag color="green">校验通过：工具已注册、引用有效、模板参数已声明</a-tag>
          </template>
          <div v-for="(issue, i) in detailIssues" :key="i" class="issue-row">
            <a-tag :color="issue.level === 'error' ? 'red' : 'orange'" size="small">{{ issue.code }}</a-tag>
            <span>{{ issue.message }}</span>
          </div>
        </div>

        <div class="subhead" style="margin-top: 16px">执行步骤（编排 MCP 原子能力）</div>
        <div class="step-list">
          <div v-for="step in detailSkill.steps" :key="step.id" class="step-card">
            <div class="step-head">
              <a-tag color="arcoblue" size="small">{{ REGISTERED_TOOLS[step.tool]?.layer ?? '?' }}</a-tag>
              <code>{{ step.tool }}</code>
              <span class="step-id">{{ step.id }}</span>
            </div>
            <div class="step-desc">{{ step.description }}</div>
            <pre class="step-args">{{ JSON.stringify(step.args, null, 2) }}</pre>
            <div class="step-meta">
              <a-tag v-for="s in REGISTERED_TOOLS[step.tool]?.scopes ?? []" :key="s" size="small" color="gray">{{ s }}</a-tag>
              <a-tag v-if="REGISTERED_TOOLS[step.tool]?.dryRun" size="small" color="orange">dryRun 门禁</a-tag>
              <a-tag size="small" color="green">捕获：{{ step.captures.join(', ') || '无' }}</a-tag>
            </div>
          </div>
        </div>

        <div class="subhead" style="margin-top: 16px">知识引用（只引用不复制）</div>
        <a-space wrap>
          <code v-for="r in detailSkill.knowledgeRefs" :key="r" class="ref-code">{{ r }}</code>
          <span v-if="detailSkill.knowledgeRefs.length === 0" class="muted">无</span>
        </a-space>

        <div class="subhead" style="margin-top: 16px">输出模板</div>
        <pre class="content-preview">{{ detailSkill.outputTemplate }}</pre>
      </template>
    </a-drawer>

    <!-- 执行计划抽屉 -->
    <a-drawer v-model:visible="planVisible" title="执行计划预览（Skill → MCP 调用序列）" :width="680" unmount-on-close>
      <template v-if="planSkill">
        <div class="tab-hint">
          执行计划不绕过 MCP Server 的认证与 scope 校验：每步都带上注册中心查出的 scopes 与 dryRun 标记，
          实际调用仍由 McpServer 逐一授权。写操作必须 human-in-the-loop。
        </div>
        <div class="subhead">输入参数</div>
        <div class="plan-inputs">
          <div v-for="input in planSkill.inputs" :key="input.name" class="plan-input">
            <label>{{ input.name }}{{ input.required ? ' *' : '' }}</label>
            <a-input v-model="planInput[input.name]" :placeholder="input.example ?? input.description" size="small" />
          </div>
        </div>

        <div class="subhead" style="margin-top: 16px">展开的调用序列（{{ planCalls.length }} 步）</div>
        <div class="plan-list">
          <div v-for="call in planCalls" :key="call.seq" class="plan-card">
            <div class="plan-head">
              <a-tag color="blue" size="small">#{{ call.seq }}</a-tag>
              <code>{{ call.tool }}</code>
              <span class="muted">{{ call.layer }}</span>
              <a-tag v-if="call.requiresDryRun" color="orange" size="small">dryRun</a-tag>
            </div>
            <div class="step-desc">{{ call.description }}</div>
            <pre class="step-args">{{ JSON.stringify(call.args, null, 2) }}</pre>
            <div class="step-meta">
              <a-tag v-for="s in call.scopes" :key="s" size="small" color="gray">{{ s }}</a-tag>
            </div>
          </div>
        </div>

        <div class="subhead" style="margin-top: 16px">输出模板（步骤输出在运行时填充）</div>
        <pre class="content-preview">{{ planSkill.outputTemplate }}</pre>
      </template>
    </a-drawer>

    <!-- 修订 / 新建 -->
    <a-modal v-model:visible="editVisible" :title="editingId ? '修订 Skill（产生新版本草稿）' : '新建 Skill'" :width="560" @ok="saveEdit" @cancel="editVisible = false">
      <a-form layout="vertical">
        <a-form-item label="名称" required><a-input v-model="editForm.name" /></a-form-item>
        <a-form-item label="描述（何时使用）" required><a-textarea v-model="editForm.description" :auto-size="{ minRows: 2, maxRows: 4 }" /></a-form-item>
        <a-form-item label="触发词（逗号分隔）" required><a-input v-model="editForm.triggers" placeholder="例如：查指标, 趋势, 指标值" /></a-form-item>
        <a-form-item label="能力类型">
          <a-select v-model="editForm.category">
            <a-option v-for="(label, category) in CATEGORY_LABELS" :key="category" :value="category">{{ label }}</a-option>
          </a-select>
        </a-form-item>
      </a-form>
      <div class="edit-note">
        <icon-info-circle />
        Skill 的步骤与工具白名单在 packages/skill-registry 中维护；此处演示元信息修订（版本 +0.1.0 → 草稿 → 重新审核）。
      </div>
    </a-modal>

    <!-- 归档 -->
    <a-modal v-model:visible="archiveVisible" title="归档 Skill" :width="460" @ok="confirmArchive" @cancel="archiveVisible = false">
      <div class="archive-warning">归档而非删除：必须指定替代 Skill，旧版本不可再生成执行计划。</div>
      <a-select v-model="archiveReplacement" placeholder="选择替代 Skill" style="width: 100%">
        <a-option v-for="s in archiveCandidates" :key="s.id" :value="s.id">{{ s.name }}（{{ s.id }}）</a-option>
      </a-select>
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed } from 'vue'
import { useRouter } from 'vue-router'
import { Message } from '@arco-design/web-vue'
import { IconBook, IconEye, IconPlus, IconInfoCircle } from '@arco-design/web-vue/es/icon'
import {
  CATEGORY_LABELS, CATEGORY_COLORS, STATUS_LABELS, STATUS_COLORS,
  REGISTERED_TOOLS, capabilityTypes, createSeedSkills, validateSkillItem, buildPlan, bumpVersion
} from './data'
import type { SkillItem, SkillCategory, SkillStatus } from './data'

const router = useRouter()
const REVIEWER = 'demo-reviewer'

const skills = ref<SkillItem[]>(createSeedSkills())
const historyMap = reactive<Record<string, SkillItem[]>>(
  Object.fromEntries(skills.value.map(s => [s.id, [{ ...s }]]))
)

const categoryFilter = ref<SkillCategory | undefined>()
const statusFilter = ref<SkillStatus | undefined>()
const keyword = ref('')

const statusStats = computed(() => {
  const counts: Record<SkillStatus, { count: number; color: string }> = {
    draft: { count: 0, color: '#86909c' },
    pending: { count: 0, color: '#ff7d00' },
    published: { count: 0, color: '#00b42a' },
    archived: { count: 0, color: '#f53f3f' }
  }
  for (const s of skills.value) counts[s.status].count++
  return (Object.keys(counts) as SkillStatus[]).map(status => ({ status, label: STATUS_LABELS[status], ...counts[status] }))
})

const filteredSkills = computed(() => {
  const kw = keyword.value.trim().toLowerCase()
  return skills.value.filter(s => {
    if (categoryFilter.value && s.category !== categoryFilter.value) return false
    if (statusFilter.value && s.status !== statusFilter.value) return false
    if (!kw) return true
    return s.name.toLowerCase().includes(kw) || s.id.toLowerCase().includes(kw) ||
      s.triggers.some(t => t.toLowerCase().includes(kw)) || s.allowedTools.some(t => t.toLowerCase().includes(kw))
  })
})

/* 状态机 */
function submitForReview(s: SkillItem) {
  s.status = 'pending'; s.updatedAt = Date.now(); historyMap[s.id]?.push({ ...s })
  Message.success(`${s.name} 已提交审核`)
}
function approve(s: SkillItem) {
  s.status = 'published'; s.reviewedBy = REVIEWER; s.reviewedAt = Date.now(); s.updatedAt = Date.now()
  historyMap[s.id]?.push({ ...s })
  Message.success(`${s.name} 已发布，可生成执行计划`)
}
function reject(s: SkillItem) {
  s.status = 'draft'; s.updatedAt = Date.now(); historyMap[s.id]?.push({ ...s })
  Message.warning(`${s.name} 已驳回至草稿`)
}

const archiveVisible = ref(false)
const archivingSkill = ref<SkillItem>()
const archiveReplacement = ref<string>()
const archiveCandidates = computed(() => skills.value.filter(s => s.status === 'published' && s.id !== archivingSkill.value?.id))
function openArchive(s: SkillItem) {
  archivingSkill.value = s; archiveReplacement.value = undefined; archiveVisible.value = true
}
function confirmArchive() {
  if (!archivingSkill.value || !archiveReplacement.value) {
    Message.error('归档必须指定替代 Skill'); return
  }
  const s = archivingSkill.value
  s.status = 'archived'; s.replacement = archiveReplacement.value; s.updatedAt = Date.now()
  historyMap[s.id]?.push({ ...s })
  archiveVisible.value = false
  Message.success(`${s.name} 已归档，替代 → ${s.replacement}`)
}

/* 详情 */
const drawerVisible = ref(false)
const detailSkill = ref<SkillItem>()
const detailIssues = computed(() => detailSkill.value ? validateSkillItem(detailSkill.value) : [])
function openDetail(s: SkillItem) { detailSkill.value = s; drawerVisible.value = true }

/* 执行计划 */
const planVisible = ref(false)
const planSkill = ref<SkillItem>()
const planInput = reactive<Record<string, string>>({})
const planCalls = computed(() => planSkill.value ? buildPlan(planSkill.value, planInput) : [])
function openPlan(s: SkillItem) {
  planSkill.value = s
  for (const k of Object.keys(planInput)) delete planInput[k]
  for (const input of s.inputs) planInput[input.name] = ''
  planVisible.value = true
}

/* 修订 / 新建 */
const editVisible = ref(false)
const editingId = ref<string | undefined>()
const editForm = reactive({ name: '', description: '', triggers: '', category: 'analysis' as SkillCategory })
function openRevise(s: SkillItem) {
  editingId.value = s.id
  editForm.name = s.name; editForm.description = s.description
  editForm.triggers = s.triggers.join(', '); editForm.category = s.category
  editVisible.value = true
}
function openCreate() {
  editingId.value = undefined
  editForm.name = ''; editForm.description = ''; editForm.triggers = ''; editForm.category = 'analysis'
  editVisible.value = true
}
function saveEdit() {
  if (!editForm.name.trim() || !editForm.description.trim() || !editForm.triggers.trim()) {
    Message.error('名称 / 描述 / 触发词不能为空'); return
  }
  const triggers = editForm.triggers.split(/[,，]/).map(t => t.trim()).filter(Boolean)
  if (editingId.value) {
    const s = skills.value.find(x => x.id === editingId.value)
    if (!s) return
    s.name = editForm.name; s.description = editForm.description
    s.triggers = triggers; s.category = editForm.category
    s.version = bumpVersion(s.version); s.status = 'draft'; s.updatedAt = Date.now()
    historyMap[s.id]?.push({ ...s })
    Message.success(`修订已保存：${s.name} → v${s.version}（草稿，需重新审核）`)
  } else {
    const now = Date.now()
    const id = `skill-${now.toString(36)}`
    skills.value.unshift({
      id, name: editForm.name, description: editForm.description, triggers,
      version: '0.1.0', status: 'draft', owner: REVIEWER, category: editForm.category,
      allowedTools: ['get_metric_definition'], knowledgeRefs: [],
      inputs: [{ name: 'query', description: '查询关键词', required: true }],
      steps: [{ id: 'lookup', tool: 'get_metric_definition', description: '查询指标定义', args: { code: '{{input.query}}' }, captures: ['definition'] }],
      outputTemplate: '结果：{{steps.lookup.output.definition}}',
      source: 'manual', createdAt: now, updatedAt: now
    })
    historyMap[id] = [{ ...skills.value[0]! }]
    Message.success(`已创建 ${editForm.name}（草稿，步骤与白名单请在 skill-registry 中补充）`)
  }
  editVisible.value = false
}

function goKnowledge() { router.push({ name: 'knowledge-maintain' }) }
function goBlueprint() { router.push({ name: 'mcp-blueprint' }) }
</script>

<style scoped>
.skills-page { padding: 16px; display: flex; flex-direction: column; gap: 16px; }
.header-card :deep(.arco-card-body) { padding: 16px 20px; }
.header-row { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; }
.header-title { font-size: 18px; font-weight: 600; display: flex; align-items: center; gap: 8px; margin-bottom: 8px; }
.header-desc { font-size: 13px; color: #4e5969; line-height: 1.7; max-width: 780px; }
.section-card { border-radius: 6px; }
.capability-grid { display: grid; grid-template-columns: repeat(7, 1fr); gap: 8px; }
.capability-card { border: 1px solid #e5e6eb; border-top: 3px solid; border-radius: 6px; padding: 10px; background: #fff; }
.cap-name { font-size: 12px; font-weight: 600; margin-bottom: 6px; }
.cap-tasks { font-size: 10px; color: #4e5969; line-height: 1.5; min-height: 42px; }
.cap-layer { font-size: 10px; color: #165dff; font-weight: 600; margin-top: 6px; }
.capability-note { font-size: 12px; color: #4e5969; background: #f0f5ff; border: 1px solid #bedaff; border-radius: 6px; padding: 8px 12px; margin-top: 12px; display: flex; gap: 6px; align-items: center; line-height: 1.6; }
.stats-row { display: grid; grid-template-columns: repeat(5, 1fr); gap: 12px; }
.stat-card { background: #fff; border: 1px solid #e5e6eb; border-radius: 6px; padding: 14px; text-align: center; }
.stat-value { font-size: 24px; font-weight: 700; color: #165dff; }
.stat-label { font-size: 12px; color: #86909c; margin-top: 4px; }
.toolbar { display: flex; gap: 8px; align-items: center; margin-bottom: 12px; }
.toolbar-spacer { flex: 1; }
.skill-id { font-size: 10px; color: #86909c; margin-top: 2px; }
.detail-desc { font-size: 13px; color: #4e5969; line-height: 1.7; margin: 0 0 16px; }
.subhead { font-size: 13px; font-weight: 600; margin-bottom: 8px; }
.validation-list { display: flex; flex-direction: column; gap: 6px; }
.issue-row { display: flex; align-items: center; gap: 8px; font-size: 12px; color: #4e5969; }
.step-list, .plan-list { display: flex; flex-direction: column; gap: 10px; }
.step-card, .plan-card { border: 1px solid #e5e6eb; border-left: 3px solid #165dff; border-radius: 6px; padding: 10px 12px; background: #fff; }
.step-head, .plan-head { display: flex; align-items: center; gap: 8px; margin-bottom: 6px; }
.step-head code, .plan-head code { font-size: 12px; color: #165dff; font-weight: 600; }
.step-id { margin-left: auto; font-size: 10px; color: #86909c; }
.step-desc { font-size: 12px; color: #4e5969; margin-bottom: 6px; }
.step-args, .content-preview { background: #f7f8fa; border: 1px solid #e5e6eb; border-radius: 4px; padding: 8px; font-size: 11px; line-height: 1.5; white-space: pre-wrap; word-break: break-all; margin: 0 0 6px; }
.step-meta { display: flex; gap: 4px; flex-wrap: wrap; }
.ref-code { font-size: 11px; color: #165dff; background: #f7f9ff; border-radius: 3px; padding: 3px 6px; }
.muted { font-size: 11px; color: #86909c; }
.tab-hint { font-size: 12px; color: #4e5969; background: #f0f5ff; border: 1px solid #bedaff; border-radius: 6px; padding: 8px 12px; line-height: 1.7; margin-bottom: 14px; }
.plan-inputs { display: flex; flex-direction: column; gap: 8px; }
.plan-input { display: flex; align-items: center; gap: 8px; }
.plan-input label { width: 110px; font-size: 12px; color: #4e5969; }
.plan-input :deep(.arco-input-wrapper) { flex: 1; }
.edit-note { font-size: 12px; color: #4e5969; background: #fff7e8; border: 1px solid #ffd591; border-radius: 4px; padding: 8px 10px; display: flex; gap: 6px; align-items: center; }
.archive-warning { font-size: 12px; color: #4e5969; background: #fff2f2; border: 1px solid #fdcdcda3; border-radius: 4px; padding: 8px 10px; margin-bottom: 12px; line-height: 1.6; }
</style>
