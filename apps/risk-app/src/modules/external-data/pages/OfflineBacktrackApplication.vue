<template>
  <div class="offline-backtrack">
    <a-card class="apply-card" :bordered="false">
      <div class="page-heading"><span class="heading-bar" />回溯测试申请</div>

      <div class="form-row">
        <div class="form-label is-required">回溯机构</div>
        <div class="form-control agency-control">
          <a-select v-model="form.agencyId" placeholder="请选择合作机构" style="width: 260px">
            <a-option v-for="a in agencies" :key="a.id" :value="a.id">
              {{ a.agencyName }}（{{ a.agencyCode }}）
            </a-option>
          </a-select>
          <a-tag v-if="selectedAgency" size="medium" color="arcoblue">{{ selectedAgency.agencyCode }}</a-tag>
          <span v-if="selectedAgency" class="table-tip">征信编号 {{ selectedAgency.licenseNo }}</span>
        </div>
      </div>

      <div class="form-row">
        <div class="form-label is-required">
          添加样本<span v-if="samples.length" class="sample-count">{{ samples.length }}</span>
        </div>
        <div class="form-control">
          <div class="sample-grid">
            <button type="button" class="sample-add" @click="openSampleModal()">
              <span class="sample-add-icon"><icon-plus /></span>
              <span>添加样本</span>
            </button>
            <div v-for="s in samples" :key="s.uid" class="sample-card">
              <div class="sample-card-head">
                <a-tag size="small" :color="s.kind === 'library' ? 'arcoblue' : 'purple'">
                  {{ s.kind === 'library' ? '样本库' : 'CSV' }}
                </a-tag>
                <a-space :size="2">
                  <a-button type="text" size="mini" @click="openSampleModal(s)">编辑</a-button>
                  <a-button type="text" size="mini" status="danger" @click="removeSample(s)">删除</a-button>
                </a-space>
              </div>
              <div class="sample-card-name" :title="s.name">{{ s.name }}</div>
              <div class="sample-card-meta">
                {{ s.columns.length }} 列 · {{ s.rows.length.toLocaleString() }} 行
                <span v-if="s.skipped"> · 跳过 {{ s.skipped }} 行</span>
              </div>
              <div class="sample-card-external">
                <span class="card-sub-label">外数</span>
                <a-tag v-for="n in s.externalData" :key="n" size="small" color="arcoblue" :title="n">
                  {{ shortProductName(n) }}
                </a-tag>
              </div>
              <div class="sample-card-check">
                <a-tag size="small" color="green">字段校验通过（{{ s.checks.length }} 项）</a-tag>
              </div>
            </div>
          </div>
          <div class="table-tip sample-tip">
            每个样本单独添加：在弹窗内完成样本来源、外数选择与必填字段校验；已添加的样本可点「编辑」调整外数与字段，点「删除」移除。
          </div>
        </div>
      </div>

      <div class="form-row">
        <div class="form-label is-required">申请说明</div>
        <div class="form-control">
          <a-textarea
            v-model="form.description"
            class="description-input"
            placeholder="请填写回溯原因以及必要性说明"
            :rows="4"
            :max-length="500"
            show-word-limit
          />
        </div>
      </div>

      <div class="step-footer">
        <a-button @click="goBack">取消申请</a-button>
        <a-button type="primary" :loading="submitting" @click="submitApplication">
          <template #icon><icon-check-circle /></template>
          提交回溯申请
        </a-button>
      </div>
    </a-card>

    <!-- 添加样本弹窗：样本来源 → 选择外数 → 匹配必填字段并校验，全部完成后才落为样本 -->
    <a-modal
      v-model:visible="sampleModalVisible"
      :title="isEditing ? '编辑样本' : '添加样本'"
      :width="640"
      :body-style="{ maxHeight: 'calc(100vh - 180px)', overflowY: 'auto' }"
      @cancel="onModalCancel"
    >
      <a-steps :current="draftStep + 1" small class="draft-steps" :changeable="draftMaxStep > 0" @change="onStepChange">
        <a-step title="样本来源" />
        <a-step title="选择外数" />
        <a-step title="匹配校验" />
      </a-steps>

      <transition name="step-fade">
        <div v-show="draftStep === 0" class="draft-section">
        <div class="section-title">1. 样本来源</div>
        <a-radio-group v-model="sampleSource" type="button" class="source-switch" :disabled="isEditing" @change="onSourceChange">
          <a-radio value="library">从样本库添加</a-radio>
          <a-radio value="upload">上传 CSV 样本</a-radio>
        </a-radio-group>
        <div v-if="isEditing" class="table-tip edit-source-note">编辑模式仅调整外数与字段匹配，样本来源不可修改。</div>

        <template v-if="sampleSource === 'library'">
          <div class="modal-field">
            <div class="modal-label is-required">样本库</div>
            <a-select v-model="picker.database" placeholder="请选择样本库" :disabled="isEditing" @change="onDatabaseChange">
              <a-option v-for="db in databaseOptions" :key="db" :value="db">{{ db }}</a-option>
            </a-select>
          </div>
          <div class="modal-field">
            <div class="modal-label is-required">样本表</div>
            <a-select
              v-model="picker.table"
              :placeholder="picker.database ? '请选择样本表' : '请先选择样本库'"
              :disabled="isEditing || !picker.database"
              allow-search
              @change="prepareLibraryDraft"
            >
              <a-option v-for="t in tableOptions" :key="t.fullName" :value="t.fullName">
                {{ t.table }}（{{ t.description }}）
              </a-option>
            </a-select>
          </div>
          <div v-if="pickerColumns.length" class="modal-preview">
            <span class="table-tip">表字段（{{ pickerColumns.length }}）：</span>
            <a-tag v-for="c in pickerColumns.slice(0, 10)" :key="c" size="small">{{ c }}</a-tag>
            <span v-if="pickerColumns.length > 10" class="table-tip">等 {{ pickerColumns.length }} 列</span>
          </div>
        </template>

        <template v-else>
          <div class="modal-field">
            <div class="modal-label is-required">CSV 文件</div>
            <template v-if="isEditing">
              <a-tag size="small" color="purple">{{ csvDraftName || draft?.name }}</a-tag>
            </template>
            <template v-else>
              <a-upload
                :key="uploadKey"
                :auto-upload="false"
                :limit="1"
                :show-file-list="false"
                accept=".csv"
                @change="onModalUploadChange"
              >
                <template #upload-button>
                  <div class="upload-drop">
                    <p class="arco-upload-drag-icon"><icon-upload /></p>
                    <div class="upload-title">点击或拖拽 CSV 文件到此处</div>
                    <div class="table-tip">每次添加一个 CSV 样本，仅支持 UTF-8 编码</div>
                  </div>
                </template>
              </a-upload>
              <div v-if="pendingCsv" class="pending-file">
                <a-tag size="small" color="green">{{ pendingCsv.name }}</a-tag>
                <a-button type="text" size="mini" @click="clearPendingCsv">移除</a-button>
              </div>
            </template>
          </div>
        </template>

          <div v-if="draft" class="draft-ready">
            <a-tag size="small" :color="isEditing ? 'arcoblue' : 'green'">
              {{ isEditing ? '编辑中' : '样本已就绪' }}
            </a-tag>
            <span class="table-tip">{{ draft.name }} · {{ draft.columns.length }} 列 / {{ draft.rows.length.toLocaleString() }} 行</span>
          </div>
        </div>
      </transition>

      <transition name="step-fade">
        <div v-show="draftStep === 1" class="draft-section">
        <div class="section-title">2. 选择外数（可多选）</div>
        <a-select
          v-model="draftExternalData"
          multiple
          allow-search
          :max-tag-count="4"
          placeholder="请选择外部数据（可多选）"
          @change="onDraftExternalDataChange"
        >
          <a-option v-for="e in externalDataOptions" :key="e.name" :value="e.name">
            {{ e.name }}｜{{ e.interfaceId }}
          </a-option>
        </a-select>
        <div v-if="draftProducts.length" class="required-list">
          <div v-for="e in draftProducts" :key="e.name" class="required-row">
            <a-tag size="small" color="arcoblue">{{ e.name }}</a-tag>
            <span class="table-tip">必填字段：</span>
            <a-tag v-for="k in e.requiredParams" :key="k" size="small" color="orange">{{ paramLabel(k) }}</a-tag>
          </div>
        </div>
        <div v-if="draftExternalData.length" class="draft-summary">
          已选 {{ draftExternalData.length }} 个外数，需匹配 {{ draftDefs.length }} 个必填字段
        </div>
        </div>
      </transition>

      <transition name="step-fade">
        <div v-show="draftStep === 2" class="draft-section">
        <div class="section-title">3. 匹配外数必填字段并校验</div>
        <template v-if="!draftExternalData.length">
          <div class="table-tip">请先选择外部数据，必填字段会自动列出。</div>
        </template>
        <template v-else-if="!draft">
          <div class="table-tip">请先选择样本表或上传 CSV 文件，字段候选来自该样本的列。</div>
        </template>
        <template v-else>
          <div class="draft-match-toolbar">
            <a-button type="dashed" size="small" @click="toggleFieldPicker">
              <template #icon><icon-plus /></template>
              新增字段
            </a-button>
            <span class="table-tip">必填字段来自所选外数；额外字段可从当前样本表的列中选择</span>
          </div>
          <div v-if="fieldPickerVisible" class="field-picker">
            <div class="field-picker-head">
              <span class="field-picker-title">从样本表中选择字段</span>
              <span class="table-tip">已绑定的列不可重复选择</span>
            </div>
            <a-input-search
              v-model="fieldPickerKeyword"
              size="small"
              allow-clear
              placeholder="搜索样本列名"
              class="field-picker-search"
            />
            <div class="field-picker-list">
              <a-checkbox-group v-model="pickedSampleColumns">
                <a-checkbox
                  v-for="c in sampleColumnOptions"
                  :key="c"
                  :value="c"
                  :disabled="boundSampleColumns.includes(c)"
                >
                  {{ c }}
                </a-checkbox>
              </a-checkbox-group>
              <div v-if="!sampleColumnOptions.length" class="table-tip">样本表暂无可选列</div>
            </div>
            <div class="field-picker-footer">
              <a-button size="mini" @click="closeFieldPicker">取消</a-button>
              <a-button type="primary" size="mini" :disabled="!pickedSampleColumns.length" @click="addCustomFields">
                添加（{{ pickedSampleColumns.length }}）
              </a-button>
            </div>
          </div>
          <div class="draft-match-head">
            <span>字段</span>
            <span>格式要求</span>
            <span>样本列</span>
            <span>校验</span>
          </div>
          <div v-for="d in draftDefs" :key="d.key" class="draft-match-row">
            <div class="draft-param-cell">
              <a-input
                v-if="d.custom"
                v-model="d.label"
                size="mini"
                class="draft-custom-input"
                @change="resetDraftValidation"
              />
              <span v-else class="draft-param">{{ d.label }}</span>
              <a-button
                v-if="d.custom"
                type="text"
                size="mini"
                status="danger"
                class="draft-row-remove"
                title="移除该字段"
                @click="removeCustomField(d.key)"
              >
                <template #icon><icon-delete /></template>
              </a-button>
            </div>
            <span class="draft-rule">{{ d.rule }}</span>
            <a-select
              v-model="draftBindings[d.key]"
              size="small"
              allow-search
              allow-clear
              placeholder="选择该样本的列"
              @change="resetDraftValidation"
            >
              <a-option v-for="c in draft.columns" :key="c" :value="c">{{ c }}</a-option>
            </a-select>
            <a-tag v-if="draftResults[d.key]" size="small" :color="draftResults[d.key]?.ok ? 'green' : 'red'">
              {{ draftResults[d.key]?.ok ? '通过' : '未通过' }}
            </a-tag>
          </div>
          <div class="draft-check-actions">
            <a-button type="outline" size="small" :loading="validating" @click="validateDraft">
              <template #icon><icon-safe /></template>
              校验字段
            </a-button>
            <a-tag v-if="draftValidation === 'success'" size="small" color="green">
              校验通过，可{{ isEditing ? '保存修改' : '添加该样本' }}
            </a-tag>
            <a-tag v-else-if="draftValidation === 'error'" size="small" color="red">校验未通过，请调整字段后重试</a-tag>
            <span v-else class="table-tip">点击「{{ isEditing ? '保存修改' : '添加样本' }}」将自动校验</span>
          </div>
          <div v-for="c in failedChecks" :key="c.key" class="draft-error">
            {{ c.label }}：{{ c.errors.join('；') }}
          </div>
          <div class="table-tip draft-tip">
            逐字段按上述格式要求校验，命中率不低于 95%，同一字段不可重复绑定。
          </div>
        </template>
        </div>
      </transition>

      <template #footer>
        <div class="wizard-footer">
          <a-button v-if="draftStep > 0" @click="prevStep">上一步</a-button>
          <span v-else />
          <a-space>
            <a-button @click="cancelSampleModal">取消</a-button>
            <a-button v-if="draftStep < 2" type="primary" @click="nextStep">下一步</a-button>
            <a-button v-else type="primary" :loading="validating" @click="confirmSampleModal">
              {{ isEditing ? '保存修改' : '添加样本' }}
            </a-button>
          </a-space>
        </div>
      </template>
    </a-modal>

    <a-modal v-model:visible="successVisible" title="申请已提交" :footer="false">
      <a-result status="success" title="外数离线回溯申请已提交，状态为「审批中」">
        <template #subtitle>
          {{ samples.length }} 个样本（{{ sampleSourceText }}）· 合计 {{ totalSampleRows.toLocaleString() }} 行 ·
          外部数据 {{ allExternalData.length }} 个 · 每个样本的字段均已校验通过。审批与执行进度可在「服务任务列表」查看。
        </template>
        <template #extra>
          <a-space>
            <a-button @click="goBack">返回服务场景</a-button>
            <a-button type="primary" @click="goTaskList">查看服务任务列表</a-button>
          </a-space>
        </template>
      </a-result>
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { Message, type UploadFile } from '@arco-design/web-vue'
import { IconUpload, IconSafe, IconCheckCircle, IconPlus, IconDelete } from '@arco-design/web-vue/es/icon'
import { fetchEnabledAgencies } from '../api/creditAgency'
import type { CreditAgency } from '../mock/creditAgencies'
import { listOnlineSampleTables, listHiveTableColumns, type HiveTableItem } from '../mock/hiveTables'
import { externalDataCatalogMock, unionRequiredParams, type ParamKey } from '../mock/externalDataCatalog'
import { makeStableRng } from '../mock/stableHash'
import { useExternalDataStore } from '@/modules/external-data/stores'

