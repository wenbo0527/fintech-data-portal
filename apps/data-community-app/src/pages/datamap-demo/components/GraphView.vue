<template>
  <div class="dm-graphview" :class="{ 'dm-graphview--drawer': drawerVisible }">
    <div class="dm-head">
      <a-breadcrumb>
        <a-breadcrumb-item>{{ domainCrumb }}</a-breadcrumb-item>
        <a-breadcrumb-item class="dm-crumb-root" @click="backToStages">授信支用链</a-breadcrumb-item>
        <a-breadcrumb-item v-if="activeStageId">
          <span class="dm-crumb-link" @click="backToStageEntities">{{ activeStageName }}</span>
        </a-breadcrumb-item>
        <a-breadcrumb-item v-if="activeEntity">{{ activeEntity.name }}</a-breadcrumb-item>
        <a-breadcrumb-item v-if="activeTable">{{ activeTable.name }}</a-breadcrumb-item>
      </a-breadcrumb>
      <a-space :size="8">
        <a-radio-group v-model="levelModel" type="button" size="mini">
          <a-radio value="stage">环节</a-radio>
          <a-radio value="entity">实体</a-radio>
        </a-radio-group>
        <a-radio-group v-model="rankdir" type="button" size="mini">
          <a-radio value="TB">纵向</a-radio>
          <a-radio value="LR">横向</a-radio>
        </a-radio-group>
      </a-space>
    </div>

    <div class="dm-toolbar">
      <div class="dm-toolbar-side">
        <a-radio-group v-model="view" type="button" size="mini">
          <a-radio v-for="v in VIEW_OPTIONS" :key="v" :value="v">{{ VIEW_LABELS[v] }}</a-radio>
        </a-radio-group>
        <span class="dm-sep" />
        <a-select v-model="tagSel" multiple size="mini" placeholder="标签" allow-clear :max-tag-count="1" class="dm-filter" :style="{ width: '148px' }">
          <a-option v-for="t in tagOptions" :key="t.tag" :value="t.tag">{{ t.tag }}（{{ t.count }}）</a-option>
        </a-select>
        <a-tooltip :content="prodOptions.length ? PRODUCT_NOTE : '产品标签未接入：在 supplement.ts 的 PRODUCT_MAPPING 填「表→产品」，或给表打「产品:字节」标签后自动出现'">
          <a-select
            v-model="prodSel"
            multiple
            size="mini"
            :placeholder="prodOptions.length ? '产品' : '产品（待接入）'"
            :disabled="!prodOptions.length"
            allow-clear
            :max-tag-count="1"
            class="dm-filter dm-filter--product"
            :style="{ width: '124px' }"
          >
            <a-option v-for="p in prodOptions" :key="p" :value="p">{{ p }}</a-option>
          </a-select>
        </a-tooltip>
        <a-select v-model="layerSel" multiple size="mini" placeholder="分层" allow-clear :max-tag-count="1" class="dm-filter dm-filter--layer" :style="{ width: '124px' }">
          <a-option v-for="l in layerOptions" :key="l" :value="l">{{ l }}</a-option>
        </a-select>
        <a-select v-model="sortBy" size="mini" class="dm-filter dm-filter--sort" :style="{ width: '150px' }">
          <a-option value="tier">排序：推荐优先</a-option>
          <a-option value="heat">排序：热度</a-option>
          <a-option value="updated">排序：更新时间</a-option>
        </a-select>
        <a-button v-if="filterActive" size="mini" type="text" @click="clearFilter">清除</a-button>
      </div>
      <div class="dm-toolbar-side dm-toolbar-side--end">
        <a-tag :color="level === 'stage' ? 'arcoblue' : 'gray'">
          {{ level === 'stage' ? '环节视图' : `实体视图${activeStageName ? ' · ' + activeStageName : ''}` }}
        </a-tag>
        <span class="dm-tier">
          <b class="dm-dot dm-dot--g" />推荐 {{ tierCount.recommended }}
          <b class="dm-dot dm-dot--b" />兜底 {{ tierCount.fallback }}
          <b class="dm-dot dm-dot--k" />技术 {{ tierCount.tech }}
        </span>
        <span v-if="filterActive" class="dm-muted">命中 {{ filteredCount }} / {{ tables.length }}</span>
        <span v-else-if="view !== 'all'" class="dm-muted">视角「{{ VIEW_LABELS[view] }}」命中 {{ viewHitCount }} / {{ tables.length }}</span>
      </div>
    </div>

    <div class="dm-canvas" :class="{ 'dm-canvas--drawer': drawerVisible }">
      <div class="dm-graph-host">
      <RelationGraph
        ref="graphRef"
        :nodes="graphNodes"
        :edges="graphEdges"
        :rankdir="rankdir"
        @node-click="onNodeClick"
      />
      </div>
      <div class="dm-hint">
        {{ level === 'stage' ? '点击环节下钻到实体 → 点实体看推荐表' : '点击实体查看推荐表 · 面包屑可返回环节' }} · 拖拽画布平移 · Ctrl/⌘ + 滚轮缩放 · 节点只读不可拖动
      </div>
    </div>

    <a-drawer
      v-model:visible="drawerVisible"
      :width="440"
      :footer="false"
      :mask="false"
      :esc-to-close="false"
      popup-container=".dm-graphview"
      unmount-on-close
    >
      <template #title>
        <a-space :size="8">
          <span>{{ drawerTitle }}</span>
          <a-tag v-if="activeTable" size="small" :color="TIER_COLORS[activeTable.tier]">{{ TIER_LABELS[activeTable.tier] }}</a-tag>
          <a-tag v-else-if="activeEntity" size="small" color="arcoblue">{{ activeEntity.alias || '实体' }}</a-tag>
        </a-space>
      </template>
      <template v-if="activeTable">
        <a-button size="small" type="text" @click="activeTable = null">
          <template #icon><icon-left /></template>
          返回推荐表
        </a-button>
        <a-descriptions :column="1" size="small" bordered class="dm-desc">
          <a-descriptions-item label="表名">{{ activeTable.name }}</a-descriptions-item>
          <a-descriptions-item label="中文名">{{ activeTable.cnName }}</a-descriptions-item>
          <a-descriptions-item label="档位">
            <a-tag size="small" :color="TIER_COLORS[activeTable.tier]">{{ TIER_LABELS[activeTable.tier] }}</a-tag>
            <span class="dm-muted"> {{ activeTable.layer }} · {{ activeTable.freq }} · 热度 {{ activeTable.heat }}</span>
          </a-descriptions-item>
          <a-descriptions-item label="维护人">{{ activeTable.owner }}</a-descriptions-item>
          <a-descriptions-item label="同步">
            <a-tag size="small" :color="activeTable.syncStatus === 'synced' ? 'green' : (activeTable.syncStatus === 'stale' ? 'orange' : 'red')">
              {{ activeTable.syncStatus === 'synced' ? '已同步' : (activeTable.syncStatus === 'stale' ? '待复核' : '同步异常') }}
            </a-tag>
            <span class="dm-muted"> 上次复核 {{ activeTable.lastVerifiedAt || '—' }}</span>
          </a-descriptions-item>
          <a-descriptions-item label="口径">{{ activeTable.recommendReason }}</a-descriptions-item>
        </a-descriptions>
        <a-divider orientation="left">字段（{{ fields.length }}）</a-divider>
        <a-table :data="fields" :pagination="false" size="small" row-key="name">
          <template #columns>
            <a-table-column title="字段" data-index="name" />
            <a-table-column title="中文" data-index="cn" />
            <a-table-column title="类型" data-index="type" :width="90" />
            <a-table-column title="分级" :width="90">
              <template #cell="{ record }">
                <a-tag size="small" :color="record.sensitivity === 'public' ? 'green' : 'orange'">
                  {{ record.sensitivity }}
                </a-tag>
              </template>
            </a-table-column>
          </template>
        </a-table>
        <div class="dm-table-foot">
          <a-space>
            <router-link :to="{ name: 'data-map-table', params: { tableName: activeTable.name } }">
              <a-button type="outline" size="small">在现状表详情中打开（旧版 7 Tab）</a-button>
            </router-link>
            <a-button type="primary" size="small" @click="goModeling(activeTable.name, activeTable.entityId ?? undefined)">
              去建模
            </a-button>
          </a-space>
        </div>
      </template>

      <template v-else-if="activeEntity">
        <a-descriptions :column="1" size="small" class="dm-desc">
          <a-descriptions-item label="实体">
            {{ activeEntity.name }}
            <a-tag v-if="activeEntity.alias" size="small" color="arcoblue">统一命名：{{ activeEntity.alias }}</a-tag>
            <span class="dm-muted">（{{ activeEntity.id }}）</span>
          </a-descriptions-item>
          <a-descriptions-item label="稳定标识">
            <code class="dm-code">{{ activeEntity.entityCode }}</code>
            <span class="dm-muted"> 注册 {{ activeEntity.registryStatus }} · 管理 {{ activeEntity.manageStatus }}</span>
          </a-descriptions-item>
          <a-descriptions-item label="说明">{{ activeEntity.description }}</a-descriptions-item>
          <a-descriptions-item label="在册表">{{ entityTables.length }} 张</a-descriptions-item>
          <a-descriptions-item label="分层">
            <a-space :size="6" wrap>
              <a-tag v-for="d in layerDist" :key="d.layer" size="small" color="gray">{{ d.layer }} {{ d.count }}</a-tag>
            </a-space>
          </a-descriptions-item>
          <a-descriptions-item label="视角分布">
            <a-space :size="6" wrap>
              <a-tag
                v-for="v in VIEW_KEYS"
                :key="v"
                size="small"
                :color="view === v ? 'arcoblue' : 'gray'"
                class="dm-view-chip"
                @click="toggleView(v)"
              >
                {{ VIEW_LABELS[v] }} {{ entityViewCounts?.[v] ?? 0 }}
              </a-tag>
            </a-space>
          </a-descriptions-item>
          <a-descriptions-item label="直连实体">
            <a-space :size="6" wrap>
              <a-tag v-for="n in neighborNames" :key="n.id" size="small" color="arcoblue">{{ n.label }}</a-tag>
              <span v-if="!neighborNames.length" class="dm-muted">无</span>
            </a-space>
          </a-descriptions-item>
          <a-descriptions-item label="隐含常识">
            <div v-if="!entityRules.length" class="dm-muted">该实体暂无登记的业务常识</div>
            <div v-for="r in entityRules" :key="r.id" class="dm-rule">
              <span class="dm-muted">{{ r.id }}</span> {{ r.text }}
            </div>
          </a-descriptions-item>
        </a-descriptions>
        <a-divider orientation="left">推荐与兜底{{ view === 'all' ? '' : ` · 视角「${VIEW_LABELS[view]}」` }}</a-divider>
        <a-empty
          v-if="!visibleInView.length"
          :description="emptyHint"
        />
        <a-space v-else direction="vertical" fill :size="10">
          <AssetCard
            v-for="t in visibleInView"
            :key="t.name"
            :title="t.name"
            :type="TIER_LABELS[t.tier]"
            :type-color="TIER_COLORS[t.tier]"
            :description="t.recommendReason"
            :meta-lines="[
              `${t.cnName} · ${t.layer} · ${t.freq} · ${t.fieldCount} 字段 · 热度 ${t.heat}`,
              `维护人 ${t.owner} · 复核 ${t.lastVerifiedAt || '—'} · ${tagLine(t)}`
            ]"
            @click="activeTable = t"
          >
            <template #actions>
              <a-tag v-if="t.syncStatus === 'stale'" size="small" color="orange">待复核</a-tag>
              <a-tag v-else-if="t.syncStatus === 'broken'" size="small" color="red">同步异常</a-tag>
            </template>
          </AssetCard>
        </a-space>
        <template v-if="techInView.length">
          <a-divider orientation="left">技术维护（默认折叠）</a-divider>
          <a-collapse :default-active-key="[]">
            <a-collapse-item key="tech" :header="`${techInView.length} 张贴源/应用/维表与非上线表`">
              <a-space direction="vertical" fill :size="8">
                <AssetCard
                  v-for="t in techInView"
                  :key="t.name"
                  :title="t.name"
                  :type="t.layer"
                  type-color="gray"
                  :meta="`${t.cnName} · ${t.layer} · ${t.fieldCount} 字段 · ${t.status}`"
                  :description="t.reason"
                  @click="activeTable = t"
                />
              </a-space>
            </a-collapse-item>
          </a-collapse>
        </template>
        <template v-if="outViewTables.length">
          <a-divider orientation="left">未命中当前视角/筛选</a-divider>
          <a-collapse :default-active-key="[]">
            <a-collapse-item key="out" :header="outViewLabel">
              <a-space direction="vertical" fill :size="8">
                <AssetCard
                  v-for="t in outViewTables"
                  :key="t.name"
                  :title="t.name"
                  :type="TIER_LABELS[t.tier]"
                  type-color="gray"
                  :meta="`${t.cnName} · ${t.layer} · 命中：${matchedViews(t).join(' / ') || '无'}`"
                  :description="t.reason"
                  @click="activeTable = t"
                />
              </a-space>
            </a-collapse-item>
          </a-collapse>
        </template>
        <div class="dm-table-foot">
          <a-space>
            <a-button type="primary" size="small" @click="goModeling(undefined, activeEntity.id, tablesOfEntity(activeEntity.id).map(t => t.name).join(','))">
              按该实体去建模
            </a-button>
          </a-space>
        </div>
      </template>
    </a-drawer>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { IconLeft } from '@arco-design/web-vue/es/icon'
