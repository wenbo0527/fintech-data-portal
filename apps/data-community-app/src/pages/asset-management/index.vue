<template>
  <div class="asset-management">
    <div class="page-header">
      <h1>数据治理工作台</h1>
      <p class="page-description">管理域统一入口 · 统计与待办均来自本地 Mock 数据</p>
    </div>

    <a-row :gutter="24" class="overview-section">
      <a-col :span="6">
        <a-card class="stat-card" hoverable @click="go('/management/lifecycle')">
          <div class="stat-content">
            <div class="stat-icon table-icon"><IconStorage /></div>
            <div class="stat-info">
              <div class="stat-number">{{ catalogStats.total }}</div>
              <div class="stat-label">在册表资产</div>
            </div>
          </div>
        </a-card>
      </a-col>
      <a-col :span="6">
        <a-card class="stat-card" hoverable @click="go('/management/metadata?tab=relation')">
          <div class="stat-content">
            <div class="stat-icon external-icon"><IconLink /></div>
            <div class="stat-info">
              <div class="stat-number">{{ catalogStats.online }}</div>
              <div class="stat-label">已上线表</div>
            </div>
          </div>
        </a-card>
      </a-col>
      <a-col :span="6">
        <a-card class="stat-card" hoverable @click="go('/management/business-concept')">
          <div class="stat-content">
            <div class="stat-icon metric-icon"><IconBarChart /></div>
            <div class="stat-info">
              <div class="stat-number">{{ entityCount }}</div>
              <div class="stat-label">业务实体</div>
            </div>
          </div>
        </a-card>
      </a-col>
      <a-col :span="6">
        <a-card class="stat-card" hoverable @click="go('/management/data-standard/standards')">
          <div class="stat-content">
            <div class="stat-icon batch-icon"><IconSettings /></div>
            <div class="stat-info">
              <div class="stat-number">{{ standardCount }}</div>
              <div class="stat-label">数据标准</div>
            </div>
          </div>
        </a-card>
      </a-col>
    </a-row>

    <a-row :gutter="24" class="overview-section">
      <a-col :span="16">
        <a-card title="待我处理">
          <a-list size="small" :bordered="false">
            <a-list-item v-for="todo in todos" :key="todo.key">
              <a-list-item-meta :title="todo.title" :description="todo.desc" />
              <template #actions>
                <a-tag :color="todo.count ? 'orange' : 'green'">{{ todo.count }}</a-tag>
                <a-button type="text" size="small" @click="go(todo.path)">处理</a-button>
              </template>
            </a-list-item>
          </a-list>
        </a-card>
      </a-col>
      <a-col :span="8">
        <a-card title="最近变更">
          <a-list v-if="recentChanges.length" size="small" :bordered="false">
            <a-list-item v-for="(item, index) in recentChanges" :key="`${item.table}-${index}`">
              <a-list-item-meta :title="item.action" :description="`${item.table} · ${item.actor || '系统'}`" />
              <template #actions><span class="muted-time">{{ item.ts }}</span></template>
            </a-list-item>
          </a-list>
          <a-empty v-else description="暂无变更记录" />
        </a-card>
      </a-col>
    </a-row>

    <div class="modules-section">
      <a-row :gutter="24">
        <a-col v-for="entry in quickEntries" :key="entry.title" :span="8">
          <a-card class="module-card" hoverable @click="go(entry.path)">
            <div class="module-header">
              <div class="module-icon" :class="entry.iconClass"><component :is="entry.icon" /></div>
              <div class="module-title">
                <h3>{{ entry.title }}</h3>
                <p>{{ entry.desc }}</p>
              </div>
            </div>
            <div class="module-features">
              <a-tag v-for="tag in entry.tags" :key="tag">{{ tag }}</a-tag>
            </div>
          </a-card>
        </a-col>
      </a-row>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import {
  IconStorage, IconLink, IconBarChart, IconSettings, IconApps
} from '@arco-design/web-vue/es/icon'
import { TableCatalogStore } from '@/mock-shared/table-catalog-store'
import { StandardStore } from '@/mock-shared/standard-store'
import { deriveEntities } from '@/mock-shared/entity-relation-store'
import { changeRequests } from '@/mock-shared/metadata-change-request-store'
import { PermissionStore } from '@/mock-shared/permission-store'
import { ClassifyChangeStore } from '@/mock-shared/classify-change-store'

const router = useRouter()
const go = (path: string) => router.push(path)

const catalogStats = computed(() => TableCatalogStore.stats())
const entityCount = computed(() => deriveEntities().length)
const standardCount = computed(() => StandardStore.getStandards().length)

