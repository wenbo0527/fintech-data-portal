<template>
  <div class="equity-management-page">
    <PageHeader
      title="股权管理"
      sub-title="股权查询记录统一台账 · 支持手动获取与结果下载"
    />

    <div class="page-body">
      <a-row :gutter="16" class="stat-row">
        <a-col :span="8">
          <a-card :bordered="false" class="stat-card">
            <div class="stat-label">查询记录总数</div>
            <div class="stat-value">{{ records.length }}</div>
            <div class="stat-hint">当前台账全部查询记录</div>
          </a-card>
        </a-col>
        <a-col :span="8">
          <a-card :bordered="false" class="stat-card">
            <div class="stat-label">今日查询</div>
            <div class="stat-value">{{ todayCount }}</div>
            <div class="stat-hint">{{ today }}</div>
          </a-card>
        </a-col>
        <a-col :span="8">
          <a-card :bordered="false" class="stat-card">
            <div class="stat-label">手动获取</div>
            <div class="stat-value">{{ manualCount }}</div>
            <div class="stat-hint">由用户主动触发的查询</div>
          </a-card>
        </a-col>
      </a-row>

      <a-card class="list-card">
        <template #title>
          <div class="card-title">
            <span>查询记录</span>
            <a-tag color="arcoblue" size="small">{{ filteredRecords.length }} 条</a-tag>
          </div>
        </template>
        <template #extra>
          <a-space>
            <a-button type="primary" @click="openFetchModal()">
              <template #icon><IconRefresh /></template>
              手动获取
            </a-button>
            <a-button :loading="downloading" @click="handleDownload">
              <template #icon><IconDownload /></template>
              下载记录
            </a-button>
          </a-space>
        </template>

        <a-form layout="inline" class="filter-form" :model="filters">
          <a-form-item label="查询日期">
            <a-range-picker
              v-model="dateRange"
              style="width: 240px"
              format="YYYY-MM-DD"
              value-format="YYYY-MM-DD"
              allow-clear
            />
          </a-form-item>
          <a-form-item label="查询方式">
            <a-select
              v-model="filters.method"
              placeholder="全部方式"
              style="width: 150px"
              allow-clear
            >
              <a-option v-for="method in methodOptions" :key="method" :value="method">
                {{ method }}
              </a-option>
            </a-select>
          </a-form-item>
          <a-form-item label="查询主体">
            <a-input-search
              v-model="filters.subject"
              placeholder="搜索主体名称或编码"
              style="width: 220px"
              allow-clear
            />
          </a-form-item>
          <a-form-item>
            <a-button @click="resetFilters">重置</a-button>
          </a-form-item>
        </a-form>

        <a-table
          :columns="columns"
          :data="filteredRecords"
          :loading="loading"
          :pagination="{ pageSize: 8, showTotal: true }"
          row-key="id"
        >
          <template #date="{ record }">
            <span class="date-cell">{{ record.date }}</span>
          </template>
          <template #method="{ record }">
            <a-tag :color="methodColor(record.method)" size="small">
              {{ record.method }}
            </a-tag>
          </template>
          <template #subject="{ record }">
            <div class="subject-cell">
              <a-avatar :size="28" class="subject-avatar">
                {{ record.subject.charAt(0) }}
              </a-avatar>
              <div>
                <div class="subject-name">{{ record.subject }}</div>
                <div class="subject-code">{{ record.creditCode }}</div>
              </div>
            </div>
          </template>
          <template #actions="{ record }">
            <a-space>
              <a-button type="text" size="small" @click="downloadRecord(record)">
                <template #icon><IconDownload /></template>
                下载
              </a-button>
              <a-button type="text" size="small" @click="openFetchModal(record)">
                <template #icon><IconRefresh /></template>
                重新获取
              </a-button>
            </a-space>
          </template>
        </a-table>
      </a-card>
    </div>

    <a-modal
      v-model:visible="fetchModalVisible"
      :title="fetchModalTitle"
      ok-text="获取"
      cancel-text="取消"
      :ok-loading="fetching"
      @ok="submitManualFetch"
      @cancel="resetFetchForm"
    >
      <a-alert
        type="info"
        message="统一征信代码与企业名称二选一，至少填写一项；同时填写时优先按统一征信代码获取。"
        class="fetch-tip"
      />
      <a-form :model="fetchForm" layout="vertical" class="fetch-form">
        <a-form-item label="统一征信代码（二选一）">
          <a-input
            v-model="fetchForm.creditCode"
            placeholder="请输入统一征信代码"
            allow-clear
          />
        </a-form-item>
        <a-form-item label="企业名称（二选一）">
          <a-input
            v-model="fetchForm.enterpriseName"
            placeholder="请输入企业完整名称"
            allow-clear
          />
        </a-form-item>
      </a-form>
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { Message } from '@arco-design/web-vue'
import { IconDownload, IconRefresh } from '@arco-design/web-vue/es/icon'
import { saveAs } from 'file-saver'
import PageHeader from '@/components-dca/common/PageHeader.vue'

