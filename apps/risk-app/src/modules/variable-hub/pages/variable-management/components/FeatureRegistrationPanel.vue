<template>
  <div class="feature-registration-panel">
    <a-card class="registration-card">
      <template #title>
        <div class="panel-header">
          <div class="header-left">
            <span>特征注册</span>
            <a-tag color="arcoblue" size="small" style="margin-left: 8px">特征中心入口</a-tag>
            <span class="header-hint">注册流程沿用特征中心，列表口径已对齐特征清单</span>
          </div>
          <div class="header-right">
            <a-space>
              <a-dropdown>
                <a-button type="primary" size="small">
                  <template #icon><icon-plus /></template>
                  新建
                  <template #suffix><icon-down /></template>
                </a-button>
                <template #content>
                  <a-doption @click="registerVisible = true">
                    <template #icon><icon-plus /></template>
                    注册特征
                  </a-doption>
                  <a-doption @click="quickRegisterVisible = true">
                    <template #icon><icon-plus /></template>
                    快速注册
                  </a-doption>
                  <a-doption @click="importVisible = true">
                    <template #icon><icon-upload /></template>
                    批量导入
                  </a-doption>
                </template>
              </a-dropdown>
            </a-space>
          </div>
        </div>
      </template>

      <a-form :model="filterForm" layout="inline" class="registration-filter">
        <a-form-item label="特征名称">
          <a-input v-model="filterForm.name" placeholder="请输入特征名称" allow-clear @change="handleFilterChange" />
        </a-form-item>
        <a-form-item label="特征类型">
          <a-select v-model="filterForm.type" placeholder="全部类型" allow-clear @change="handleFilterChange">
            <a-option v-for="opt in VARIABLE_TYPE_OPTIONS" :key="opt.value" :value="opt.value">{{ opt.label }}</a-option>
          </a-select>
        </a-form-item>
        <a-form-item label="状态">
          <a-select v-model="filterForm.status" placeholder="全部状态" allow-clear @change="handleFilterChange">
            <a-option v-for="opt in VARIABLE_STATUS_OPTIONS" :key="opt.value" :value="opt.value">{{ opt.label }}</a-option>
          </a-select>
        </a-form-item>
        <a-form-item label="模型类型">
          <a-select v-model="filterForm.modelType" placeholder="全部模型" allow-clear @change="handleFilterChange">
            <a-option v-for="opt in MODEL_TYPE_OPTIONS" :key="opt.value" :value="opt.value">{{ opt.label }}</a-option>
          </a-select>
        </a-form-item>
        <a-form-item>
          <a-space>
            <a-button type="primary" @click="loadData">
              <template #icon><icon-search /></template>
              搜索
            </a-button>
            <a-button @click="handleReset">重置</a-button>
          </a-space>
        </a-form-item>
      </a-form>

      <div class="registration-stats">
        <a-row :gutter="12">
          <a-col :span="6"><div class="reg-stat"><span class="reg-stat-value">{{ stats.totalFeatures }}</span><span class="reg-stat-label">总特征数</span></div></a-col>
          <a-col :span="6"><div class="reg-stat"><span class="reg-stat-value">{{ stats.activeFeatures }}</span><span class="reg-stat-label">已发布</span></div></a-col>
          <a-col :span="6"><div class="reg-stat"><span class="reg-stat-value">{{ stats.pendingFeatures }}</span><span class="reg-stat-label">待审核</span></div></a-col>
          <a-col :span="6"><div class="reg-stat"><span class="reg-stat-value">{{ stats.expiredFeatures }}</span><span class="reg-stat-label">已过期</span></div></a-col>
        </a-row>
      </div>

      <a-table
        :data="featureList"
        :columns="columns"
        :loading="loading"
        :pagination="pagination"
        row-key="id"
        @page-change="handlePageChange"
      >
        <template #name="{ record }">
          <a-link @click="handleViewDetail(record)">{{ record.name }}</a-link>
        </template>
        <template #type="{ record }">
          <a-tag :color="record.typeColor">{{ record.typeLabel }}</a-tag>
        </template>
        <template #status="{ record }">
          <a-tag :color="record.statusColor">{{ record.statusLabel }}</a-tag>
        </template>
        <template #modelType="{ record }">
          {{ record.modelTypeLabel }}
        </template>
        <template #riskCategory="{ record }">
          <a-tag v-if="record.riskCategory" :color="riskCategoryColor(record.riskCategory)" size="small">
            {{ record.riskCategoryLabel }}
          </a-tag>
          <span v-else class="placeholder">—</span>
        </template>
        <template #createTime="{ record }">
          {{ formatDate(record.createTime) }}
        </template>
        <template #actions="{ record }">
          <a-space>
            <a-button type="text" size="small" @click="handleViewDetail(record)">查看</a-button>
            <a-button type="text" size="small" @click="handleEdit(record)">编辑</a-button>
          </a-space>
        </template>
      </a-table>
    </a-card>

    <QuickRegisterDrawer v-model:visible="quickRegisterVisible" @success="handleRegistered" />
    <RegisterDrawer v-model:visible="registerVisible" @success="handleRegistered" />
    <ImportDrawer v-model:visible="importVisible" @success="handleRegistered" />
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { Message } from '@arco-design/web-vue'
import { featureAPI } from '@/modules/offline-model/api'
import { riskCategoryColor } from '@/modules/variable-hub/constants/riskCategoryMap'
import {
  adaptFeatureList, toFeatureType, formatDate,
  VARIABLE_TYPE_OPTIONS, VARIABLE_STATUS_OPTIONS, MODEL_TYPE_OPTIONS
} from '../adapters/featureCenterAdapter'
import QuickRegisterDrawer from '@/modules/offline-model/pages/featureCenter/components/QuickRegisterDrawer.vue'
import RegisterDrawer from '@/modules/offline-model/pages/featureCenter/components/RegisterDrawer.vue'
import ImportDrawer from '@/modules/offline-model/pages/featureCenter/components/ImportDrawer.vue'

