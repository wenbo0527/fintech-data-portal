<template>
  <div class="external-data-lifecycle">
    <div class="page-header">
      <div class="header-content">
        <div class="header-info">
          <h2>外数生命周期</h2>
          <p class="page-description">统一查看外数引入、上线、评估与归档状态，联动档案与预算监控</p>
        </div>
        <div class="header-actions">
          <a-space>
            <a-button type="outline" @click="$router.push('/budget/monitor')">预算监控</a-button>
            <a-button type="primary" @click="$router.push('/variable-hub/external-data/archive')">外数档案</a-button>
          </a-space>
        </div>
      </div>
    </div>
    <a-grid :cols="6" :col-gap="12" :row-gap="12" class="section-grid nav-grid">
      <a-grid-item>
        <a-card hoverable class="nav-card" @click="goNav('/budget/overview')">
          <div class="nav-title">预算管理</div>
          <div class="nav-sub">总览与监控</div>
        </a-card>
      </a-grid-item>
      <a-grid-item>
        <a-card hoverable class="nav-card" @click="goNav('/variable-hub/external-data/archive')">
          <div class="nav-title">档案管理</div>
          <div class="nav-sub">档案与状态</div>
        </a-card>
      </a-grid-item>
      <a-grid-item>
        <a-card hoverable class="nav-card" @click="goNav('/variable-hub/external-data/evaluation')">
          <div class="nav-title">评估中心</div>
          <div class="nav-sub">报告与结论</div>
        </a-card>
      </a-grid-item>
      <a-grid-item>
        <a-card hoverable class="nav-card" @click="goNav('/variable-hub/external-data/service-scene')">
          <div class="nav-title">服务场景</div>
          <div class="nav-sub">场景与申请</div>
        </a-card>
      </a-grid-item>
      <!-- 外数上台账后的下一环在风险要素侧：补两个出口，避免两个域互不可见 -->
      <a-grid-item>
        <a-card hoverable class="nav-card" @click="goNav('/variable-management')">
          <div class="nav-title">特征清单</div>
          <div class="nav-sub">资产与状态</div>
        </a-card>
      </a-grid-item>
      <a-grid-item>
        <a-card hoverable class="nav-card" @click="goNav('/tasks')">
          <div class="nav-title">任务管理</div>
          <div class="nav-sub">周期评估与效果</div>
        </a-card>
      </a-grid-item>
    </a-grid>
    <div class="section-title">档案状态</div>
    <a-grid :cols="archiveStatusCards.length" :col-gap="12" :row-gap="12" class="section-grid">
      <a-grid-item v-for="card in archiveStatusCards" :key="card.status">
        <a-card hoverable :class="['metric-card', `metric-card--${card.status}`]" @click="goArchive(card.status)">
          <div class="metric-title">{{ card.label }}</div>
          <div class="metric-value">{{ card.count }}</div>
          <div class="metric-sub">点击查看对应档案</div>
        </a-card>
      </a-grid-item>
    </a-grid>

    <div class="section-title">外数状态</div>
    <a-grid :cols="externalStatusCards.length" :col-gap="12" :row-gap="12" class="section-grid">
      <a-grid-item v-for="card in externalStatusCards" :key="card.status">
        <a-card hoverable :class="['metric-card']" @click="goArchive(undefined, card.status)">
          <div class="metric-title">{{ card.label }}</div>
          <div class="metric-value">{{ card.count }}</div>
          <div class="metric-sub">点击查看对应档案</div>
        </a-card>
      </a-grid-item>
    </a-grid>

    <a-grid :cols="2" :col-gap="12" :row-gap="12" class="section-grid">
      <a-grid-item>
        <a-card title="预算燃尽图">
          <a-skeleton :loading="burndownLoading" animation>
            <BudgetBurndownTabs :chart-data="burndownChartData" @granularity-change="onGranularityChange" />
          </a-skeleton>
        </a-card>
      </a-grid-item>
      <a-grid-item>
        <a-card title="待办项">
          <a-skeleton :loading="tasksLoading" animation>
          <a-table :data="todoList" :pagination="false">
            <template #columns>
              <a-table-column title="任务" data-index="taskName" :width="200" />
              <a-table-column title="进度" :width="160">
                <template #cell="{ record }"><a-progress :percent="Number(record.progress||0)" size="small" /></template>
              </a-table-column>
              <a-table-column title="状态" :width="120">
                <template #cell="{ record }"><a-tag :color="taskStatusColor(record.status)">{{ taskStatusLabel(record.status) }}</a-tag></template>
              </a-table-column>
            </template>
            <template #empty><a-empty description="暂无待办项" /></template>
          </a-table>
          </a-skeleton>
        </a-card>
      </a-grid-item>
    </a-grid>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { Message } from '@arco-design/web-vue'