interface EquityRecord {
  id: string
  date: string
  method: string
  subject: string
  creditCode: string
}

function formatDate(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function formatDateTime(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${formatDate(date)} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

const today = formatDate(new Date())

const methodOptions = ['接口查询', '批量查询', '人工查询', '定时同步', '手动获取']

const records = ref<EquityRecord[]>([
  { id: 'EQ-20261201-01', date: `${today} 09:32`, method: '接口查询', subject: '华信资本管理有限公司', creditCode: 'ENT-91310000MA1K38XY7B' },
  { id: 'EQ-20261130-04', date: '2026-11-30 16:18', method: '批量查询', subject: '启明股权投资中心', creditCode: 'ENT-91110108MA01B7Q42C' },
  { id: 'EQ-20261130-03', date: '2026-11-30 11:05', method: '人工查询', subject: '恒通产业发展集团', creditCode: 'ENT-91330100MA2H0P3X5D' },
  { id: 'EQ-20261129-02', date: '2026-11-29 14:47', method: '定时同步', subject: '远景新能源科技股份公司', creditCode: 'ENT-91440300MA5F9K1L8E' },
  { id: 'EQ-20261128-06', date: '2026-11-28 10:23', method: '接口查询', subject: '中汇金融服务集团有限公司', creditCode: 'ENT-91310115MA1K3N7P2F' },
  { id: 'EQ-20261127-05', date: '2026-11-27 15:56', method: '手动获取', subject: '瑞丰供应链管理公司', creditCode: 'ENT-91350200MA2X8R4T6G' },
  { id: 'EQ-20261126-01', date: '2026-11-26 09:14', method: '批量查询', subject: '云启数字经济研究院', creditCode: 'ENT-91110105MA01Y6W3H' },
  { id: 'EQ-20261125-03', date: '2026-11-25 17:02', method: '接口查询', subject: '海纳智能制造有限公司', creditCode: 'ENT-91320000MA1M7B9Q4J' }
])

const columns = [
  { title: '查询日期', dataIndex: 'date', slotName: 'date', width: 180 },
  { title: '查询方式', dataIndex: 'method', slotName: 'method', width: 140 },
  { title: '查询主体', dataIndex: 'subject', slotName: 'subject' },
  { title: '操作', dataIndex: 'actions', slotName: 'actions', width: 180 }
]

const filters = reactive({ method: '', subject: '' })
const dateRange = ref<string[]>([])
const loading = ref(false)
const fetching = ref(false)
const downloading = ref(false)

const fetchModalVisible = ref(false)
const fetchModalTitle = ref('手动获取股权信息')
const fetchForm = reactive({ creditCode: '', enterpriseName: '' })
let fetchTargetId: string | null = null

const filteredRecords = computed(() => {
  const [start, end] = dateRange.value
  const keyword = filters.subject.trim().toLowerCase()
  return records.value.filter((record) => {
    const day = record.date.slice(0, 10)
    if (start && day < start) {
      return false
    }
    if (end && day > end) {
      return false
    }
    if (filters.method && record.method !== filters.method) {
      return false
    }
    if (keyword && !`${record.subject}${record.creditCode}`.toLowerCase().includes(keyword)) {
      return false
    }
    return true
  })
})

const todayCount = computed(() => records.value.filter((item) => item.date.slice(0, 10) === today).length)
const manualCount = computed(() => records.value.filter((item) => item.method === '手动获取').length)

function methodColor(method: string): string {
  const map: Record<string, string> = {
    '接口查询': 'arcoblue',
    '批量查询': 'purple',
    '人工查询': 'orange',
    '定时同步': 'green',
    '手动获取': 'cyan'
  }
  return map[method] || 'gray'
}

function resetFilters() {
  filters.method = ''
  filters.subject = ''
  dateRange.value = []
}

function openFetchModal(record?: EquityRecord) {
  fetchTargetId = record?.id ?? null
  fetchModalTitle.value = record ? '重新获取股权信息' : '手动获取股权信息'
  fetchForm.creditCode = record?.creditCode ?? ''
  fetchForm.enterpriseName = record?.subject ?? ''
  fetchModalVisible.value = true
}

function resetFetchForm() {
  fetchForm.creditCode = ''
  fetchForm.enterpriseName = ''
  fetchTargetId = null
  fetchModalTitle.value = '手动获取股权信息'
}

function submitManualFetch() {
  const code = fetchForm.creditCode.trim()
  const name = fetchForm.enterpriseName.trim()
  if (!code && !name) {
    Message.warning('统一征信代码与企业名称至少填写一项')
    return
  }

  fetching.value = true
  window.setTimeout(() => {
    const existing = fetchTargetId
      ? records.value.find((item) => item.id === fetchTargetId)
      : records.value.find((item) => {
        if (code) {
          return item.creditCode === code
        }
        return item.subject === name
      })
    if (existing) {
      existing.date = formatDateTime(new Date())
      existing.method = '手动获取'
      Message.success(`已手动获取「${existing.subject}」的股权信息`)
    } else {
      records.value.unshift({
        id: `EQ-${Date.now()}`,
        date: formatDateTime(new Date()),
        method: '手动获取',
        subject: name || code,
        creditCode: code || '-'
      })
      Message.success(`已手动获取「${name || code}」的股权信息`)
    }
    fetching.value = false
    fetchModalVisible.value = false
    resetFetchForm()
  }, 900)
}

function escapeCsv(value: string): string {
  return `"${String(value).replace(/"/g, '""')}"`
}

function downloadRows(rows: EquityRecord[], fileName: string) {
  const header = ['查询日期', '查询方式', '查询主体', '统一征信代码']
  const lines = [
    header.map(escapeCsv).join(','),
    ...rows.map((row) => [row.date, row.method, row.subject, row.creditCode].map(escapeCsv).join(','))
  ]
  const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], { type: 'text/csv;charset=utf-8' })
  saveAs(blob, fileName)
}

