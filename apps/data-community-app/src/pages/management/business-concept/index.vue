<template>
  <div class="business-concept-page">
    <a-page-header title="业务概念" sub-title="业务域 / 业务实体 / 业务关系 / 数据要素的统一视图">
      <template #extra>
        <a-space>
          <a-tag color="arcoblue">统一实体仓库</a-tag>
          <a-button @click="goWorkbench">返回工作台</a-button>
        </a-space>
      </template>
    </a-page-header>

    <a-alert type="info" :show-icon="false" class="fusion-tip">
      总览、业务域、实体与图谱已融合：四入口共用同一份实体/关系事实源，选中域与实体在切换页签时保持上下文。
    </a-alert>

    <a-tabs v-model:active-key="activeTab" class="concept-tabs" @change="switchTab">
      <!-- 1. 业务概念总览 -->
      <a-tab-pane key="overview" title="业务概念总览">
        <a-row :gutter="16">
          <a-col :span="6">
            <a-card :bordered="false" title="业务域">
              <template #extra>
                <a-button type="text" size="small" @click="switchTab('domain')">管理</a-button>
              </template>
              <a-empty v-if="domains.length === 0" />
              <div v-else class="domain-list">
                <div
                  v-for="d in domains" :key="d.code"
                  class="domain-item"
                  :class="{ active: selectedDomain?.code === d.code }"
                  @click="selectDomain(d)"
                >
                  <div class="domain-item-head">
                    <strong>{{ d.name }}</strong>
                    <a-tag size="small">{{ d.code }}</a-tag>
                  </div>
                  <div class="meta">
                    {{ domainEntities(d.code).length }} 个实体 · {{ domainRelations(d.code).length }} 条关系
                  </div>
                </div>
              </div>
            </a-card>
          </a-col>

          <a-col :span="10">
            <a-card :bordered="false" :title="selectedDomain ? `${selectedDomain.name} - 业务实体` : '业务实体'">
              <template #extra>
                <a-button type="text" size="small" @click="switchTab('entity')">管理</a-button>
              </template>
              <template v-if="selectedDomain">
                <a-empty v-if="filteredEntities.length === 0" />
                <a-table
                  v-else
                  :columns="entityColumns"
                  :data="filteredEntities"
                  :pagination="{ pageSize: 8, showTotal: true }"
                  row-key="id"
                  size="medium"
                >
                  <template #name="{ record }">
                    <a-link @click="selectEntity(record)">{{ record.name }}</a-link>
                  </template>
                  <template #code="{ record }">{{ record.entityCode }}</template>
                  <template #actions="{ record }">
                    <a-button type="text" size="small" @click="openGraph(record)">图谱</a-button>
                  </template>
                </a-table>
              </template>
              <a-empty v-else description="从左侧选择一个业务域" />
            </a-card>
          </a-col>

          <a-col :span="8">
            <a-card :bordered="false" :title="selectedEntity ? `${selectedEntity.name} - 数据要素` : '数据要素'">
              <template v-if="selectedEntity">
                <a-descriptions :column="1" bordered size="small">
                  <a-descriptions-item label="实体编码">{{ selectedEntity.entityCode }}</a-descriptions-item>
                  <a-descriptions-item label="实体名称">{{ selectedEntity.name }}</a-descriptions-item>
                  <a-descriptions-item label="业务域">{{ selectedEntity.domainName }}</a-descriptions-item>
                  <a-descriptions-item label="注册状态">{{ REGISTRY_LABEL[selectedEntity.registryStatus] || selectedEntity.registryStatus }}</a-descriptions-item>
                  <a-descriptions-item label="描述">{{ selectedEntity.description }}</a-descriptions-item>
                </a-descriptions>

                <div class="section-heading">
                  <span>关联数据要素 ({{ relatedElements.length }})</span>
                  <a-button type="text" size="small" @click="openEntityDetail">实体详情</a-button>
                </div>
                <a-table
                  :columns="elementColumns"
                  :data="relatedElements"
                  :pagination="false"
                  row-key="code"
                  size="small"
                >
                  <template #relatedResource="{ record }">
                    <a-tag color="arcoblue">{{ record.relatedResource?.table }}.{{ record.relatedResource?.field }}</a-tag>
                  </template>
                </a-table>

                <div class="section-heading">关联物理表 ({{ relatedTables.length }})</div>
                <a-empty v-if="relatedTables.length === 0" description="无关联表" />
                <a-list v-else size="small">
                  <a-list-item v-for="t in relatedTables" :key="t.name">
                    <a-list-item-meta>
                      <template #title>
                        <a-link @click="openTable(t.name)">{{ t.name }}</a-link>
                      </template>
                      <template #description>{{ t.description }}</template>
                    </a-list-item-meta>
                  </a-list-item>
                </a-list>
              </template>
              <a-empty v-else description="从中间选择一个实体" />
            </a-card>
          </a-col>
        </a-row>
      </a-tab-pane>

      <!-- 2. 业务域管理 -->
      <a-tab-pane key="domain" title="业务域管理">
        <BusinessDomainList v-if="activeTab === 'domain'" />
      </a-tab-pane>

      <!-- 3. 业务实体管理 -->
      <a-tab-pane key="entity" title="业务实体管理">
        <BusinessEntityList v-if="activeTab === 'entity'" />
      </a-tab-pane>

      <!-- 4. 业务图谱 -->
      <a-tab-pane key="graph" title="业务图谱">
        <BusinessRelationGraph v-if="activeTab === 'graph'" />
      </a-tab-pane>
    </a-tabs>
  </div>
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent, onMounted, ref, watch } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useBusinessConcepts } from '@/composables/useBusinessConcepts'
import {
  ROUTE_TABS, TAB_ROUTE_NAMES, conceptState, focusDomain, focusEntity, focusGraphEntity,
  type ConceptTab
} from './state'

