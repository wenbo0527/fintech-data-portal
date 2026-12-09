<template>
  <div class="dm-admin">
    <a-alert type="warning" class="dm-admin-note">
      这里可维护<b>实体</b>与<b>关系</b>，改动存入统一仓库（localStorage 持久化，刷新保留），并同步到「关系图下钻」「结果对照」与正式「业务图谱」页。
      正式维护入口为 <code>管理 / 业务概念 / 业务图谱</code>（/management/business-graph），与本页共用同一事实源。
    </a-alert>

    <div class="dm-admin-bar">
      <a-space :size="8">
        <a-tag v-if="entityDirty" color="orange">实体已修改</a-tag>
        <a-tag v-if="relationDirty" color="orange">关系已修改</a-tag>
        <span v-if="!entityDirty && !relationDirty" class="dm-muted">当前为仓库默认数据</span>
      </a-space>
      <a-space :size="8">
        <a-button size="mini" @click="onExport">导出实体+关系 JSON</a-button>
        <a-popconfirm content="恢复为仓库默认的实体与关系？" @ok="onResetAll">
          <a-button size="mini" status="danger" :disabled="!entityDirty && !relationDirty">重置全部</a-button>
        </a-popconfirm>
      </a-space>
    </div>

    <a-tabs v-model:active-key="section" type="rounded" size="small" class="dm-admin-tabs">
      <a-tab-pane key="entity" title="实体维护">
        <a-card :title="`实体清单（${entityList.length} 个）`">
          <a-table :data="entityList" :pagination="false" size="small" row-key="id">
            <template #columns>
              <a-table-column title="实体" :width="150">
                <template #cell="{ record }">
                  <div class="dm-entity-name">{{ record.name }}</div>
                  <div class="dm-code">{{ record.entityCode }}</div>
                </template>
              </a-table-column>
              <a-table-column title="类型" :width="80">
                <template #cell="{ record }">
                  <a-tag size="small" :color="record.kind === 'event' ? 'orange' : 'arcoblue'">
                    {{ record.kind === 'event' ? '事件' : '实体' }}
                  </a-tag>
                </template>
              </a-table-column>
              <a-table-column title="视角" :width="90">
                <template #cell="{ record }">{{ domainLabel(record.domain) }}</template>
              </a-table-column>
              <a-table-column title="大环节" :width="100">
                <template #cell="{ record }">{{ STAGE_LABELS[record.stageId] ?? record.stageId }}</template>
              </a-table-column>
              <a-table-column title="说明" data-index="description" :width="260" />
              <a-table-column title="来源" :width="100">
                <template #cell="{ record }">
                  <a-tag v-if="record.id.startsWith('ENT-LOCAL')" size="small" color="arcoblue">本地新增</a-tag>
                  <span v-else class="dm-muted">仓库默认</span>
                </template>
              </a-table-column>
              <a-table-column title="操作" :width="110" align="center">
                <template #cell="{ record }">
                  <a-space :size="4">
                    <a-button size="mini" type="text" @click="onEditEntity(record)">编辑</a-button>
                    <a-popconfirm :content="`删除「${record.name}」及其所有关系？`" @ok="onDeleteEntity(record.id)">
                      <a-button size="mini" type="text" status="danger">删除</a-button>
                    </a-popconfirm>
                  </a-space>
                </template>
              </a-table-column>
            </template>
          </a-table>
        </a-card>

        <a-card :title="editingEntityId ? '编辑实体' : '新增实体'">
          <a-space :size="10" wrap>
            <a-input v-model="entityForm.name" placeholder="实体名称（必填）" :style="{ width: '170px' }" size="small" />
            <a-input v-model="entityForm.entityCode" placeholder="稳定标识（可空）" :style="{ width: '150px' }" size="small" />
            <a-select v-model="entityForm.kind" :style="{ width: '100px' }" size="small">
              <a-option value="entity">实体</a-option>
              <a-option value="event">事件</a-option>
            </a-select>
            <a-select v-model="entityForm.domain" :style="{ width: '110px' }" size="small">
              <a-option v-for="(text, key) in DOMAIN_LABELS" :key="key" :value="key">{{ text }}</a-option>
            </a-select>
            <a-select v-model="entityForm.stageId" :style="{ width: '130px' }" size="small" placeholder="所属环节">
              <a-option v-for="(text, key) in STAGE_LABELS" :key="key" :value="key">{{ text }}</a-option>
            </a-select>
            <a-input v-model="entityForm.description" placeholder="说明（可空）" :style="{ width: '260px' }" size="small" />
            <a-button type="primary" size="small" @click="onSaveEntity">{{ editingEntityId ? '保存' : '新增' }}</a-button>
            <a-button v-if="editingEntityId" size="small" @click="resetEntityForm">取消</a-button>
          </a-space>
          <div class="dm-admin-hint">校验：名称必填且不重复；实体标识仅作展示，删除实体会一并清掉与它相连的关系。</div>
        </a-card>
      </a-tab-pane>

      <a-tab-pane key="relation" title="关系维护">
        <a-card :title="`当前关系（${relations.length} 条）`">
          <a-table :data="relations" :pagination="false" size="small" row-key="id">
            <template #columns>
              <a-table-column title="关系" :width="180">
                <template #cell="{ record }">
                  <span class="dm-pair">{{ codeName(record.src) }} → {{ codeName(record.dst) }}</span>
                </template>
              </a-table-column>
              <a-table-column title="名称" data-index="label" :width="90" />
              <a-table-column title="类型" :width="90">
                <template #cell="{ record }">
                  <a-tag size="small">{{ typeLabel(record.type) }}</a-tag>
                </template>
              </a-table-column>
              <a-table-column title="说明" data-index="description" />
              <a-table-column title="来源" :width="100">
                <template #cell="{ record }">
                  <a-tag v-if="record.id.startsWith('REL-LOCAL')" size="small" color="arcoblue">本地新增</a-tag>
                  <span v-else class="dm-muted">仓库默认</span>
                </template>
              </a-table-column>
              <a-table-column title="操作" :width="110" align="center">
                <template #cell="{ record }">
                  <a-space :size="4">
                    <a-button size="mini" type="text" @click="onEditRelation(record)">编辑</a-button>
                    <a-popconfirm content="删除这条关系？" @ok="onDeleteRelation(record.id)">
                      <a-button size="mini" type="text" status="danger">删除</a-button>
                    </a-popconfirm>
                  </a-space>
                </template>
              </a-table-column>
            </template>
          </a-table>
        </a-card>

        <a-card :title="editingRelationId ? '编辑关系' : '新增关系'">
          <a-space :size="10" wrap>
            <a-select v-model="relationForm.src" placeholder="源实体" :style="{ width: '150px' }" size="small">
              <a-option v-for="e in entityList" :key="e.id" :value="e.id">{{ e.name }}</a-option>
            </a-select>
            <a-select v-model="relationForm.type" placeholder="类型" :style="{ width: '110px' }" size="small">
              <a-option v-for="(text, key) in TYPE_LABELS" :key="key" :value="key">{{ text }}</a-option>
            </a-select>
            <a-select v-model="relationForm.dst" placeholder="目标实体" :style="{ width: '150px' }" size="small">
              <a-option v-for="e in entityList" :key="e.id" :value="e.id">{{ e.name }}</a-option>
            </a-select>
            <a-input v-model="relationForm.label" placeholder="关系名，如：生成" :style="{ width: '140px' }" size="small" />
            <a-input v-model="relationForm.description" placeholder="说明（可空）" :style="{ width: '240px' }" size="small" />
            <a-button type="primary" size="small" @click="onSaveRelation">{{ editingRelationId ? '保存' : '新增' }}</a-button>
            <a-button v-if="editingRelationId" size="small" @click="resetRelationForm">取消</a-button>
          </a-space>
          <div class="dm-admin-hint">校验：源/目标必填且不能相同；同一对实体之间只允许一条关系。</div>
        </a-card>

        <a-card :title="`可从 coreRelations 补齐的候选（${candidates.length} 条）`">
          <template #extra>
            <a-button size="mini" type="outline" :disabled="!candidates.length" @click="onAddAll">全部补上</a-button>
          </template>
          <a-empty v-if="!candidates.length" description="实体自带的 coreRelations 已全部建边" />
          <a-table v-else :data="candidates" :pagination="false" size="small" row-key="key">
            <template #columns>
              <a-table-column title="缺失关系" :width="220">
                <template #cell="{ record }">
                  <span class="dm-pair">{{ codeName(record.src) }} → {{ codeName(record.dst) }}</span>
                </template>
              </a-table-column>
              <a-table-column title="依据" data-index="sourceText" />
              <a-table-column title="操作" :width="90" align="center">
                <template #cell="{ record }">
                  <a-button size="mini" type="text" @click="onAddCandidate(record)">补上</a-button>
                </template>
              </a-table-column>
            </template>
          </a-table>
        </a-card>
      </a-tab-pane>
    </a-tabs>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { Message } from '@arco-design/web-vue'