const router = useRouter()
const store = useExternalDataStore()

/* ---------- 基础表单 ---------- */
const agencies = ref<CreditAgency[]>([])
const form = reactive({ agencyId: '', description: '' })
const selectedAgency = computed(() => agencies.value.find((a) => a.id === form.agencyId) || null)

const loadAgencies = async () => {
  agencies.value = await fetchEnabledAgencies()
}

/* ---------- 样本库与外数目录 ---------- */
type SampleKind = 'library' | 'upload'
interface SampleEntry {
  uid: string
  kind: SampleKind
  name: string
  database?: string
  table?: string
  columns: string[]
  rows: Record<string, string>[]
  skipped?: number
  /** 该样本在添加时选择的外数与字段映射，样本之间彼此独立 */
  externalData: string[]
  bindings: Record<string, string>
  checks: SampleCheck[]
  /** 第三步中从样本列新增的自定义字段 */
  customFields?: MatchFieldDef[]
}

interface SampleCheck {
  key: string
  label: string
  uid: string
  name: string
  col: string
  ok: boolean
  hit: number
  total: number
  errors: string[]
  badRows: string[]
}

const samples = ref<SampleEntry[]>([])
const sampleTables = ref<HiveTableItem[]>([])
const externalDataOptions = externalDataCatalogMock
const allExternalData = computed(() => Array.from(new Set(samples.value.flatMap((s) => s.externalData))))
const totalSampleRows = computed(() => samples.value.reduce((n, s) => n + s.rows.length, 0))
const sampleSourceText = computed(() => samples.value.map((s) => s.name).join('、') || '—')
const shortProductName = (name: string) => {
  const [prefix, ...rest] = name.split('-')
  if (rest.length && ['百行', '朴道', '钱塘'].includes(prefix)) {
    return rest.join('-')
  }
  return name
}