import { useExternalDataStore } from '@/modules/external-data/stores'
import { useRouter } from 'vue-router'
import BudgetBurndownTabs from '@/components/modals/BudgetBurndownTabs.vue'
import {
  ARCHIVE_STATUS_META, ARCHIVE_STATUS_OPTIONS,
  EXTERNAL_STATUS_META, EXTERNAL_STATUS_OPTIONS,
  progressStatusMeta,
  type ArchiveStatus, type ExternalStatus,
} from '../mock/archiveProducts'
const store = useExternalDataStore()
const router = useRouter()

/**
 * 档案状态计数卡：按 archiveStatus 分档，枚举、展示名与列表/详情共用 ARCHIVE_STATUS_META。
 */
const archiveStatusCards = computed(() => {
  const list = Array.isArray(store.products) ? store.products : []
  return ARCHIVE_STATUS_OPTIONS.filter((o) => o.value !== 'all').map((o) => ({
    status: o.value as ArchiveStatus,
    label: ARCHIVE_STATUS_META[o.value as ArchiveStatus].label,
    count: list.filter((p: any) => p.archiveStatus === o.value).length,
  }))
})
/** 外数状态计数卡：按 externalStatus 分档，与档案状态是两个独立维度。 */
const externalStatusCards = computed(() => {
  const list = Array.isArray(store.products) ? store.products : []
  return EXTERNAL_STATUS_OPTIONS.filter((o) => o.value !== 'all').map((o) => ({
    status: o.value as ExternalStatus,
    label: EXTERNAL_STATUS_META[o.value as ExternalStatus].label,
    count: list.filter((p: any) => p.externalStatus === o.value).length,
  }))
})
const burndownChartData = computed(() => store.burndown || [])
const todoList = computed(() => store.tasks || [])
const burndownLoading = computed(() => store.burndownLoading)
const tasksLoading = computed(() => store.tasksLoading)

const load = async () => { try { await store.fetchProducts(); await store.fetchBurndown({ range: 'month' }); await store.fetchTasks(); Message.success('已加载生命周期数据') } catch { Message.error('加载失败') } }
onMounted(load)
const goArchive = (status?: string, externalStatus?: string) => {
  const query: Record<string, string> = {}
  if (status) query.status = status
  if (externalStatus) query.externalStatus = externalStatus
  router.push({ path: '/variable-hub/external-data/archive', query })
}
const goNav = (path: string) => { router.push(path) }
const onGranularityChange = async (g: 'month' | 'quarter') => { await store.fetchBurndown({ range: g }) }
/** 待办任务状态：展示名与色取 PROGRESS_STATUS_META，与档案详情页生命周期页签同一字典 */
const taskStatusLabel = (s?: string) => progressStatusMeta(s)?.label || s || '—'
const taskStatusColor = (s?: string) => progressStatusMeta(s)?.color || 'gray'
</script>

<style scoped>
.metric-value { font-size: 28px; font-weight: 600; }
.metric-sub { color: var(--color-text-2); margin-top: 4px; }
.metric-title { font-weight: 600; margin-bottom: 6px; }
.page-header { margin-bottom: 12px; }
.header-content { display: flex; align-items: center; justify-content: space-between; }
.header-info h2 { margin: 0 0 4px; }
.page-description { color: var(--color-text-2); }
.section-grid { margin-top: 12px; }
.section-title { margin-top: 16px; font-weight: 600; color: var(--color-text-1); }
.nav-grid { margin-top: 12px; }
.nav-card { cursor: pointer; border: none; }
.nav-title { font-weight: 600; margin-bottom: 4px; }
.nav-sub { color: var(--color-text-2); }
</style>