import AssetCard from '@dca-components/common/AssetCard.vue'
import RelationGraph from './RelationGraph.vue'
import { relations as relationState } from '../data/relation-store'
import {
  deriveEntities, deriveTables, deriveStages, entitiesOfStage, stageIdOf, tablesOfEntity, fieldsOfTable, entityName,
  viewHit, viewCountsOf, countByView, VIEW_LABELS, tagCounts, productOptions, productOf, matchesFilter,
  sortTables, DOMAIN_LABELS, IMPLICIT_RULES, PRODUCT_NOTE, type TableFilter, type TableSort,
  TIER_LABELS, TIER_COLORS, type DemoEntity, type DemoTable, type DemoView, type DemoRelationType
} from '../data/derive'

const router = useRouter()

function goModeling (table?: string, concept?: string, tables?: string) {
  const query: Record<string, string> = { tab: 'entity' }
  if (table) {query.table = table}
  if (concept) {query.concept = concept}
  if (tables) {query.tables = tables}
  router.push({ name: 'metadata', query })
}

const entities = computed(() => deriveEntities())
const relations = computed(() => relationState.value)
const tables = deriveTables()
const stages = computed(() => deriveStages())

const VIEW_KEYS: DemoView[] = ['biz', 'risk', 'market', 'tech']
const VIEW_OPTIONS: DemoView[] = ['all', ...VIEW_KEYS]

