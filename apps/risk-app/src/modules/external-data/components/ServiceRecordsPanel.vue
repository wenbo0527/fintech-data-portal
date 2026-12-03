<template>
  <a-card class="detail-card" :bordered="false">
    <template #title>服务记录</template>
    <a-tabs v-model:active-key="activeTab" class="service-record-tabs">
      <!-- 线上策略调用：按月展示调用量 -->
      <a-tab-pane key="onlineStrategy" title="线上策略调用">
        <div class="sub-toolbar">
          <a-radio-group v-model="monthRange" type="button" size="small">
            <a-radio :value="6">近 6 个月</a-radio>
            <a-radio :value="12">近 12 个月</a-radio>
          </a-radio-group>
        </div>
        <a-alert type="info" style="margin-bottom: 16px;">
          展示当前外数档案被线上策略按月调用的调用量；数据按档案与月份稳定派生，刷新不跳变。
        </a-alert>
        <div class="summary-row">
          <div class="summary-item">
            <div class="summary-label">本期调用总量</div>
            <div class="summary-value">{{ fmt(totalCalls) }}<span class="summary-unit">次</span></div>
          </div>
          <div class="summary-item">
            <div class="summary-label">月均调用量</div>
            <div class="summary-value">{{ fmt(avgCalls) }}<span class="summary-unit">次</span></div>
          </div>
          <div class="summary-item">
            <div class="summary-label">本月调用量</div>
            <div class="summary-value">{{ fmt(currentMonthCalls) }}<span class="summary-unit">次</span></div>
          </div>
          <div class="summary-item">
            <div class="summary-label">本月环比</div>
            <div class="summary-value" :class="momClass(currentMom)">{{ momText(currentMom) }}</div>
          </div>
        </div>
        <div ref="chartRef" class="call-chart" />
        <a-table class="monthly-table" :data="monthlyCalls" :pagination="false" :scroll="{ x: 'max-content' }">
          <template #columns>
            <a-table-column title="月份" :width="140">
              <template #cell="{ record }">{{ record.month }}</template>
            </a-table-column>
            <a-table-column title="调用量" :width="160">
              <template #cell="{ record }">{{ fmt(record.callCount) }} 次</template>
            </a-table-column>
            <a-table-column title="成功率" :width="120">
              <template #cell="{ record }">{{ record.successRate }}%</template>
            </a-table-column>
            <a-table-column title="环比">
              <template #cell="{ record }">
                <span :class="momClass(record.mom)">{{ momText(record.mom) }}</span>
              </template>
            </a-table-column>
          </template>
        </a-table>
      </a-tab-pane>

      <!-- 数据服务调用：沿用原有服务记录表格 -->
      <a-tab-pane key="dataService" title="数据服务调用">
        <div class="sub-toolbar">
          <a-radio-group v-model="typeFilter" type="button" size="small">
            <a-radio value="">全部</a-radio>
            <a-radio value="online">在线调用</a-radio>
            <a-radio value="offline">离线回溯</a-radio>
          </a-radio-group>
        </div>
        <a-alert type="info" style="margin-bottom: 16px;">
          记录来自「服务场景入口」发起的在线调用与离线回溯申请，按当前外数档案关联筛选。
        </a-alert>
        <a-table :data="records" :pagination="{ pageSize: 10, showTotal: true }" :scroll="{ x: 'max-content' }">
          <template #columns>
            <a-table-column title="服务类型" :width="130">
              <template #cell="{ record }">
                <a-tag :color="serviceTypeColor(record.serviceType)" size="small">{{ serviceTypeLabel(record.serviceType) }}</a-tag>
              </template>
            </a-table-column>
            <a-table-column title="记录发起时间" :width="180">
              <template #cell="{ record }">{{ formatDateTime(record.createdAt) }}</template>
            </a-table-column>
            <a-table-column title="样本条数" :width="130">
              <template #cell="{ record }">{{ record.sampleCount ? Number(record.sampleCount).toLocaleString('zh-CN') : '—' }}</template>
            </a-table-column>
            <a-table-column title="申请说明">
              <template #cell="{ record }"><span class="record-desc">{{ record.description || '—' }}</span></template>
            </a-table-column>
            <a-table-column title="状态" :width="100">
              <template #cell="{ record }">
                <a-tag :color="statusColor(record.status)" size="small">{{ statusLabel(record.status) }}</a-tag>
              </template>
            </a-table-column>
            <a-table-column title="完成日期" :width="140">
              <template #cell="{ record }">{{ formatDate(record.completedAt) }}</template>
            </a-table-column>
          </template>
          <template #empty><a-empty description="暂无关联的服务记录" /></template>
        </a-table>
      </a-tab-pane>
    </a-tabs>
  </a-card>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, watch, nextTick } from 'vue'