import {
  deriveEntities, STAGE_LABELS, DOMAIN_LABELS,
  addEntity, updateEntity, removeEntity, resetEntities, isEntityDirty, exportedEntitiesJson,
  type DemoEntity, type EntityInput, type DemoRelation, type DemoRelationType
} from '../data/derive'
import {
  relations, addRelation, updateRelation, removeRelation, removeRelationsOfEntity,
  resetRelations, isDirty, exportedJson, relationCandidates, pairExists,
  type RelationCandidate
} from '../data/relation-store'

const TYPE_LABELS: Record<DemoRelationType, string> = {
  sequence: '顺序',
  associate: '关联',
  contain: '包含',
  flow: '流向'
}

const section = ref<'entity' | 'relation'>('entity')

/* ---------------- 实体 ---------------- */
const entityList = computed(() => deriveEntities())
const entityNames = computed(() => new Map(entityList.value.map(e => [e.id, e.name])))
const codeName = (id: string) => entityNames.value.get(id) ?? id
const entityDirty = computed(() => isEntityDirty())

const domainLabel = (domain: DemoEntity['domain']) => DOMAIN_LABELS[domain]
const typeLabel = (type: DemoRelationType) => TYPE_LABELS[type] ?? type

const entityForm = reactive<EntityInput & { entityCode: string }>({
  name: '',
  entityCode: '',
  kind: 'entity',
  domain: 'common',
  stageId: 'DOM001',
  description: ''
})
const editingEntityId = ref<string | null>(null)