const graphRef = ref<InstanceType<typeof RelationGraph>>()
const drawerVisible = ref(false)
const activeEntity = ref<DemoEntity | null>(null)
const activeTable = ref<DemoTable | null>(null)
const rankdir = ref<'TB' | 'LR'>('TB')
const view = ref<DemoView>('all')
const level = ref<'stage' | 'entity'>('stage')
const activeStageId = ref<string | null>(null)
const activeStageName = computed(() => stages.value.find(s => s.id === activeStageId.value)?.name ?? '')
const levelModel = computed({
  get: () => level.value,
  set: (v: string) => {
    level.value = v === 'entity' ? 'entity' : 'stage'
    activeStageId.value = null
    closeDrawer()
  }
})

const tagSel = ref<string[]>([])
const prodSel = ref<string[]>([])
const layerSel = ref<string[]>([])
const sortBy = ref<TableSort>('tier')
const filter = computed<TableFilter>(() => ({ tags: tagSel.value, products: prodSel.value }))
const filterActive = computed(() => tagSel.value.length > 0 || prodSel.value.length > 0 || layerSel.value.length > 0)
const tagOptions = tagCounts(tables)
const prodOptions = productOptions(tables)
const layerOptions = [...new Set(tables.map(t => t.layer))].sort()
const filteredCount = computed(() => tables.filter(passes).length)

