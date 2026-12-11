<template>
  <!-- @prd: metadata -->
  <div class="metadata-container">
    <!-- 顶部统计 -->
    <a-row :gutter="16" class="stats-row">
      <a-col :span="6">
        <a-card hoverable @click="handleStatClick('task')">
          <a-statistic title="采集任务" :value="taskStats.total" :value-style="{ color: '#165DFF' }">
            <template #suffix><span style="font-size: 14px; color: #86909c">个</span></template>
          </a-statistic>
          <div class="stat-extra">
            <a-space :size="8">
              <a-tag color="orange" size="small">运行中 {{ taskStats.running }}</a-tag>
              <a-tag color="red" size="small">失败 {{ taskStats.failed }}</a-tag>
            </a-space>
          </div>
        </a-card>
      </a-col>
      <a-col :span="6">
        <a-card hoverable @click="handleStatClick('entity')">
          <a-statistic title="业务实体" :value="entityStats.total" :value-style="{ color: '#722ED1' }">
            <template #suffix><span style="font-size: 14px; color: #86909c">个</span></template>
          </a-statistic>
          <div class="stat-extra">
            <a-space :size="8">
              <a-tag color="green" size="small" title="口径：在统一关系仓库中至少有一条关系">已绑定 {{ entityStats.bound }}</a-tag>
              <a-tag color="gray" size="small" title="口径：在统一关系仓库中无任何关系">孤立 {{ entityStats.unbound }}</a-tag>
            </a-space>
          </div>
        </a-card>
      </a-col>
      <a-col :span="6">
        <a-card>
          <a-statistic title="血缘关系" :value="lineageStats.total" :value-style="{ color: '#00B42A' }">
            <template #suffix><span style="font-size: 14px; color: #86909c">条</span></template>
          </a-statistic>
          <div class="stat-extra">
            <span style="color: #86909c; font-size: 12px">口径：{{ lineageStats.scope }}</span>
          </div>
        </a-card>
      </a-col>
      <a-col :span="6">
        <a-card>
          <a-statistic title="数据标准" :value="standardStats.total" :value-style="{ color: '#FA8C16' }">
            <template #suffix><span style="font-size: 14px; color: #86909c">条</span></template>
          </a-statistic>
          <div class="stat-extra">
            <a-space :size="8">
              <a-tag color="green" size="small" title="口径：状态为 effective 的标准">生效 {{ standardStats.effective }}</a-tag>
              <a-tag color="red" size="small" title="口径：草稿与已废止标准">非生效 {{ standardStats.other }}</a-tag>
            </a-space>
          </div>
        </a-card>
      </a-col>
    </a-row>

    <a-alert v-if="pendingChanges.length" type="warning" :show-icon="false" class="change-tip">
      <template #title>有 {{ pendingChanges.length }} 条在线表字段变更待审批</template>
      <a-button size="small" type="primary" @click="approvalVisible = true">查看并处理</a-button>
    </a-alert>
    <a-modal v-model:visible="approvalVisible" title="在线表字段变更审批" :footer="false" width="720px">
      <a-list size="small" :bordered="false">
        <a-list-item v-for="item in pendingChanges" :key="item.id">
          <a-list-item-meta :title="`${item.tableName}.${item.fieldName}`" :description="item.patchLabel" />
          <template #actions>
            <a-button type="text" size="small" @click="approveChange(item)">通过并应用</a-button>
            <a-button type="text" size="small" status="danger" @click="rejectChange(item)">驳回</a-button>
          </template>
        </a-list-item>
      </a-list>
    </a-modal>

    <!-- 顶层 Tab -->
    <a-tabs v-model:active-key="activeTab" @change="onTabChange">
      <a-tab-pane key="task" title="采集任务">
        <TaskView />
      </a-tab-pane>
      <a-tab-pane key="entity" title="业务实体">
        <EntityView />
      </a-tab-pane>
      <a-tab-pane key="relation" title="实体关系">
        <GraphView v-if="activeTab === 'relation'" />
      </a-tab-pane>
    </a-tabs>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Message } from '@arco-design/web-vue'