const BusinessDomainList = defineAsyncComponent(() => import('./BusinessDomainList.vue'))
const BusinessEntityList = defineAsyncComponent(() => import('./BusinessEntityList.vue'))
const BusinessRelationGraph = defineAsyncComponent(() => import('./BusinessRelationGraph.vue'))

const router = useRouter()
const route = useRoute()
const {
  domains, entities, relations, elements, resolveEntity,
  getEntityRelatedElements, getEntityRelatedTables
} = useBusinessConcepts()

const REGISTRY_LABEL: Record<string, string> = {
  draft: '草稿', submitted: '已提交', approved: '已发布', deprecated: '已废止'
}

const activeTab = ref<ConceptTab>(ROUTE_TABS[String(route.name)] || 'overview')

const selectedDomain = computed(() =>
  domains.value.find(d => d.code === conceptState.domainCode) || null
)
const selectedEntity = computed(() =>
  entities.value.find(e => e.id === conceptState.entityId) || null
)
const filteredEntities = computed(() => {
  const domain = selectedDomain.value
  if (!domain) {return []}
  return entities.value.filter(e => e.domainCode === domain.code)
})
const relatedElements = computed(() =>
  selectedEntity.value ? getEntityRelatedElements(selectedEntity.value.id) : []
)
const relatedTables = computed(() =>
  selectedEntity.value ? getEntityRelatedTables(selectedEntity.value.id) : []
)

const entityColumns = [
  { title: '编码', dataIndex: 'entityCode', slotName: 'code', width: 110 },
  { title: '实体名', dataIndex: 'name', slotName: 'name' },
  { title: '注册状态', dataIndex: 'registryStatus', width: 100 },
  { title: '操作', slotName: 'actions', width: 80 }
]

const elementColumns = [
  { title: '编码', dataIndex: 'code', width: 90 },
  { title: '要素名', dataIndex: 'name' },
  { title: '类型', dataIndex: 'type', width: 100 },
  { title: '关联字段', dataIndex: 'relatedResource', slotName: 'relatedResource', width: 200 }
]

function domainEntities (code: string) {
  return entities.value.filter(e => e.domainCode === code)
}
function domainRelations (code: string) {
  const ids = new Set(domainEntities(code).map(e => e.id))
  return relations.value.filter(r => ids.has(r.src) || ids.has(r.dst))
}
function selectDomain (d: any) {
  focusDomain(d.code)
  conceptState.graphEntityId = ''
}
function selectEntity (e: any) {
  focusEntity(e.domainCode, e.id)
}
function switchTab (tab: string | number) {
  const next = String(tab) as ConceptTab
  const name = TAB_ROUTE_NAMES[next]
  if (!name || route.name === name) {return}
  router.push({ name, query: { ...route.query } })
}
function openGraph (entity: any) {
  focusGraphEntity(entity.id)
  switchTab('graph')
}
function openEntityDetail () {
  switchTab('entity')
}
function openTable (name: string) {
  router.push({ name: 'metadata-modeling', query: { tables: name } })
}
function goWorkbench () {
  router.push('workbench')
}

function applyFocus () {
  const { focus, focusType } = route.query
  if (!focus) {return}
  const code = String(focus)

  if (focusType === '业务域') {
    focusDomain(code)
    return
  }
  if (focusType === '业务实体') {
    const e = resolveEntity(code)
    if (e) {focusEntity(e.domainCode, e.id)}
    return
  }
  if (focusType === '数据要素') {
    const el = elements.value.find(x => x.code === code)
    const e = el && resolveEntity(el.relatedEntityCode)
    if (e) {focusEntity(e.domainCode, e.id)}
  }
}

onMounted(applyFocus)
watch(() => [route.name, route.query.focus, route.query.focusType], () => {
  const tab = ROUTE_TABS[String(route.name)] || 'overview'
  activeTab.value = tab
  applyFocus()
})
</script>

<style lang="scss" scoped>
.business-concept-page {
  padding: 24px;
  max-width: 1680px;
  margin: 0 auto;

  .fusion-tip { margin-bottom: 16px; }
  .concept-tabs { margin-top: 8px; }

  .domain-list {
    max-height: 620px;
    overflow-y: auto;

    .domain-item {
      padding: 12px;
      border-radius: 4px;
      margin-bottom: 8px;
      cursor: pointer;
      background: #fafbfc;
      border-left: 3px solid transparent;
      transition: all 0.2s;
      &:hover { background: #f2f3f5; }
      &.active { background: #e8f3ff; border-left-color: #165dff; }
      .domain-item-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .meta { font-size: 12px; color: #86909c; margin-top: 4px; }
    }
  }

  .section-heading {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-weight: 600;
    margin: 16px 0 8px;
  }
}
</style>