import { useExternalDataStore } from '../stores'
import DateUtils from '@/utils/dateUtils'
import { hashUnit } from '../mock/stableHash'
import { safeInitECharts, safeDisposeChart } from '@/utils/echartsUtils'

type MonthlyCall = { month: string; callCount: number; successRate: number; mom: number | null }

const props = defineProps<{ productId?: string; productCode?: string; interfaceNo?: string; productName?: string }>()
const store = useExternalDataStore()
const typeFilter = ref('')
const activeTab = ref('onlineStrategy')
const monthRange = ref<6 | 12>(12)
const chartRef = ref<HTMLElement | null>(null)
let chart: any = null
let resizeObserver: ResizeObserver | null = null

onMounted(async () => {
  if (!store.services.length) await store.fetchServices()
  await nextTick()
  if (chartRef.value) {
    // 父级 TAB 可能尚未激活，容器从 0 尺寸变为可见时再初始化/自适应
    resizeObserver = new ResizeObserver(() => {
      if (activeTab.value !== 'onlineStrategy') return
      if (chartRef.value && chartRef.value.getBoundingClientRect().width > 0) {
        if (!chart) void renderChart()
        else chart.resize()
      }
    })
    resizeObserver.observe(chartRef.value)
  }
  if (activeTab.value === 'onlineStrategy') void renderChart()
})

onUnmounted(() => {
  resizeObserver?.disconnect()
  resizeObserver = null
  if (chart) void safeDisposeChart(chart)
  chart = null
})

const fmt = (n?: number) => Number(n || 0).toLocaleString('zh-CN')
const momText = (v?: number | null) => v == null ? '—' : `${v > 0 ? '+' : ''}${v.toFixed(1)}%`
const momClass = (v?: number | null) => v == null ? '' : v >= 0 ? 'trend-up' : 'trend-down'

/** 最近 n 个自然月（含当月），YYYY-MM */
function recentMonths(n: number): string[] {
  const out: string[] = []
  const d = new Date()
  for (let i = n - 1; i >= 0; i--) {
    const m = new Date(d.getFullYear(), d.getMonth() - i, 1)
    out.push(`${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, '0')}`)
  }
  return out
}

/** 按档案 + 月份稳定散列派生线上策略月度调用量，避免刷新跳变 */
const monthlyCalls = computed<MonthlyCall[]>(() => {
  const key = props.productId || props.productCode || props.interfaceNo || props.productName || 'archive'
  const rows = recentMonths(monthRange.value).map((month, idx) => {
    const seed = `${key}|strategy-call|${month}`
    return {
      month,
      callCount: Math.floor(8000 + hashUnit(`${seed}|count`) * 9000 + idx * 700),
      successRate: Number((96 + hashUnit(`${seed}|success`) * 3.5).toFixed(1)),
      mom: null as number | null,
    }
  })
  rows.forEach((row, idx) => {
    if (idx > 0 && rows[idx - 1].callCount > 0) {
      row.mom = Number((((row.callCount - rows[idx - 1].callCount) / rows[idx - 1].callCount) * 100).toFixed(1))
    }
  })
  return rows
})

const totalCalls = computed(() => monthlyCalls.value.reduce((sum, row) => sum + row.callCount, 0))
const avgCalls = computed(() => Math.round(totalCalls.value / (monthlyCalls.value.length || 1)))
const currentMonthCalls = computed(() => monthlyCalls.value[monthlyCalls.value.length - 1]?.callCount || 0)
const currentMom = computed(() => monthlyCalls.value[monthlyCalls.value.length - 1]?.mom ?? null)

watch([activeTab, monthRange, monthlyCalls], () => {
  if (activeTab.value === 'onlineStrategy') void renderChart()
})