function passes (t: DemoTable) {
  if (layerSel.value.length && !layerSel.value.includes(t.layer)) {return false}
  return matchesFilter(t, filter.value)
}

function clearFilter () {
  tagSel.value = []
  prodSel.value = []
  layerSel.value = []
}

/** 节点副标题：优先用筛选口径，其次视角口径，都没有时给全量 */
function scopeLabel (matched: number, total: number) {
  if (filterActive.value) {return `筛后 ${matched}/${total}`}
  if (view.value !== 'all') {return `本视角 ${matched}/${total}`}
  return `${total} 张表`
}

const stageGraph = computed(() => {
  const nodes = stages.value.map(s => {
    const ents = entitiesOfStage(s.id)
    const all = ents.flatMap(e => tablesOfEntity(e.id, tables))
    const kept = filterActive.value ? all.filter(passes) : all
    const matched = view.value === 'all' ? kept.length : kept.filter(t => viewHit(t, view.value)).length
    return {
      id: `STAGE:${s.id}`,
      title: s.name,
      sub: `${ents.length} 实体 · ${scopeLabel(matched, all.length)}`,
      kind: 'stage' as const,
      inView: matched > 0
    }
  })
  const agg = new Map<string, { source: string, target: string, label: string, type: DemoRelationType, count: number }>()
  relations.value.forEach(r => {
    const a = stageIdOf(r.src)
    const b = stageIdOf(r.dst)
    if (!a || !b || a === b) {return}
    const key = [a, b].sort().join('|')
    const cur = agg.get(key)
    if (cur) {
      cur.count += 1
      cur.label = `${cur.count} 条关系`
      return
    }
    agg.set(key, { source: `STAGE:${a}`, target: `STAGE:${b}`, label: r.label, type: r.type, count: 1 })
  })
  const edges = [...agg.entries()].map(([key, v]) => ({
    id: `SE:${key}`,
    source: v.source,
    target: v.target,
    label: v.label,
    type: v.type
  }))
  return { nodes, edges }
})