const loadSampleTables = async () => {
  sampleTables.value = await listOnlineSampleTables()
  if (!picker.database && databaseOptions.value.length) {
    picker.database = databaseOptions.value[0]
  }
}

/* ---------- 添加样本弹窗状态 ---------- */
const sampleModalVisible = ref(false)
const sampleSource = ref<SampleKind>('library')
const picker = reactive({ database: '', table: '' })
const pendingCsv = ref<{ name: string; file: File } | null>(null)
const uploadKey = ref(0)
let csvSeq = 0
let csvParseSeq = 0

interface DraftSample {
  uid: string
  kind: SampleKind
  name: string
  database?: string
  table?: string
  columns: string[]
  rows: Record<string, string>[]
  skipped?: number
}
const draft = ref<DraftSample | null>(null)
const draftExternalData = ref<string[]>([])
const draftBindings = reactive<Record<string, string>>({ name: '', mobile: '', certNo: '' })
const draftResults = reactive<Record<string, SampleCheck | null>>({ name: null, mobile: null, certNo: null })
const draftValidation = ref<'idle' | 'processing' | 'success' | 'error'>('idle')
const validating = ref(false)
const draftCustomDefs = ref<MatchFieldDef[]>([])
const fieldPickerVisible = ref(false)
const fieldPickerKeyword = ref('')
const pickedSampleColumns = ref<string[]>([])

