<template>
  <div class="rule-library">
    <div class="page-header">
      <div>
        <h2>质量规则库</h2>
        <p>规则治理与整改跟踪（Demo · localStorage 持久化）；校验引擎仍由任务实例驱动</p>
      </div>
      <a-button type="primary" @click="openCreate">新增规则</a-button>
    </div>

    <a-row :gutter="16" class="stat-row">
      <a-col :span="6"><a-card><a-statistic title="规则总数" :value="stats.total" /></a-card></a-col>
      <a-col :span="6"><a-card><a-statistic title="启用中" :value="stats.active" :value-style="{ color: '#00B42A' }" /></a-card></a-col>
      <a-col :span="6"><a-card><a-statistic title="最近不一致" :value="stats.inconsistent" :value-style="{ color: '#F53F3F' }" /></a-card></a-col>
      <a-col :span="6"><a-card><a-statistic title="待整改" :value="stats.pending" :value-style="{ color: '#FF7D00' }" /></a-card></a-col>
    </a-row>

    <a-card class="table-card">
      <a-row :gutter="8" style="margin-bottom: 16px">
        <a-col :span="6">
          <a-input v-model="keyword" placeholder="搜索规则 / 字段 / 表" allow-clear />
        </a-col>
        <a-col :span="5">
          <a-select v-model="filterDimension" placeholder="质量维度" allow-clear>
            <a-option v-for="dim in QUALITY_DIMENSIONS" :key="dim" :value="dim">
              {{ QUALITY_DIM_LABELS[dim] }}
            </a-option>
          </a-select>
        </a-col>
        <a-col :span="5">
          <a-select v-model="filterRemediation" placeholder="整改状态" allow-clear>
            <a-option v-for="(label, key) in REMEDIATION_LABEL" :key="key" :value="key">{{ label }}</a-option>
          </a-select>
        </a-col>
        <a-col :span="4">
          <a-button @click="resetFilters">重置</a-button>
        </a-col>
      </a-row>

      <a-table :data="filteredRules" :pagination="{ pageSize: 10, showTotal: true }" :scroll="{ x: 1500 }">
        <template #columns>
          <a-table-column title="规则编号" data-index="id" :width="120" />
          <a-table-column title="规则名称" data-index="name" :width="180" ellipsis tooltip />
          <a-table-column title="质量维度" :width="100">
            <template #cell="{ record }">
              <a-tag :color="QUALITY_DIM_COLORS[record.dimension]">{{ QUALITY_DIM_LABELS[record.dimension] }}</a-tag>
            </template>
          </a-table-column>
          <a-table-column title="校验类型" :width="90">
            <template #cell="{ record }">{{ record.type === 'count' ? '条数比对' : '求和比对' }}</template>
          </a-table-column>
          <a-table-column title="校验字段" :width="180">
            <template #cell="{ record }">{{ record.sourceField }} → {{ record.targetField }}</template>
          </a-table-column>
          <a-table-column title="所属表" data-index="tableName" :width="160" ellipsis tooltip />
          <a-table-column title="阈值" :width="80">
            <template #cell="{ record }">{{ record.threshold }}%</template>
          </a-table-column>
          <a-table-column title="最近结果" :width="100">
            <template #cell="{ record }">
              <a-tag :color="record.lastResult === 'consistent' ? 'green' : record.lastResult === 'never' ? 'gray' : 'red'">
                {{ QUALITY_RESULT_LABEL[record.lastResult] }}
              </a-tag>
            </template>
          </a-table-column>
          <a-table-column title="整改状态" :width="130">
            <template #cell="{ record }">
              <a-select
                :model-value="record.remediation"
                size="small"
                @change="(value: any) => setRemediation(record, value)"
              >
                <a-option v-for="(label, key) in REMEDIATION_LABEL" :key="key" :value="key">{{ label }}</a-option>
              </a-select>
            </template>
          </a-table-column>
          <a-table-column title="启用" :width="90">
            <template #cell="{ record }">
              <a-switch :model-value="record.status === 'active'" size="small" @change="() => toggleRule(record)" />
            </template>
          </a-table-column>
          <a-table-column title="操作" :width="120" fixed="right">
            <template #cell="{ record }">
              <a-space :size="4">
                <a-button type="text" size="small" @click="openEdit(record)">编辑</a-button>
                <a-button type="text" size="small" status="danger" @click="removeRule(record)">删除</a-button>
              </a-space>
            </template>
          </a-table-column>
        </template>
      </a-table>
    </a-card>

    <a-modal v-model:visible="formVisible" :title="editingId ? '编辑规则' : '新增规则'" @ok="submitRule">
      <a-form :model="form" layout="vertical">
        <a-form-item label="规则名称" required><a-input v-model="form.name" /></a-form-item>
        <a-row :gutter="12">
          <a-col :span="12">
            <a-form-item label="校验类型">
              <a-select v-model="form.type">
                <a-option value="count">条数比对</a-option>
                <a-option value="sum">求和比对</a-option>
              </a-select>
            </a-form-item>
          </a-col>
          <a-col :span="12">
            <a-form-item label="质量维度">
              <a-select v-model="form.dimension">
                <a-option v-for="dim in QUALITY_DIMENSIONS" :key="dim" :value="dim">{{ QUALITY_DIM_LABELS[dim] }}</a-option>
              </a-select>
            </a-form-item>
          </a-col>
        </a-row>
        <a-form-item label="所属表" required><a-input v-model="form.tableName" placeholder="如 dim_user" /></a-form-item>
        <a-row :gutter="12">
          <a-col :span="12">
            <a-form-item label="源字段"><a-input v-model="form.sourceField" /></a-form-item>
          </a-col>
          <a-col :span="12">
            <a-form-item label="目标字段"><a-input v-model="form.targetField" /></a-form-item>
          </a-col>
        </a-row>
        <a-row :gutter="12">
          <a-col :span="12">
            <a-form-item label="阈值（%）"><a-input-number v-model="form.threshold" :min="0" :max="100" style="width: 100%" /></a-form-item>
          </a-col>
          <a-col :span="12">
            <a-form-item label="责任人"><a-input v-model="form.owner" /></a-form-item>
          </a-col>
        </a-row>
      </a-form>
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { Message, Modal } from '@arco-design/web-vue'
import {
  QUALITY_DIMENSIONS, QUALITY_DIM_LABELS, QUALITY_DIM_COLORS
} from '@/mock-dca/api/dataQuality'
import {
  QualityRuleStore, REMEDIATION_LABEL, QUALITY_RESULT_LABEL,
  type QualityRuleItem, type RemediationStatus
} from '@/mock-shared/quality-rule-store'