const scopeEntities = computed(() => activeStageId.value ? entitiesOfStage(activeStageId.value) : entities.value)

const entityGraph = computed(() => {
  const inScope = new Set(scopeEntities.value.map(e => e.id))
  const nodes = scopeEntities.value.map(e => {
    const all = tablesOfEntity(e.id, tables)
    const kept = filterActive.value ? all.filter(passes) : all
    const matched = view.value === 'all' ? kept.length : kept.filter(t => viewHit(t, view.value)).length
    return {
      id: e.id,
      title: e.name,
      sub: `${e.kind === 'event' ? '事件' : '实体'} · ${scopeLabel(matched, all.length)}`,
      kind: e.kind,
      inView: matched > 0
    }
  })
  const edges = relations.value
    .filter(r => inScope.has(r.src) && inScope.has(r.dst))
    .map(r => ({ id: r.id, source: r.src, target: r.dst, label: r.label, type: r.type }))
  return { nodes, edges }
})

const graphNodes = computed(() => (level.value === 'stage' ? stageGraph.value.nodes : entityGraph.value.nodes))
const graphEdges = computed(() => (level.value === 'stage' ? stageGraph.value.edges : entityGraph.value.edges))

const entityTables = computed(() => activeEntity.value ? tablesOfEntity(activeEntity.value.id, tables) : [])
const visibleTables = computed(() => entityTables.value.filter(t => t.tier !== 'tech'))
const techTables = computed(() => entityTables.value.filter(t => t.tier === 'tech'))
const inScopeHit = (t: DemoTable) => viewHit(t, view.value) && passes(t)
const visibleInView = computed(() => sortTables(visibleTables.value.filter(inScopeHit), sortBy.value))
const techInView = computed(() => sortTables(techTables.value.filter(inScopeHit), sortBy.value))
const outViewTables = computed(() => (view.value === 'all' && !filterActive.value)
  ? []
  : entityTables.value.filter(t => !inScopeHit(t)))
const outViewLabel = computed(() => filterActive.value
  ? `${outViewTables.value.length} 张未命中当前标签/产品筛选的表`
  : `${outViewTables.value.length} 张未命中「${VIEW_LABELS[view.value]}」视角的表`)
const emptyHint = computed(() => {
  if (activeEntity.value && !entityTables.value.length) {
    return '暂无在册表（仓库权威目录中该实体没有对应物理表）'
  }
  const parts: string[] = []
  if (filterActive.value) {parts.push('标签/产品筛选')}
  if (view.value !== 'all') {parts.push(`视角「${VIEW_LABELS[view.value]}」`)}
  return `当前${parts.join(' + ') || '条件'}下没有推荐/兜底表（可清除筛选或在下方折叠区查看）`
})
const domainCrumb = computed(() => activeEntity.value ? DOMAIN_LABELS[activeEntity.value.domain] : '风险域')
const entityRules = computed(() => activeEntity.value
  ? IMPLICIT_RULES.filter(r => r.entityIds.includes(activeEntity.value!.id))
  : [])
const entityViewCounts = computed(() => activeEntity.value ? viewCountsOf(activeEntity.value.id, tables) : null)
const viewHitCount = computed(() => countByView(tables, view.value))
const fields = computed(() => activeTable.value ? fieldsOfTable(activeTable.value.name) : [])
const drawerTitle = computed(() => activeTable.value ? activeTable.value.cnName : (activeEntity.value?.name ?? ''))
const tierCount = computed(() => ({
  recommended: tables.filter(t => t.tier === 'recommended').length,
  fallback: tables.filter(t => t.tier === 'fallback').length,
  tech: tables.filter(t => t.tier === 'tech').length
}))
const layerDist = computed(() => {
  const m = new Map<string, number>()
  entityTables.value.forEach(t => m.set(t.layer, (m.get(t.layer) ?? 0) + 1))
  return [...m.entries()].map(([layer, count]) => ({ layer, count }))
})
const neighborNames = computed(() => {
  if (!activeEntity.value) {return []}
  const id = activeEntity.value.id
  const seen = new Set<string>()
  const out: Array<{ id: string, label: string }> = []
  relations.value.forEach(r => {
    const other = r.src === id ? r.dst : (r.dst === id ? r.src : null)
    if (!other || seen.has(other)) {return}
    seen.add(other)
    out.push({ id: other, label: `${entityName(other)}（${r.label}）` })
  })
  return out
})