const databaseOptions = computed(() => Array.from(new Set(sampleTables.value.map((t) => t.database))))
const tableOptions = computed(() => sampleTables.value.filter((t) => t.database === picker.database))
const pickerColumns = computed(() => (picker.table ? listHiveTableColumns(picker.table) : []))
const draftProducts = computed(() => externalDataOptions.filter((e) => draftExternalData.value.includes(e.name)))
const paramLabel = (k: ParamKey) => PARAM_LABELS[k]
const PARAM_LABELS: Record<ParamKey, string> = { name: '姓名', mobile: '手机号', certNo: '身份证号' }

interface MatchFieldDef {
  key: string
  label: string
  rule: string
  re: RegExp
  match: RegExp[]
  custom?: boolean
}
const PARAM_DEFS: MatchFieldDef[] = [
  { key: 'name', label: '姓名', rule: '中文（含·）或英文名', re: /^([\u4e00-\u9fa5]{2,}(?:·[\u4e00-\u9fa5]{2,})*)|([A-Za-z]+(?:\s+[A-Za-z.]+)*)$/, match: [/^cust_name$/i, /^name$/i, /^user_?name$/i, /姓名/] },
  { key: 'mobile', label: '手机号', rule: '1[3-9] 开头 11 位数字', re: /^1[3-9]\d{9}$/, match: [/^mobile$/i, /(^|_)phone($|_)/i, /^phone$/i, /手机/] },
  { key: 'certNo', label: '身份证号', rule: '18 位（末位允许 X）', re: /^\d{17}[\dXx]$/, match: [/^cert_?no$/i, /^id_?no$/i, /^id_?card$/i, /身份证/] },
]

/** 当前弹窗内所选外数要求的必填字段 + 从样本列新增的自定义字段 */
const draftDefs = computed<MatchFieldDef[]>(() => {
  const keys = unionRequiredParams(draftExternalData.value)
  return [
    ...PARAM_DEFS.filter((d) => keys.includes(d.key as ParamKey)),
    ...draftCustomDefs.value,
  ]
})

const sampleColumnOptions = computed(() => {
  const kw = fieldPickerKeyword.value.trim().toLowerCase()
  return draft.value?.columns.filter((c) => !kw || c.toLowerCase().includes(kw)) ?? []
})
const boundSampleColumns = computed(() => Object.values(draftBindings).filter(Boolean))
const customFieldKey = (col: string) => `custom:${col}`

/** 弹窗分步：0 样本来源 / 1 选择外数 / 2 匹配校验 */
const draftStep = ref(0)
const draftMaxStep = ref(0)
const editingUid = ref<string | null>(null)
const csvDraftName = ref('')
const isEditing = computed(() => Boolean(editingUid.value))

const failedChecks = computed(() => draftDefs.value
  .map((d) => ({ key: d.key, label: d.label, check: draftResults[d.key] }))
  .filter((x) => x.check && !x.check.ok)
  .map((x) => ({ key: x.key, label: x.label, errors: x.check!.errors })))

const resetDraftValidation = () => {
  draftValidation.value = 'idle'
  for (const d of draftDefs.value) {
    draftResults[d.key] = null
  }
}

const resetDraftData = () => {
  draft.value = null
  resetDraftValidation()
  for (const d of PARAM_DEFS) {
    draftBindings[d.key] = ''
  }
  for (const key of Object.keys(draftBindings)) {
    if (key.startsWith('custom:')) delete draftBindings[key]
  }
  for (const key of Object.keys(draftResults)) {
    if (key.startsWith('custom:')) delete draftResults[key]
  }
  draftCustomDefs.value = []
  fieldPickerVisible.value = false
  fieldPickerKeyword.value = ''
  pickedSampleColumns.value = []
}

const resetSampleModal = () => {
  sampleSource.value = 'library'
  picker.table = ''
  pendingCsv.value = null
  uploadKey.value += 1
  draftExternalData.value = []
  resetDraftData()
  csvParseSeq += 1
  draftStep.value = 0
  draftMaxStep.value = 0
  editingUid.value = null
  csvDraftName.value = ''
}

/** 新增时无参；编辑时回填样本来源、外数、字段映射与校验结果，默认落在第三步 */
const openSampleModal = (sample?: SampleEntry) => {
  if (!picker.database && databaseOptions.value.length) {
    picker.database = databaseOptions.value[0]
  }
  resetSampleModal()
  if (sample) {
    editingUid.value = sample.uid
    sampleSource.value = sample.kind
    picker.database = sample.database || picker.database
    picker.table = sample.table || ''
    csvDraftName.value = sample.kind === 'upload' ? sample.name : ''
    draft.value = {
      uid: sample.uid,
      kind: sample.kind,
      name: sample.name,
      database: sample.database,
      table: sample.table,
      columns: [...sample.columns],
      rows: sample.rows,
      skipped: sample.skipped,
    }
    draftExternalData.value = [...sample.externalData]
    draftCustomDefs.value = (sample.customFields || []).map((d) => ({ ...d, custom: true }))
    for (const d of draftDefs.value) {
      draftBindings[d.key] = sample.bindings[d.key] || ''
    }
    for (const c of sample.checks) {
      draftResults[c.key] = c
    }
    draftValidation.value = 'success'
    draftStep.value = 2
    draftMaxStep.value = 2
  }
  sampleModalVisible.value = true
}

/** Arco Steps 抛出的是 1 基步骤号，页面内部使用 0 基 */
const onStepChange = (step: number) => {
  const target = step - 1
  if (target >= 0 && target <= draftMaxStep.value) {
    draftStep.value = target
  }
}

const nextStep = () => {
  if (draftStep.value === 0) {
    if (!draft.value) {
      Message.warning('请先选择样本表或上传 CSV 文件')
      return
    }
    draftStep.value = 1
    draftMaxStep.value = Math.max(draftMaxStep.value, 1)
    return
  }
  if (draftStep.value === 1) {
    if (!draftExternalData.value.length) {
      Message.warning('请选择该样本对应的外部数据')
      return
    }
    draftStep.value = 2
    draftMaxStep.value = 2
    autoBindDraft()
  }
}

