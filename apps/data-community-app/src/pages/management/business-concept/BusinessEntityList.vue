<template>
  <div class="entity-list">
    <a-alert type="info" :show-icon="false" class="source-tip">
      <template #title>实体数据来自管理域与发现域共用的统一仓库（localStorage 持久化），业务域字典来自权威基础数据</template>
    </a-alert>

    <a-row :gutter="16">
      <a-col :span="6">
        <a-card title="业务域" :bordered="false" class="full-height">
          <a-tree
            :data="domainTreeData"
            block-node
            v-model:selected-keys="selectedDomainKeys"
            @select="handleDomainSelect"
          />
        </a-card>
      </a-col>
      <a-col :span="18">
        <a-card :bordered="false" class="full-height">
          <template #title>
            <div class="entity-header">
              <span>{{ currentDomainName }} - 实体列表</span>
              <a-space :size="8">
                <a-input-search v-model="keyword" placeholder="搜索实体..." style="width: 200px" allow-clear />
                <a-button type="primary" size="small" @click="openCreate">新增实体</a-button>
              </a-space>
            </div>
          </template>

          <a-table :data="filteredEntities" :pagination="false" :bordered="false">
            <template #columns>
              <a-table-column title="实体编码" data-index="entityCode" :width="120" />
              <a-table-column title="实体名称" data-index="name" :width="140" />
              <a-table-column title="业务域" data-index="domainCode" :width="100" />
              <a-table-column title="注册状态" :width="110">
                <template #cell="{ record }">
                  <a-tag size="small" :color="record.registryStatus === 'approved' ? 'green' : 'orange'">
                    {{ REGISTRY_LABEL[record.registryStatus] || record.registryStatus }}
                  </a-tag>
                </template>
              </a-table-column>
              <a-table-column title="核心关系">
                <template #cell="{ record }">
                  <a-tag v-for="rel in record.coreRelations" :key="rel" size="small" style="margin-right: 4px">
                    {{ rel }}
                  </a-tag>
                  <span v-if="!record.coreRelations.length" class="text-gray">暂无关系</span>
                </template>
              </a-table-column>
              <a-table-column title="操作" :width="220" align="center">
                <template #cell="{ record }">
                  <a-space :size="4">
                    <a-button type="text" size="small" @click="viewEntityDetail(record)">详情</a-button>
                    <a-button type="text" size="small" @click="openGraph(record)">图谱</a-button>
                    <a-button type="text" size="small" @click="openEdit(record)">编辑</a-button>
                    <a-button type="text" size="small" status="danger" @click="deleteEntity(record)">删除</a-button>
                  </a-space>
                </template>
              </a-table-column>
            </template>
          </a-table>
        </a-card>
      </a-col>
    </a-row>

    <!-- 实体详情抽屉 -->
    <a-drawer v-model:visible="drawerVisible" width="800px" :title="currentEntity?.name + ' - 实体详情'">
      <div v-if="currentEntity">
        <a-descriptions :column="2" title="基础信息">
          <a-descriptions-item label="实体编码">{{ currentEntity.entityCode }}</a-descriptions-item>
          <a-descriptions-item label="所属业务域">{{ getDomainName(currentEntity.stageId) || currentEntity.stageId }}</a-descriptions-item>
          <a-descriptions-item label="注册状态">{{ REGISTRY_LABEL[currentEntity.registryStatus] || currentEntity.registryStatus }}</a-descriptions-item>
          <a-descriptions-item label="管理状态">{{ MANAGE_LABEL[currentEntity.manageStatus] || currentEntity.manageStatus }}</a-descriptions-item>
          <a-descriptions-item label="实体类型">{{ currentEntity.kind === 'event' ? '业务事件' : '业务实体' }}</a-descriptions-item>
          <a-descriptions-item label="展示别名">{{ currentEntity.alias || '—' }}</a-descriptions-item>
          <a-descriptions-item label="描述" :span="2">{{ currentEntity.description }}</a-descriptions-item>
        </a-descriptions>

        <a-divider />

        <div class="section-title">关联数据要素</div>
        <a-table :data="relatedElements" size="small" :pagination="false">
          <template #columns>
            <a-table-column title="要素编码" data-index="code" :width="100" />
            <a-table-column title="要素名称" data-index="name" :width="150" />
            <a-table-column title="类型" :width="100">
              <template #cell="{ record }">
                <a-tag :color="getElementTypeColor(record.type)">{{ getElementTypeName(record.type) }}</a-tag>
              </template>
            </a-table-column>
            <a-table-column title="物理映射 (表/字段)" :width="250">
              <template #cell="{ record }">
                <div v-if="record.relatedResource">
                  <a-tag size="small" color="arcoblue">{{ record.relatedResource.table }}</a-tag>
                  <span style="margin: 0 4px;">.</span>
                  <a-tag size="small" color="cyan">{{ record.relatedResource.field }}</a-tag>
                </div>
                <span v-else class="text-gray">暂无映射</span>
              </template>
            </a-table-column>
            <a-table-column title="关联数据资产" data-index="relatedAsset" />
          </template>
        </a-table>

        <a-divider />

        <div class="section-title">底层物理表清单 (自动汇总)</div>
        <a-alert v-if="relatedTables.length === 0" type="warning">该实体下的要素暂未映射任何物理表</a-alert>
        <a-list v-else size="small" :bordered="false">
          <a-list-item v-for="table in relatedTables" :key="table.name">
            <a-list-item-meta :title="table.name" :description="table.description">
              <template #avatar><icon-storage /></template>
            </a-list-item-meta>
            <template #actions>
              <a-tag color="green">{{ table.type }}</a-tag>
              <a-tag>{{ table.owner }}</a-tag>
            </template>
          </a-list-item>
        </a-list>
      </div>
    </a-drawer>

    <!-- 新增 / 编辑弹窗 -->
    <a-modal v-model:visible="formVisible" :title="editingId ? '编辑实体' : '新增实体'" @ok="submitEntity">
      <a-form :model="entityForm" layout="vertical">
        <a-form-item label="实体名称" required>
          <a-input v-model="entityForm.name" placeholder="如：客户" />
        </a-form-item>
        <a-form-item label="稳定标识（entityCode）">
          <a-input v-model="entityForm.entityCode" placeholder="如：CUST" />
        </a-form-item>
        <a-form-item label="所属业务域" required>
          <a-select v-model="entityForm.stageId" placeholder="选择业务域">
            <a-option v-for="d in domains" :key="d.code" :value="d.code">{{ d.name }}</a-option>
          </a-select>
        </a-form-item>
        <a-form-item label="实体类型">
          <a-select v-model="entityForm.kind">
            <a-option value="entity">业务实体</a-option>
            <a-option value="event">业务事件</a-option>
          </a-select>
        </a-form-item>
        <a-form-item label="视角域">
          <a-select v-model="entityForm.domain">
            <a-option value="common">通用</a-option>
            <a-option value="risk">风控</a-option>
            <a-option value="market">营销</a-option>
          </a-select>
        </a-form-item>
        <a-form-item label="描述">
          <a-textarea v-model="entityForm.description" :rows="3" />
        </a-form-item>
      </a-form>
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Message, Modal } from '@arco-design/web-vue'
import { IconStorage } from '@arco-design/web-vue/es/icon'
import { useBusinessConcepts } from '@/composables/useBusinessConcepts'
import {
  addEntity, updateEntity, removeEntity, removeRelationsOfEntity, type DemoEntity
} from '@mock-shared/entity-relation-store'
import { conceptState, focusDomain, focusEntity, focusGraphEntity } from './state'