function resetEntityForm () {
  editingEntityId.value = null
  Object.assign(entityForm, { name: '', entityCode: '', kind: 'entity', domain: 'common', stageId: 'DOM001', description: '' })
}

function onEditEntity (e: DemoEntity) {
  editingEntityId.value = e.id
  Object.assign(entityForm, {
    name: e.name,
    entityCode: e.entityCode,
    kind: e.kind,
    domain: e.domain,
    stageId: e.stageId,
    description: e.description
  })
  section.value = 'entity'
}

function onSaveEntity () {
  const name = entityForm.name.trim()
  if (!name) {Message.warning('请填写实体名称'); return}
  if (entityList.value.some(e => e.name === name && e.id !== editingEntityId.value)) {
    Message.warning('实体名称不能重复')
    return
  }
  const payload: EntityInput = {
    name,
    entityCode: entityForm.entityCode.trim() || undefined,
    kind: entityForm.kind,
    domain: entityForm.domain,
    stageId: entityForm.stageId || 'DOM001',
    description: entityForm.description.trim()
  }
  if (editingEntityId.value) {
    updateEntity(editingEntityId.value, payload)
    Message.success('实体已更新')
  } else {
    addEntity(payload)
    Message.success('实体已新增，切到「关系图下钻」可看到节点')
  }
  resetEntityForm()
}

function onDeleteEntity (id: string) {
  removeEntity(id)
  removeRelationsOfEntity(id)
  if (editingEntityId.value === id) {resetEntityForm()}
  Message.success('实体及其关系已删除')
}