const prevStep = () => {
  draftStep.value = Math.max(0, draftStep.value - 1)
}

const cancelSampleModal = () => {
  sampleModalVisible.value = false
  resetSampleModal()
}

const onModalCancel = () => {
  resetSampleModal()
}

const onSourceChange = () => {
  resetDraftData()
  pendingCsv.value = null
  uploadKey.value += 1
  csvParseSeq += 1
  draftStep.value = 0
}

const onDatabaseChange = () => {
  picker.table = ''
  resetDraftData()
  draftStep.value = 0
}

/* ---------- 样本库表读取（mock 数据按表名固定种子生成） ---------- */
const GEN_NAMES = ['张伟', '王芳', '李娜', '刘洋', '陈静', '赵磊', '孙七', '周涛', '吴霞', '郑强']
const GEN_PROV = ['110', '310', '440', '510', '330', '420', '320', '610']

const genIdNo = (rng: () => number) => {
  const d = () => String(Math.floor(rng() * 10))
  const region = GEN_PROV[Math.floor(rng() * GEN_PROV.length)] + d() + d() + d()
  const year = String(1965 + Math.floor(rng() * 45))
  const month = String(1 + Math.floor(rng() * 12)).padStart(2, '0')
  const day = String(1 + Math.floor(rng() * 28)).padStart(2, '0')
  const seq = d() + d() + d()
  const body = `${region}${year}${month}${day}${seq}`
  const weights = [7, 9, 10, 5, 8, 4, 2, 1, 6, 3, 7, 9, 10, 5, 8, 4, 2]
  const checkMap = '10X98765432'
  const sum = body.split('').reduce((acc, ch, i) => acc + Number(ch) * weights[i], 0)
  return `${body}${checkMap[sum % 11]}`
}

const genMobile = (rng: () => number) => {
  const seg = ['3', '5', '7', '8', '9'][Math.floor(rng() * 5)]
  let rest = ''
  for (let i = 0; i < 9; i++) {
    rest += String(Math.floor(rng() * 10))
  }
  return `1${seg}${rest}`
}

const buildLibraryRows = (fullName: string): { columns: string[]; rows: Record<string, string>[] } => {
  const cols = Array.from(new Set(['cust_name', ...listHiveTableColumns(fullName)]))
  const rng = makeStableRng(fullName)
  const rows: Record<string, string>[] = []
  for (let r = 0; r < 50; r++) {
    const row: Record<string, string> = { __rowNo: String(r + 1) }
    for (const c of cols) {
      if (c === 'cust_name') {
        row[c] = GEN_NAMES[Math.floor(rng() * GEN_NAMES.length)]
      } else if (c === 'cert_no') {
        row[c] = genIdNo(rng)
      } else if (c === 'mobile') {
        row[c] = genMobile(rng)
      } else if (c === 'create_time' || c === 'sample_date') {
        row[c] = `2026-0${1 + Math.floor(rng() * 9)}-1${Math.floor(rng() * 9)}`
      } else if (c === 'extraParam') {
        row[c] = '{}'
      } else if (c === 'backid') {
        row[c] = `BACK-2026-${String(1000 + Math.floor(rng() * 8999))}`
      } else if (c === 'source_product') {
        row[c] = '外数回溯样本库'
      } else if (c === 'interface_id') {
        row[c] = `IF-0${Math.floor(rng() * 20)}`
      } else if (c === 'load_time') {
        row[c] = `2026-10-0${1 + Math.floor(rng() * 9)} 02:10:00`
      } else {
        row[c] = String(Math.floor(rng() * 9999))
      }
    }
    rows.push(row)
  }
  return { columns: cols, rows }
}

const prepareLibraryDraft = () => {
  const fullName = picker.table
  resetDraftData()
  if (!fullName) {
    return
  }
  if (samples.value.some((s) => s.uid === fullName)) {
    Message.warning(`样本「${fullName}」已在列表中`)
    picker.table = ''
    return
  }
  const meta = sampleTables.value.find((t) => t.fullName === fullName)
  if (!meta) {
    Message.warning('样本表不存在，请重新选择')
    return
  }
  const { columns, rows } = buildLibraryRows(fullName)
  draft.value = { uid: fullName, kind: 'library', name: fullName, database: meta.database, table: meta.table, columns, rows }
  autoBindDraft()
}

/* ---------- CSV 解析（弹窗内解析完成后才能进入匹配校验） ---------- */
const splitCsvLine = (line: string): string[] => {
  const out: string[] = []
  let cur = ''
  let inQuote = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (inQuote) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"'
        i++
      } else if (ch === '"') {
        inQuote = false
      } else {
        cur += ch
      }
    } else if (ch === '"') {
      inQuote = true
    } else if (ch === ',') {
      out.push(cur.trim())
      cur = ''
    } else {
      cur += ch
    }
  }
  out.push(cur.trim())
  return out
}

const parseCsvText = (text: string): { columns: string[]; rows: Record<string, string>[]; skipped: number } => {
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length)
  if (!lines.length) {
    return { columns: [], rows: [], skipped: 0 }
  }
  const columns = splitCsvLine(lines[0]).filter((c) => c)
  const rows: Record<string, string>[] = []
  let skipped = 0
  for (let i = 1; i < lines.length; i++) {
    const cells = splitCsvLine(lines[i])
    if (cells.length !== columns.length) {
      skipped++
      continue
    }
    const row: Record<string, string> = { __rowNo: String(rows.length + 1) }
    columns.forEach((c, idx) => {
      row[c] = cells[idx]
    })
    rows.push(row)
  }
  return { columns, rows, skipped }
}