const REGISTRY_LABEL: Record<string, string> = {
  draft: '草稿', submitted: '已提交', approved: '已发布', deprecated: '已废止'
}
const MANAGE_LABEL: Record<string, string> = {
  active: '使用中', under_review: '复核中', pending_update: '待更新', retired: '已停用'
}

const route = useRoute()
const router = useRouter()
const { domains, entities, resolveEntity, getDomainName, getEntityRelatedElements, getEntityRelatedTables } = useBusinessConcepts()
const keyword = ref('')
const selectedDomainKeys = ref([conceptState.domainCode || 'ALL'])
const drawerVisible = ref(false)
const currentEntity = ref<any>(null)
const relatedTables = ref<any[]>([])
const relatedElements = ref<any[]>([])
const formVisible = ref(false)
const editingId = ref('')
const entityForm = reactive({
  name: '', entityCode: '', stageId: '', kind: 'entity' as DemoEntity['kind'],
  domain: 'common' as DemoEntity['domain'], description: ''
})

const allEntities = computed(() => entities.value)

const domainTreeData = computed(() => [
  {
    title: '全部业务域',
    key: 'ALL',
    children: domains.value.map(d => ({ title: d.name, key: d.code }))
  }
])

const currentDomainName = computed(() => {
  if (selectedDomainKeys.value[0] === 'ALL') {return '全部'}
  return getDomainName(selectedDomainKeys.value[0])
})