import { getMetadataTasks } from '@/mock-dca/metadata-bus'
import { StandardStore } from '@/mock-shared/standard-store'
import { TableCatalogStore } from '@/mock-shared/table-catalog-store'
import { deriveEntities, relationState } from '@/mock-shared/entity-relation-store'
import { changeRequests, setRequestStatus, type MetadataChangeRequest } from '@/mock-shared/metadata-change-request-store'
import { applyApprovedChange } from '@/mock-shared/metadata-field-adapter'
import TaskView from './task/index.vue'
import EntityView from './entity/index.vue'
import GraphView from '../../datamap-demo/components/GraphView.vue'

const route = useRoute()
const router = useRouter()

// Tab 状态 + deep-link (?tab=task / ?tab=entity / ?tab=relation)
const VALID_TABS = ['task', 'entity', 'relation']
const fromQuery = String(route.query.tab ?? '')
const activeTab = ref<string>(VALID_TABS.includes(fromQuery) ? fromQuery : 'task')
watch(() => route.query.tab, (tab) => {
  const next = String(tab ?? '')
  activeTab.value = VALID_TABS.includes(next) ? next : 'task'
})
const onTabChange = (key: string | number) => {
  router.replace({ query: { ...route.query, tab: String(key) } })
}

// 顶部统计：全部改为从权威/统一 store 计算
const tasks = ref(getMetadataTasks())
let taskTimer: number | undefined
onMounted(() => {
  // metadata-bus 是普通数组，定时重取以反映任务状态变化
  taskTimer = window.setInterval(() => { tasks.value = getMetadataTasks() }, 5000)
})
onUnmounted(() => {
  if (taskTimer) {window.clearInterval(taskTimer)}
})

const taskStats = computed(() => ({
  total: tasks.value.length,
  running: tasks.value.filter(t => t.status === 'running').length,
  failed: tasks.value.filter(t => t.status === 'failed').length
}))
const entityStats = computed(() => {
  const entities = deriveEntities()
  const connected = new Set(relationState.value.flatMap(r => [r.src, r.dst]))
  const bound = entities.filter(e => connected.has(e.id)).length
  return { total: entities.length, bound, unbound: entities.length - bound }
})
const lineageStats = computed(() => ({
  total: TableCatalogStore.all().reduce((n, t) => n + (t.downstream?.length || 0), 0),
  scope: '权威目录表级上下游边'
}))
const standardStats = computed(() => {
  const standards = StandardStore.getStandards()
  const effective = standards.filter(s => s.status === 'effective').length
  return { total: standards.length, effective, other: standards.length - effective }
})

// 在线表字段变更审批
const approvalVisible = ref(false)
const pendingChanges = computed(() => changeRequests.value.filter(r => r.status === 'pending'))
function approveChange (request: MetadataChangeRequest) {
  const result = applyApprovedChange(request)
  if (!result.ok) {
    Message.error(result.message)
    return
  }
  setRequestStatus(request.id, 'approved')
  Message.success('变更已通过并应用到元数据')
}
function rejectChange (request: MetadataChangeRequest) {
  setRequestStatus(request.id, 'rejected')
  Message.info('已驳回该变更申请')
}

// 点击统计卡片 → 激活对应 Tab（自动滚动到 Tabs 区域）
const handleStatClick = (key: 'task' | 'entity') => {
  activeTab.value = key
  router.replace({ query: { ...route.query, tab: key } })
}
</script>

<style scoped>
.metadata-container {
  padding: 24px;
  background: var(--subapp-bg-secondary);
  min-height: 100%;
}
.stats-row { margin-bottom: 16px; }
.change-tip { margin-bottom: 16px; }
.stat-extra {
  margin-top: 6px;
  font-size: 12px;
}
</style>