const onModalUploadChange = (_fileList: UploadFile[], fileItem?: UploadFile) => {
  if (!fileItem) {
    return
  }
  if (!/\.csv$/i.test(fileItem.name)) {
    Message.error(`「${fileItem.name}」不是 CSV 文件，已忽略`)
    return
  }
  const file = fileItem.file as File | undefined
  if (!file) {
    Message.error('未取到文件内容，请重新选择')
    return
  }
  pendingCsv.value = { name: fileItem.name, file }
  draft.value = null
  resetDraftValidation()
  const seq = ++csvParseSeq
  const reader = new FileReader()
  reader.onload = () => {
    if (seq !== csvParseSeq) {
      return
    }
    const { columns, rows, skipped } = parseCsvText(String(reader.result || '').replace(/^\uFEFF/, ''))
    if (!columns.length || !rows.length) {
      Message.error(`「${fileItem.name}」未能解析出有效表头与数据行`)
      return
    }
    draft.value = {
      uid: `csv-${Date.now()}-${++csvSeq}`,
      kind: 'upload',
      name: fileItem.name,
      columns,
      rows,
      skipped,
    }
    autoBindDraft()
    Message.success(`「${fileItem.name}」解析成功：${columns.length} 列、${rows.length} 行`)
  }
  reader.onerror = () => {
    if (seq === csvParseSeq) {
      Message.error('文件读取失败，请确认文件未被占用')
    }
  }
  reader.readAsText(file, 'UTF-8')
}

const clearPendingCsv = () => {
  pendingCsv.value = null
  draft.value = null
  resetDraftValidation()
  uploadKey.value += 1
  csvParseSeq += 1
  draftStep.value = 0
}

/* ---------- 外数必填字段：自动预填与逐样本校验 ---------- */
const autoBindDraft = () => {
  const current = draft.value
  if (!current) {
    return
  }
  for (const d of draftDefs.value) {
    if (draftBindings[d.key] && current.columns.includes(draftBindings[d.key])) {
      continue
    }
    draftBindings[d.key] = current.columns.find((c) => d.match.some((p) => p.test(c))) || ''
  }
}

const onDraftExternalDataChange = () => {
  resetDraftValidation()
  for (const d of draftDefs.value) {
    draftBindings[d.key] = ''
  }
  autoBindDraft()
}

/* ---------- 新增字段：从当前样本表的列中选择 ---------- */
const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const toggleFieldPicker = () => {
  fieldPickerVisible.value = !fieldPickerVisible.value
  if (fieldPickerVisible.value) {
    fieldPickerKeyword.value = ''
    pickedSampleColumns.value = []
  }
}

const closeFieldPicker = () => {
  fieldPickerVisible.value = false
  pickedSampleColumns.value = []
}

const addCustomFields = () => {
  for (const col of pickedSampleColumns.value) {
    if (boundSampleColumns.value.includes(col)) {
      continue
    }
    const key = customFieldKey(col)
    if (draftCustomDefs.value.some((d) => d.key === key)) {
      continue
    }
    draftCustomDefs.value.push({
      key,
      label: col,
      rule: '自定义字段（非空率 ≥ 95%）',
      re: /\S/,
      match: [new RegExp(`^${escapeRegExp(col)}$`, 'i')],
      custom: true,
    })
    draftBindings[key] = col
  }
  closeFieldPicker()
  resetDraftValidation()
}

const removeCustomField = (key: string) => {
  draftCustomDefs.value = draftCustomDefs.value.filter((d) => d.key !== key)
  delete draftBindings[key]
  delete draftResults[key]
  resetDraftValidation()
}

const checkSampleColumn = (def: MatchFieldDef, sample: DraftSample, col: string): SampleCheck => {
  const base = { key: def.key, label: def.label, uid: sample.uid, name: sample.name, col, total: sample.rows.length }
  if (!sample.columns.includes(col)) {
    return { ...base, ok: false, hit: 0, errors: ['该列不在样本中'], badRows: [] }
  }
  let hit = 0
  let empty = 0
  const badRows: string[] = []
  for (const row of sample.rows) {
    const v = (row[col] ?? '').trim()
    if (!v) {
      empty++
      continue
    }
    if (def.re.test(v)) {
      hit++
    } else if (badRows.length < 5) {
      badRows.push(row.__rowNo)
    }
  }
  if (sample.rows.length && empty === sample.rows.length) {
    return { ...base, ok: false, hit: 0, errors: ['该列全部为空值'], badRows: [] }
  }
  if (hit === 0) {
    return { ...base, ok: false, hit: 0, errors: [`无一行符合「${def.rule}」，疑似绑错列`], badRows }
  }
  const errors: string[] = []
  if (badRows.length) {
    errors.push(def.custom ? `${badRows.length} 行为空` : `${badRows.length} 行格式不符`)
  }
  if (empty) {
    errors.push(`${empty} 行为空值`)
  }
  const ok = sample.rows.length > 0 && hit / sample.rows.length >= 0.95
  if (!ok && !errors.length) {
    errors.push(`格式命中率 ${Math.round((hit / sample.rows.length) * 100)}% 低于 95%`)
  }
  return { ...base, ok, hit, errors, badRows }
}

const validateDraft = async () => {
  const current = draft.value
  if (!current) {
    Message.warning('请先选择样本表或上传 CSV 文件')
    return
  }
  if (!draftExternalData.value.length) {
    Message.warning('请先选择外部数据')
    return
  }
  const missing = draftDefs.value.filter((d) => !draftBindings[d.key])
  if (missing.length) {
    Message.warning(`请匹配必填字段：${missing.map((d) => d.label).join('、')}`)
    return
  }
  validating.value = true
  draftValidation.value = 'processing'
  await new Promise((r) => setTimeout(r, 400))
  const checks = draftDefs.value.map((d) => {
    const col = draftBindings[d.key]
    const dup = draftDefs.value.find((x) => x.key !== d.key && draftBindings[x.key] === col)
    if (dup) {
      return {
        key: d.key, label: d.label, uid: current.uid, name: current.name, col, ok: false,
        hit: 0, total: current.rows.length, errors: [`与「${dup.label}」绑定同一列，不允许重复`], badRows: [] as string[],
      }
    }
    return checkSampleColumn(d, current, col)
  })
  draftDefs.value.forEach((d, i) => {
    draftResults[d.key] = checks[i]
  })
  validating.value = false
  const ok = checks.every((c) => c.ok)
  draftValidation.value = ok ? 'success' : 'error'
  if (ok) {
    Message.success('字段校验通过，可添加该样本')
  } else {
    Message.warning('存在未通过的必填字段，请调整后重新校验')
  }
}