const filteredEntities = computed(() => {
  const kw = keyword.value.trim().toLowerCase()
  return allEntities.value.filter(e => {
    if (selectedDomainKeys.value[0] !== 'ALL' && e.stageId !== selectedDomainKeys.value[0]) {return false}
    if (!kw) {return true}
    return e.name.toLowerCase().includes(kw) ||
      e.entityCode.toLowerCase().includes(kw) ||
      e.description.toLowerCase().includes(kw)
  })
})

const handleDomainSelect = (keys: string[]) => {
  if (keys.length) {
    selectedDomainKeys.value = keys
    if (keys[0] !== 'ALL') {focusDomain(keys[0])}
  }
}

const getElementTypeColor = (type: string) => {
  const map: Record<string, string> = { metric: 'purple', tag: 'green', variable: 'orange', caliber: 'blue' }
  return map[type] || 'gray'
}
const getElementTypeName = (type: string) => {
  const map: Record<string, string> = { metric: '指标', tag: '标签', variable: '特征', caliber: '口径' }
  return map[type] || type
}

const viewEntityDetail = (entity: any) => {
  currentEntity.value = entity
  relatedElements.value = getEntityRelatedElements(entity.id)
  relatedTables.value = getEntityRelatedTables(entity.id)
  focusEntity(entity.domainCode, entity.id)
  drawerVisible.value = true
}

const openGraph = (entity: any) => {
  focusGraphEntity(entity.id)
  router.push({ name: 'business-graph', query: { entity: entity.id } })
}

function applyRouteContext () {
  const domainCode = String(route.query.domain || '')
  if (domainCode) {
    selectedDomainKeys.value = [domainCode]
    focusDomain(domainCode)
  } else if (conceptState.domainCode) {
    selectedDomainKeys.value = [conceptState.domainCode]
  }
  const focusCode = String(route.query.focus || conceptState.entityId || '')
  const entity = focusCode && resolveEntity(focusCode)
  if (entity) {
    selectedDomainKeys.value = [entity.domainCode]
    focusEntity(entity.domainCode, entity.id)
  }
}

onMounted(applyRouteContext)
watch(() => [route.query.domain, route.query.focus], applyRouteContext)

const openCreate = () => {
  editingId.value = ''
  Object.assign(entityForm, {
    name: '', entityCode: '', stageId: selectedDomainKeys.value[0] !== 'ALL'
      ? selectedDomainKeys.value[0]
      : (domains.value[0]?.code || ''),
    kind: 'entity', domain: 'common', description: ''
  })
  formVisible.value = true
}
const openEdit = (entity: any) => {
  editingId.value = entity.id
  Object.assign(entityForm, {
    name: entity.name, entityCode: entity.entityCode, stageId: entity.stageId,
    kind: entity.kind, domain: entity.domain, description: entity.description
  })
  formVisible.value = true
}
const submitEntity = () => {
  if (!entityForm.name.trim() || !entityForm.stageId) {
    Message.warning('请填写实体名称并选择业务域')
    return
  }
  const payload = {
    name: entityForm.name.trim(),
    entityCode: entityForm.entityCode.trim() || undefined,
    stageId: entityForm.stageId,
    kind: entityForm.kind,
    domain: entityForm.domain,
    description: entityForm.description.trim()
  }
  if (editingId.value) {
    updateEntity(editingId.value, payload)
    Message.success('实体已更新，图谱与建模筛选同步生效')
  } else {
    addEntity(payload)
    Message.success('实体已新增，默认注册状态为草稿')
  }
  formVisible.value = false
}
const deleteEntity = (entity: any) => {
  Modal.confirm({
    title: '删除实体',
    content: `确认删除「${entity.name}」？该操作会同步影响图谱节点。`,
    onOk: () => {
      removeEntity(entity.id)
      removeRelationsOfEntity(entity.id)
      Message.success('实体及其关系已删除，图谱同步更新')
    }
  })
}
</script>

<style scoped>
.source-tip { margin-bottom: 16px; }
.full-height { min-height: calc(100vh - 220px); }
.entity-header { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
.section-title { font-weight: bold; font-size: 16px; margin-bottom: 12px; }
.text-gray { color: #c9cdd4; }
</style>