function matchedViews (t: DemoTable) {
  return VIEW_KEYS.filter(v => viewHit(t, v)).map(v => VIEW_LABELS[v])
}

function tagLine (t: DemoTable) {
  const products = productOf(t)
  const tags = t.tags.filter(x => !x.startsWith('产品:'))
  const parts: string[] = []
  if (products.length) {parts.push(`产品：${products.join(' / ')}`)}
  if (tags.length) {parts.push(`标签：${tags.join(' / ')}`)}
  return parts.join(' · ') || '无标签'
}

function toggleView (v: DemoView) {
  view.value = view.value === v ? 'all' : v
}

function onNodeClick (id: string) {
  if (!id) {
    closeDrawer()
    return
  }
  if (id.startsWith('STAGE:')) {
    activeStageId.value = id.slice('STAGE:'.length)
    level.value = 'entity'
    closeDrawer()
    return
  }
  activeEntity.value = entities.value.find(e => e.id === id) ?? null
  activeTable.value = null
  drawerVisible.value = true
}

function closeDrawer () {
  drawerVisible.value = false
  activeEntity.value = null
  activeTable.value = null
}

function backToStages () {
  closeDrawer()
  activeStageId.value = null
  level.value = 'stage'
  graphRef.value?.reset()
}

function backToStageEntities () {
  closeDrawer()
  level.value = 'entity'
  graphRef.value?.reset()
}

watch(drawerVisible, () => nextTick(() => graphRef.value?.fit()))
watch([level, activeStageId, view, tagSel, prodSel, layerSel], () => nextTick(() => graphRef.value?.fit()))
</script>

<style scoped>
.dm-graphview {
  position: relative;
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 700px;
}
.dm-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 12px;
}
.dm-crumb-root,
.dm-crumb-link {
  cursor: pointer;
  color: var(--dca-brand-primary, #165dff);
}
.dm-toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  padding: 0 12px 10px;
}
.dm-toolbar-side {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.dm-sep {
  width: 1px;
  height: 18px;
  background: var(--dca-border-light, #e5e6eb);
}
.dm-tier {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--dca-text-secondary, #4e5969);
}
.dm-dot {
  display: inline-block;
  width: 8px;
  height: 8px;
  border-radius: 50%;
}
.dm-dot--g { background: #00b42a; }
.dm-dot--b { background: #165dff; }
.dm-dot--k { background: #86909c; }
.dm-view-chip {
  cursor: pointer;
}
.dm-code {
  background: rgba(0, 0, 0, 0.04);
  padding: 0 4px;
  border-radius: 3px;
  font-size: 12px;
}
.dm-rule {
  font-size: 12px;
  line-height: 1.6;
}
.dm-canvas {
  position: relative;
  height: clamp(500px, calc(100vh - 300px), 720px);
}
.dm-canvas--drawer {
  padding-right: 452px;
}
.dm-graphview--drawer .dm-head,
.dm-graphview--drawer .dm-toolbar {
  padding-right: 452px;
}
.dm-graph-host {
  width: 100%;
  height: 100%;
}
.dm-hint {
  position: absolute;
  left: 12px;
  bottom: 10px;
  font-size: 12px;
  color: var(--dca-text-tertiary, #86909c);
  background: rgba(255, 255, 255, 0.86);
  padding: 4px 8px;
  border-radius: 4px;
}
.dm-desc {
  margin-bottom: 8px;
}
.dm-muted {
  color: var(--dca-text-tertiary, #86909c);
}
.dm-table-foot {
  margin-top: 12px;
  text-align: right;
}
/* 抽屉挂在本组件内且无遮罩，容器本身必须放行指针，否则面包屑与画布点不到 */
.dm-graphview :deep(.arco-drawer-container) {
  pointer-events: none;
}
.dm-graphview :deep(.arco-drawer) {
  pointer-events: auto;
}
</style>