const confirmSampleModal = async () => {
  const current = draft.value
  if (!current) {
    Message.warning('请先选择样本表或上传 CSV 文件')
    return
  }
  if (!draftExternalData.value.length) {
    Message.warning('请先选择该样本对应的外部数据')
    return
  }
  if (draftValidation.value !== 'success') {
    await validateDraft()
    if (draftValidation.value !== 'success') {
      return
    }
  }
  const editing = editingUid.value
  if (!editing && samples.value.some((s) => s.uid === current.uid)) {
    Message.warning(`样本「${current.name}」已在列表中`)
    return
  }
  const entry: SampleEntry = {
    uid: current.uid,
    kind: current.kind,
    name: current.name,
    database: current.database,
    table: current.table,
    columns: current.columns,
    rows: current.rows,
    skipped: current.skipped,
    externalData: [...draftExternalData.value],
    bindings: Object.fromEntries(draftDefs.value.map((d) => [d.key, draftBindings[d.key]])),
    checks: draftDefs.value.map((d) => draftResults[d.key]!).filter((c) => c && c.ok),
    customFields: draftCustomDefs.value.map((d) => ({ ...d })),
  }
  if (editing) {
    const idx = samples.value.findIndex((s) => s.uid === editing)
    if (idx < 0) {
      Message.warning('该样本已不存在，请刷新后重试')
      return
    }
    samples.value.splice(idx, 1, entry)
    Message.success(`已更新样本 ${current.name}，外数 ${draftExternalData.value.length} 个，字段校验通过`)
  } else {
    samples.value.push(entry)
    Message.success(`已添加样本 ${current.name}，外数 ${draftExternalData.value.length} 个，字段校验通过`)
  }
  sampleModalVisible.value = false
  resetSampleModal()
}

const removeSample = (s: SampleEntry) => {
  samples.value = samples.value.filter((x) => x.uid !== s.uid)
}

/* ---------- 提交 ---------- */
const submitting = ref(false)
const successVisible = ref(false)

const submitApplication = async () => {
  if (!form.agencyId) {
    Message.warning('请选择回溯机构')
    return
  }
  if (!samples.value.length) {
    Message.warning('请至少添加一个已完成校验的样本')
    return
  }
  if (!form.description.trim()) {
    Message.warning('请填写申请说明')
    return
  }
  const invalid = samples.value.find((s) => s.checks.length === 0 || s.checks.some((c) => !c.ok))
  if (invalid) {
    Message.warning(`样本「${invalid.name}」的必填字段尚未校验通过，请删除后重新添加`)
    return
  }

  submitting.value = true
  const customDefs = new Map<string, MatchFieldDef>()
  samples.value.forEach((s) => (s.customFields || []).forEach((d) => customDefs.set(d.key, d)))
  const bindings = [...PARAM_DEFS, ...customDefs.values()].map((d) => ({
    key: d.key,
    element: d.label,
    custom: Boolean(d.custom),
    requiredBy: allExternalData.value.filter((n) => {
      const p = externalDataOptions.find((e) => e.name === n)
      return Boolean(p?.requiredParams.includes(d.key as ParamKey))
    }),
    perSample: samples.value.flatMap((s) => s.checks
      .filter((c) => c.key === d.key)
      .map((c) => ({ sample: s.name, sampleField: c.col, hitCount: c.hit, total: c.total }))),
  })).filter((b) => b.perSample.length)
  const payload = {
    name: `${selectedAgency.value?.agencyName ?? '—'}-外数离线回溯`,
    serviceType: '外数离线回溯申请',
    description: form.description,
    relatedProduct: allExternalData.value,
    relatedProductIds: allExternalData.value.map((n) => {
      const p = externalDataOptions.find((e) => e.name === n)
      return p?.interfaceId || n
    }),
    applyData: {
      agency: {
        id: form.agencyId,
        name: selectedAgency.value?.agencyName,
        code: selectedAgency.value?.agencyCode,
        licenseNo: selectedAgency.value?.licenseNo,
      },
      samples: samples.value.map((s) => ({
        kind: s.kind,
        name: s.name,
        database: s.kind === 'library' ? s.database : undefined,
        table: s.kind === 'library' ? s.table : undefined,
        rows: s.rows.length,
        columns: s.columns.length,
        skipped: s.skipped,
        externalData: s.externalData,
        bindings: s.bindings,
        checks: s.checks.map((c) => ({ field: c.label, column: c.col, hitCount: c.hit, total: c.total })),
      })),
      sampleSummary: { count: samples.value.length, rows: totalSampleRows.value },
      externalData: allExternalData.value.map((n) => {
        const p = externalDataOptions.find((e) => e.name === n)
        return { name: n, interfaceId: p?.interfaceId, agency: p?.agency, requiredParams: p?.requiredParams }
      }),
      bindings,
    },
    status: 'approving',
    currentStage: 'approval',
  }
  const ok = await store.createService(payload as any)
  submitting.value = false
  if (ok) {
    successVisible.value = true
  } else {
    Message.error(store.error || '提交失败')
  }
}

const goBack = () => {
  successVisible.value = false
  router.push({ name: 'RiskExternalDataServiceScene' })
}

const goTaskList = () => {
  successVisible.value = false
  router.push({ name: 'RiskExternalDataTaskList' })
}

onMounted(() => {
  loadAgencies()
  loadSampleTables()
})
</script>

<style scoped>
.offline-backtrack {
  padding: 12px 16px 24px;
}

.apply-card {
  min-height: 560px;
}

.page-heading {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 16px;
  font-weight: 600;
  color: var(--color-text-1);
  margin-bottom: 20px;
}

.heading-bar {
  display: inline-block;
  width: 3px;
  height: 16px;
  background: rgb(var(--primary-6));
  border-radius: 2px;
}