const todos = computed(() => [
  {
    key: 'metadata',
    title: '在线表字段变更审批',
    desc: '元数据建模产生的字段级变更申请',
    count: changeRequests.value.filter(r => r.status === 'pending').length,
    path: '/management/metadata'
  },
  {
    key: 'permission',
    title: '表权限审批',
    desc: '权限申请与 DBA 复核队列',
    count: PermissionStore.pendingForAdmin().length + PermissionStore.pendingForDba().length,
    path: '/management/permission/data-permission/approval'
  },
  {
    key: 'classify',
    title: '分级变更审批',
    desc: '字段敏感级别变更申请',
    count: ClassifyChangeStore.pendingForAdmin().length + ClassifyChangeStore.pendingForDba().length,
    path: '/management/permission/data-permission/approval'
  },
  {
    key: 'review',
    title: '表上线审核',
    desc: '待审核上线的表资产',
    count: catalogStats.value.reviewing,
    path: '/management/lifecycle/review'
  }
])

const recentChanges = computed(() => TableCatalogStore.all()
  .flatMap(table => (table.history || []).slice(0, 1).map(h => ({ ...h, table: table.name })))
  .sort((a, b) => String(b.ts).localeCompare(String(a.ts)))
  .slice(0, 5))

const quickEntries = [
  {
    title: '元数据建模',
    desc: '按表、业务概念筛选字段，维护中文名、业务含义与敏感级别',
    path: '/management/metadata?tab=entity',
    icon: IconStorage, iconClass: 'table-icon', tags: ['字段打标', '业务概念', '变更审批']
  },
  {
    title: '实体关系',
    desc: '只读探索实体关系图，可从实体/表直接跳转到字段建模',
    path: '/management/metadata?tab=relation',
    icon: IconLink, iconClass: 'external-icon', tags: ['业务图谱', '下钻', '去建模']
  },
  {
    title: '业务实体管理',
    desc: '维护业务实体、稳定标识与治理状态，与图谱共用统一仓库',
    path: '/management/business-concept',
    icon: IconApps, iconClass: 'batch-icon', tags: ['实体', '业务域', '图谱']
  },
  {
    title: '数据标准',
    desc: '查看标准清单、数据域与标准代码',
    path: '/management/data-standard/standards',
    icon: IconSettings, iconClass: 'batch-icon', tags: ['标准', '代码集', '数据域']
  },
  {
    title: '质量看板',
    desc: '查看已上线表的质量评分与校验任务',
    path: '/management/quality/dashboard',
    icon: IconBarChart, iconClass: 'metric-icon', tags: ['质量分', '校验任务']
  },
  {
    title: '表生命周期',
    desc: '未上线池、上线审核、下线审批与表状态总览',
    path: '/management/lifecycle',
    icon: IconStorage, iconClass: 'table-icon', tags: ['上线', '下线', '审核']
  }
]
</script>

<style scoped>
.asset-management {
  padding: 24px;
  background: #f5f5f5;
  min-height: 100vh;
}

.page-header {
  margin-bottom: 32px;
  text-align: center;
}

.page-header h1 {
  margin: 0 0 8px 0;
  font-size: 32px;
  font-weight: 600;
  color: var(--subapp-text-primary);
}

.page-description {
  margin: 0;
  font-size: 16px;
  color: var(--subapp-text-tertiary);
}

.overview-section {
  margin-bottom: 24px;
}

.stat-card,
.module-card {
  cursor: pointer;
  transition: all 0.3s;
}

.stat-card:hover,
.module-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.12);
}

.stat-content {
  display: flex;
  align-items: center;
  padding: 8px 0;
}

.stat-icon {
  width: 48px;
  height: 48px;
  border-radius: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
  margin-right: 16px;
  font-size: 24px;
  color: white;
}

.table-icon { background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); }
.external-icon { background: linear-gradient(135deg, #f093fb 0%, #f5576c 100%); }
.metric-icon { background: linear-gradient(135deg, #4facfe 0%, #00f2fe 100%); }
.batch-icon { background: linear-gradient(135deg, #43e97b 0%, #38f9d7 100%); }

.stat-info { flex: 1; }
.stat-number {
  font-size: 28px;
  font-weight: 600;
  color: var(--subapp-text-primary);
  line-height: 1;
}
.stat-label {
  font-size: 14px;
  color: var(--subapp-text-tertiary);
  margin-top: 4px;
}

.modules-section { margin-bottom: 32px; }
.module-card { min-height: 150px; }
.module-header { display: flex; align-items: flex-start; margin-bottom: 16px; }
.module-icon {
  width: 40px;
  height: 40px;
  border-radius: 8px;
  display: flex;
  align-items: center;
  justify-content: center;
  margin-right: 12px;
  font-size: 20px;
  color: white;
  flex-shrink: 0;
}
.module-title { flex: 1; }
.module-title h3 {
  margin: 0 0 4px 0;
  font-size: 18px;
  font-weight: 600;
  color: var(--subapp-text-primary);
}
.module-title p {
  margin: 0;
  font-size: 14px;
  color: var(--subapp-text-tertiary);
  line-height: 1.4;
}
.module-features { display: flex; gap: 8px; flex-wrap: wrap; }
.muted-time { color: #c9cdd4; font-size: 12px; }
</style>