/* ---------------- 关系 ---------------- */
const relationDirty = computed(() => isDirty())
const candidates = computed(() => relationCandidates().map((c, i) => ({ ...c, key: `${c.src}-${c.dst}-${i}` })))

const relationForm = reactive({
  src: '',
  dst: '',
  type: 'associate' as DemoRelationType,
  label: '关联',
  description: ''
})
const editingRelationId = ref<string | null>(null)

function resetRelationForm () {
  editingRelationId.value = null
  Object.assign(relationForm, { src: '', dst: '', type: 'associate', label: '关联', description: '' })
}

function onEditRelation (r: DemoRelation) {
  editingRelationId.value = r.id
  Object.assign(relationForm, { src: r.src, dst: r.dst, type: r.type, label: r.label, description: r.description })
}

function validate (src: string, dst: string) {
  if (!src || !dst) {return '请选择源实体与目标实体'}
  if (src === dst) {return '源与目标不能是同一个实体'}
  if (pairExists(src, dst, editingRelationId.value ?? undefined)) {return '这两个实体之间已有关系'}
  return ''
}

function onSaveRelation () {
  const err = validate(relationForm.src, relationForm.dst)
  if (err) {Message.warning(err); return}
  const payload = {
    src: relationForm.src,
    dst: relationForm.dst,
    type: relationForm.type,
    label: relationForm.label || TYPE_LABELS[relationForm.type],
    description: relationForm.description || `${codeName(relationForm.src)}与${codeName(relationForm.dst)}的${TYPE_LABELS[relationForm.type]}关系`
  }
  if (editingRelationId.value) {
    updateRelation(editingRelationId.value, payload)
    Message.success('关系已更新')
  } else {
    addRelation(payload)
    Message.success('关系已新增，切到「关系图下钻」可看到新边')
  }
  resetRelationForm()
}

function onAddCandidate (c: RelationCandidate) {
  addRelation({
    src: c.src,
    dst: c.dst,
    type: 'associate',
    label: c.label,
    description: `${codeName(c.src)}与${codeName(c.dst)}：依据${c.sourceText}补齐`
  })
  Message.success('已补齐一条候选关系')
}

function onAddAll () {
  const list = relationCandidates()
  list.forEach(c => addRelation({
    src: c.src,
    dst: c.dst,
    type: 'associate',
    label: c.label,
    description: `${codeName(c.src)}与${codeName(c.dst)}：依据${c.sourceText}补齐`
  }))
  Message.success(`已补齐 ${list.length} 条候选关系`)
}

function onDeleteRelation (id: string) {
  removeRelation(id)
  if (editingRelationId.value === id) {resetRelationForm()}
  Message.success('已删除')
}

/* ---------------- 全局操作 ---------------- */
function onResetAll () {
  resetEntities()
  resetRelations()
  resetEntityForm()
  resetRelationForm()
  Message.success('已恢复仓库默认的实体与关系')
}

async function onExport () {
  const text = JSON.stringify({
    entities: JSON.parse(exportedEntitiesJson()),
    relations: JSON.parse(exportedJson())
  }, null, 2)
  try {
    await navigator.clipboard.writeText(text)
    Message.success('实体与关系 JSON 已复制到剪贴板')
  } catch {
    Message.info(`复制失败，请手动复制：${text.slice(0, 60)}…`)
  }
}
</script>

<style scoped>
.dm-admin {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.dm-admin-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
.dm-admin-tabs :deep(.arco-tabs-content) {
  padding-top: 12px;
}
.dm-pair {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 12px;
}
.dm-code {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11px;
  color: var(--dca-text-tertiary, #86909c);
}
.dm-entity-name {
  font-size: 13px;
  font-weight: 500;
}
.dm-muted {
  color: var(--dca-text-tertiary, #86909c);
  font-size: 12px;
}
.dm-admin-hint {
  margin-top: 10px;
  font-size: 12px;
  color: var(--dca-text-tertiary, #86909c);
}
.dm-admin-note :deep(code) {
  background: rgba(0, 0, 0, 0.04);
  padding: 0 4px;
  border-radius: 3px;
}
</style>