const renderChart = async () => {
  await nextTick()
  if (activeTab.value !== 'onlineStrategy' || !chartRef.value) return
  if (!chart) {
    chart = await safeInitECharts(chartRef)
    if (!chart) return
  }
  const rows = monthlyCalls.value
  chart.setOption({
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      valueFormatter: (value: any) => `${fmt(Number(value))} 次`,
    },
    grid: { left: 64, right: 24, top: 32, bottom: 48 },
    xAxis: {
      type: 'category',
      data: rows.map((row) => row.month),
      axisLabel: { rotate: rows.length > 6 ? 30 : 0, color: '#86909C' },
      axisLine: { lineStyle: { color: '#C9CDD4' } },
    },
    yAxis: {
      type: 'value',
      name: '调用量（次）',
      nameTextStyle: { color: '#86909C', padding: [0, 0, 0, 32] },
      axisLabel: { color: '#86909C', formatter: (value: number) => value >= 10000 ? `${(value / 10000).toFixed(1)}万` : String(value) },
      splitLine: { lineStyle: { type: 'dashed', color: '#E5E6EB' } },
    },
    series: [{
      name: '调用量',
      type: 'bar',
      barMaxWidth: 36,
      data: rows.map((row) => row.callCount),
      itemStyle: { borderRadius: [4, 4, 0, 0] },
      label: {
        show: rows.length <= 6,
        position: 'top',
        color: '#4E5969',
        formatter: (params: any) => fmt(Number(params.value)),
      },
    }],
  })
}

const formatDateTime = (v?: string) => { try { return v ? DateUtils.formatDateTime(v) : '—' } catch { return v || '—' } }
const formatDate = (v?: string) => { try { return v ? DateUtils.formatDateTime(v).slice(0, 10) : '—' } catch { return v || '—' } }

const serviceTypeLabel = (t?: string) => String(t || '').includes('回溯') ? '离线回溯' : String(t || '').includes('调用') ? '在线调用' : t || '—'
const serviceTypeColor = (t?: string) => String(t || '').includes('回溯') ? 'purple' : 'arcoblue'

const STATUS_META: Record<string, { label: string; color: string }> = {
  draft: { label: '草稿', color: 'gray' },
  approving: { label: '审批中', color: 'orange' },
  executing: { label: '执行中', color: 'blue' },
  completed: { label: '已完成', color: 'green' },
  rejected: { label: '已驳回', color: 'red' },
}
const statusLabel = (s?: string) => STATUS_META[String(s || '')]?.label || s || '—'
const statusColor = (s?: string) => STATUS_META[String(s || '')]?.color || 'gray'

/** 按档案 id / productCode / 接口号 / 名称反查服务记录；在线/离线按类型关键字二分 */
const records = computed(() => {
  const keys = [props.productId, props.productCode, props.interfaceNo, props.productName].filter(Boolean).map(String)
  return (store.services || []).filter((s: any) => {
    const related = [
      s.relatedProductId,
      ...(Array.isArray(s.relatedProductIds) ? s.relatedProductIds : []),
      ...(Array.isArray(s.relatedProduct) ? s.relatedProduct : [s.relatedProduct]),
    ].filter(Boolean).map(String)
    if (!keys.some((k) => related.some((r) => r === k || r.includes(k) || k.includes(r)))) return false
    const type = String(s.serviceType || '')
    if (typeFilter.value === 'online' && !/调用/.test(type)) return false
    if (typeFilter.value === 'offline' && !/回溯/.test(type)) return false
    return true
  }).sort((a: any, b: any) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
})
</script>

<style scoped>
.service-record-tabs { margin-top: 4px; }
.sub-toolbar { display: flex; justify-content: flex-end; margin-bottom: 12px; }
.summary-row { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 16px; }
.summary-item { padding: 12px 16px; background: var(--color-fill-1); border-radius: 6px; }
.summary-label { font-size: 12px; color: var(--color-text-3); }
.summary-value { margin-top: 4px; font-size: 20px; font-weight: 600; color: var(--color-text-1); }
.summary-unit { margin-left: 4px; font-size: 12px; font-weight: 400; color: var(--color-text-3); }
.call-chart { width: 100%; height: 320px; margin-bottom: 16px; }
.monthly-table { margin-top: 8px; }
.record-desc { display: inline-block; max-width: 420px; line-height: 1.5; color: var(--color-text-2); }
.trend-up { color: #00B42A; }
.trend-down { color: #F53F3F; }
</style>