function downloadRecord(record: EquityRecord) {
  downloadRows([record], `股权查询记录_${record.subject}_${record.date.slice(0, 10)}.csv`)
  Message.success('已下载当前查询记录')
}

function handleDownload() {
  const rows = filteredRecords.value
  if (!rows.length) {
    Message.warning('暂无可下载的查询记录')
    return
  }
  downloading.value = true
  window.setTimeout(() => {
    downloadRows(rows, `股权管理查询记录_${today}.csv`)
    downloading.value = false
    Message.success(`已下载 ${rows.length} 条查询记录`)
  }, 300)
}
</script>

<style scoped>
.equity-management-page {
  min-height: 100%;
}

.page-body {
  padding: 0 24px 24px;
}

.stat-row {
  margin-bottom: 16px;
}

.stat-card :deep(.arco-card-body) {
  padding: 18px 20px;
}

.stat-label {
  color: var(--color-text-3);
  font-size: 13px;
}

.stat-value {
  margin-top: 6px;
  color: var(--color-text-1);
  font-size: 28px;
  font-weight: 600;
  line-height: 1.2;
}

.stat-hint {
  margin-top: 6px;
  color: var(--color-text-4);
  font-size: 12px;
}

.list-card :deep(.arco-card-header) {
  border-bottom: 1px solid var(--color-border-2);
}

.card-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 16px;
  font-weight: 600;
}

.filter-form {
  padding: 4px 0 16px;
}

.date-cell {
  color: var(--color-text-2);
  font-variant-numeric: tabular-nums;
}

.subject-cell {
  display: flex;
  align-items: center;
  gap: 10px;
}

.subject-avatar {
  flex-shrink: 0;
  background: #e8f3ff;
  color: #165dff;
  font-size: 13px;
}

.subject-name {
  color: var(--color-text-1);
  font-weight: 500;
}

.subject-code {
  margin-top: 2px;
  color: var(--color-text-4);
  font-size: 12px;
}

.fetch-tip {
  margin-bottom: 16px;
}

.fetch-form {
  padding-top: 4px;
}
</style>