const router = useRouter()

const loading = ref(false)
const quickRegisterVisible = ref(false)
const registerVisible = ref(false)
const importVisible = ref(false)

const stats = ref({ totalFeatures: 0, activeFeatures: 0, pendingFeatures: 0, expiredFeatures: 0 })

const filterForm = reactive({ name: '', type: '', status: '', modelType: '' })
const pagination = reactive({ current: 1, pageSize: 10, total: 0, showTotal: true, showJumper: true, showPageSize: true })

const columns = [
  { title: '特征名称', dataIndex: 'name', slotName: 'name', width: 180 },
  { title: '特征编码', dataIndex: 'code', width: 150 },
  { title: '特征类型', dataIndex: 'type', slotName: 'type', width: 100 },
  { title: '品类', dataIndex: 'riskCategory', slotName: 'riskCategory', width: 110 },
  { title: '支持模型类型', dataIndex: 'modelType', slotName: 'modelType', width: 140 },
  { title: '描述', dataIndex: 'description', ellipsis: true, tooltip: true },
  { title: '状态', dataIndex: 'status', slotName: 'status', width: 100 },
  { title: '创建时间', dataIndex: 'createTime', slotName: 'createTime', width: 170 },
  { title: '创建人', dataIndex: 'creator', width: 100 },
  { title: '操作', slotName: 'actions', width: 120, fixed: 'right' }
]

const rawList = ref([])
const featureList = computed(() => adaptFeatureList(rawList.value))

onMounted(() => {
  loadData()
  loadStats()
})

const buildQuery = () => ({
  ...filterForm,
  type: toFeatureType(filterForm.type),
  page: pagination.current,
  pageSize: pagination.pageSize
})

const loadData = async () => {
  loading.value = true
  try {
    let response
    if (filterForm.modelType) {
      response = await featureAPI.getFeaturesByModelType(filterForm.modelType, buildQuery())
    } else {
      response = await featureAPI.getFeatures(buildQuery())
    }
    if (response.success) {
      rawList.value = response.data.data || []
      pagination.total = response.data.total || 0
    } else {
      Message.error({ content: response.message || '加载数据失败', duration: 6000 })
    }
  } catch (error) {
    Message.error({ content: '加载数据失败: ' + error.message, duration: 6000 })
  } finally {
    loading.value = false
  }
}

const loadStats = async () => {
  try {
    const res = await featureAPI.getFeatureStats()
    if (res.success) {
      stats.value = {
        totalFeatures: res.data.totalFeatures,
        activeFeatures: res.data.activeFeatures,
        pendingFeatures: res.data.pendingFeatures,
        expiredFeatures: res.data.expiredFeatures
      }
    }
  } catch (error) {
    console.error('获取统计数据失败:', error)
  }
}

const handleFilterChange = () => {
  pagination.current = 1
  loadData()
}

const handleReset = () => {
  filterForm.name = ''
  filterForm.type = ''
  filterForm.status = ''
  filterForm.modelType = ''
  pagination.current = 1
  loadData()
}

const handlePageChange = (page) => {
  pagination.current = page
  loadData()
}

const handleRegistered = () => {
  loadData()
  loadStats()
}

const handleViewDetail = (record) => {
  router.push(`/model-offline-analysis/feature-center/detail/${record.id}`)
}

const handleEdit = (record) => {
  router.push(`/model-offline-analysis/feature-center/edit/${record.id}`)
}
</script>

<style scoped lang="less">
.feature-registration-panel {
  .registration-card {
    margin-bottom: 24px;
  }

  .panel-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    width: 100%;

    .header-left {
      display: flex;
      align-items: center;
      gap: 6px;

      .header-hint {
        margin-left: 8px;
        color: var(--color-text-3);
        font-size: 12px;
        font-weight: normal;
      }
    }
  }

  .registration-filter {
    margin-bottom: 20px;
  }

  .registration-stats {
    margin-bottom: 20px;

    .reg-stat {
      display: flex;
      flex-direction: column;
      align-items: center;
      padding: 12px 0;
      border-radius: 6px;
      background: var(--color-fill-1);

      .reg-stat-value {
        font-size: 20px;
        font-weight: 600;
        line-height: 1.3;
      }

      .reg-stat-label {
        margin-top: 4px;
        color: var(--color-text-3);
        font-size: 12px;
      }
    }
  }

  .placeholder {
    color: var(--color-text-4);
  }
}
</style>