.form-row {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  margin-bottom: 18px;
}

.form-label {
  flex: 0 0 84px;
  text-align: right;
  line-height: 32px;
  font-size: 13px;
  color: var(--color-text-2);
}

.form-label.is-required::before,
.modal-label.is-required::before {
  content: '*';
  color: rgb(var(--danger-6));
  margin-right: 4px;
}

.form-control {
  flex: 1;
  min-width: 0;
}

.agency-control {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}

.table-tip {
  font-size: 12px;
  color: var(--color-text-3);
}

.sample-count {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 18px;
  height: 18px;
  margin-left: 6px;
  padding: 0 4px;
  border-radius: 9px;
  background: rgb(var(--primary-1));
  color: rgb(var(--primary-6));
  font-size: 12px;
}

.sample-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}

.description-input {
  max-width: 720px;
}

.sample-add {
  width: 260px;
  height: 148px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  border: 1px dashed var(--color-neutral-4);
  border-radius: 4px;
  background: var(--color-fill-1);
  color: var(--color-text-3);
  font-size: 13px;
  cursor: pointer;
  transition: border-color 0.2s, color 0.2s, background 0.2s;
}

.sample-add:hover {
  border-color: rgb(var(--primary-6));
  color: rgb(var(--primary-6));
  background: rgb(var(--primary-1));
}

.sample-add-icon {
  font-size: 30px;
  line-height: 1;
}

.sample-card {
  width: 260px;
  height: 148px;
  padding: 12px;
  border: 1px solid var(--color-neutral-3);
  border-radius: 4px;
  background: var(--color-fill-1);
  overflow: hidden;
}

.sample-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.sample-card-name {
  margin-top: 6px;
  font-weight: 600;
  font-size: 13px;
  color: var(--color-text-1);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sample-card-meta {
  margin-top: 4px;
  font-size: 12px;
  color: var(--color-text-3);
}

.sample-card-external {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-wrap: wrap;
  margin-top: 6px;
}

.card-sub-label {
  font-size: 12px;
  color: var(--color-text-3);
}

.sample-card-check {
  margin-top: 6px;
}

.sample-tip {
  margin-top: 8px;
}

.step-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-top: 24px;
  padding-top: 16px;
  border-top: 1px solid var(--color-neutral-3);
}

.draft-steps {
  margin-bottom: 20px;
}

.step-fade-enter-active,
.step-fade-leave-active {
  transition: opacity 0.16s ease, transform 0.16s ease;
}

.step-fade-enter-from {
  opacity: 0;
  transform: translateX(8px);
}

.step-fade-leave-to {
  opacity: 0;
  transform: translateX(-8px);
}

.edit-source-note {
  margin-bottom: 10px;
}

.draft-summary {
  margin-top: 10px;
  padding: 6px 8px;
  border-radius: 3px;
  background: rgb(var(--primary-1));
  color: rgb(var(--primary-6));
  font-size: 12px;
}

.wizard-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.draft-section {
  margin-bottom: 18px;
  padding: 12px 14px;
  border: 1px solid var(--color-neutral-3);
  border-radius: 4px;
  background: var(--color-fill-1);
}

.section-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--color-text-1);
  margin-bottom: 12px;
}

.source-switch {
  margin-bottom: 12px;
}

.modal-field {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-bottom: 12px;
}

.modal-label {
  font-size: 13px;
  color: var(--color-text-2);
}

.modal-preview {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.draft-ready {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 6px;
}

.required-list {
  margin-top: 10px;
}

.required-row {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  margin-bottom: 6px;
}

.draft-match-toolbar {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  margin-bottom: 10px;
}

.field-picker {
  margin-bottom: 12px;
  padding: 10px;
  border: 1px solid rgb(var(--primary-6));
  border-radius: 4px;
  background: var(--color-fill-0);
}

.field-picker-head {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  margin-bottom: 8px;
}

.field-picker-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--color-text-1);
}

.field-picker-search {
  margin-bottom: 8px;
}

.field-picker-list {
  max-height: 168px;
  overflow-y: auto;
  padding: 4px 6px;
  border: 1px solid var(--color-neutral-3);
  border-radius: 3px;
  background: var(--color-fill-1);
}

.field-picker-list .arco-checkbox {
  display: block;
  margin: 4px 0;
  font-size: 12px;
}

.field-picker-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 8px;
}

.draft-match-head,
.draft-match-row {
  display: grid;
  grid-template-columns: 118px 150px minmax(130px, 1fr) 60px;
  align-items: center;
  gap: 10px;
}

.draft-match-head {
  padding-bottom: 6px;
  margin-bottom: 6px;
  border-bottom: 1px solid var(--color-neutral-3);
  font-size: 12px;
  color: var(--color-text-3);
}

.draft-match-row {
  margin-bottom: 8px;
}

.draft-param-cell {
  display: flex;
  align-items: center;
  gap: 2px;
  min-width: 0;
}

.draft-param {
  font-size: 13px;
  color: var(--color-text-2);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.draft-custom-input {
  width: 82px;
}

.draft-row-remove {
  flex: 0 0 auto;
  padding: 0 2px;
}

.draft-rule {
  font-size: 12px;
  color: var(--color-text-3);
  line-height: 1.4;
}

.draft-check-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  margin-top: 12px;
}

.draft-error {
  margin-top: 6px;
  font-size: 12px;
  color: rgb(var(--danger-6));
}

.draft-tip {
  margin-top: 8px;
}

.upload-drop {
  padding: 18px 12px;
  text-align: center;
  border: 1px dashed var(--color-neutral-4);
  border-radius: 4px;
  background: var(--color-fill-1);
  transition: border-color 0.2s;
}

.upload-drop:hover {
  border-color: rgb(var(--primary-6));
}

.upload-title {
  margin-top: 8px;
  font-weight: 500;
}

.pending-file {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 8px;
}

@media (max-width: 900px) {
  .form-label {
    flex-basis: 72px;
  }
}
</style>