const keyword = ref('')
const filterDimension = ref<string | undefined>(undefined)
const filterRemediation = ref<RemediationStatus | undefined>(undefined)
const formVisible = ref(false)
const editingId = ref('')
const form = reactive({
  name: '', type: 'count' as QualityRuleItem['type'],
  dimension: 'consistency' as QualityRuleItem['dimension'],
  sourceField: '', targetField: '', tableName: '', threshold: 90, owner: '数据治理者'
})

const rules = computed(() => QualityRuleStore.all())
const stats = computed(() => QualityRuleStore.stats())
const filteredRules = computed(() => {
  const kw = keyword.value.trim().toLowerCase()
  return rules.value.filter(rule => {
    if (filterDimension.value && rule.dimension !== filterDimension.value) {return false}
    if (filterRemediation.value && rule.remediation !== filterRemediation.value) {return false}
    if (!kw) {return true}
    return [rule.id, rule.name, rule.sourceField, rule.targetField, rule.tableName]
      .some(v => String(v || '').toLowerCase().includes(kw))
  })
})

const resetFilters = () => {
  keyword.value = ''
  filterDimension.value = undefined
  filterRemediation.value = undefined
}
const setRemediation = (rule: QualityRuleItem, value: RemediationStatus) => {
  QualityRuleStore.setRemediation(rule.id, value)
  Message.success(`整改状态已更新为「${REMEDIATION_LABEL[value]}」`)
}
const toggleRule = (rule: QualityRuleItem) => {
  QualityRuleStore.toggle(rule.id)
  Message.success(rule.status === 'active' ? '规则已停用' : '规则已启用')
}
const openCreate = () => {
  editingId.value = ''
  Object.assign(form, {
    name: '', type: 'count', dimension: 'consistency', sourceField: '', targetField: '',
    tableName: '', threshold: 90, owner: '数据治理者'
  })
  formVisible.value = true
}
const openEdit = (rule: QualityRuleItem) => {
  editingId.value = rule.id
  Object.assign(form, {
    name: rule.name, type: rule.type, dimension: rule.dimension,
    sourceField: rule.sourceField, targetField: rule.targetField,
    tableName: rule.tableName, threshold: rule.threshold, owner: rule.owner
  })
  formVisible.value = true
}
const submitRule = () => {
  if (!form.name.trim() || !form.tableName.trim()) {
    Message.warning('请填写规则名称与所属表')
    return
  }
  const payload = {
    name: form.name.trim(),
    type: form.type,
    dimension: form.dimension,
    sourceField: form.sourceField.trim(),
    targetField: form.targetField.trim(),
    tableName: form.tableName.trim(),
    threshold: form.threshold,
    owner: form.owner.trim() || '数据治理者',
    status: 'active' as const,
    taskId: editingId.value ? (QualityRuleStore.byId(editingId.value)?.taskId || '') : 'MANUAL',
    lastResult: 'never' as const,
    remediation: 'none' as const,
    updatedAt: ''
  }
  if (editingId.value) {
    QualityRuleStore.update(editingId.value, payload)
    Message.success('规则已更新')
  } else {
    QualityRuleStore.create(payload)
    Message.success('规则已新增')
  }
  formVisible.value = false
}
const removeRule = (rule: QualityRuleItem) => {
  Modal.confirm({
    title: '删除规则',
    content: `确认删除「${rule.name}」？该操作仅影响规则库，不影响已运行实例。`,
    onOk: () => {
      QualityRuleStore.remove(rule.id)
      Message.success('规则已移出规则库')
    }
  })
}
</script>

<style scoped>
.rule-library { padding: 24px; }
.page-header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 20px; }
.page-header h2 { margin: 0 0 6px 0; font-size: 22px; }
.page-header p { margin: 0; color: var(--color-text-3); font-size: 13px; }
.stat-row { margin-bottom: 16px; }
.table-card { min-height: 480px; }
</style>
