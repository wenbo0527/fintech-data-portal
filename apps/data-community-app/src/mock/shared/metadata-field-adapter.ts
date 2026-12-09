/**
 * 字段元数据适配层
 *
 * 统一 MetadataStore（confidential）与 TableCatalogStore（sensitive）的字段口径，
 * 并提供字段级写回：同时更新建模用 store 与权威表目录，避免两处视图不一致。
 */
import { MetadataStore } from './metadata-store'
import { TableCatalogStore, type Sensitivity } from './table-catalog-store'
import { submitChangeRequest, type MetadataChangeRequest } from './metadata-change-request-store'

export type ModelingSensitivity = Sensitivity

export interface ModelingField {
  fullPath: string
  tableName: string
  fieldName: string
  tableId?: string
  dataType: string
  chineseName: string
  businessMeaning: string
  owner: string
  sensitivity: ModelingSensitivity
  modeledLevel: number
  status: 'modeled' | 'partial' | 'unmodeled'
  tags: string[]
  conceptCode?: string
  standardCode?: string
  source: 'catalog' | 'metadata'
}

export interface ModelingFieldPatch {
  chineseName?: string
  businessMeaning?: string
  conceptCode?: string | null
  standardCode?: string | null
  sensitivity?: ModelingSensitivity
  owner?: string
  tags?: string[]
}

export const SENSITIVITY_OPTIONS: Array<{ value: ModelingSensitivity, label: string }> = [
  { value: 'public', label: '公开' },
  { value: 'internal', label: '内部' },
  { value: 'sensitive', label: '敏感' },
  { value: 'restricted', label: '高敏' }
]

export function normalizeSensitivity (value: unknown): ModelingSensitivity {
  if (value === 'confidential') {return 'sensitive'}
  if (value === 'public' || value === 'internal' || value === 'sensitive' || value === 'restricted') {return value}
  return 'internal'
}

function statusOf (level: number): ModelingField['status'] {
  return level >= 80 ? 'modeled' : level >= 40 ? 'partial' : 'unmodeled'
}

function firstDefined<T> (...values: Array<T | undefined | null | ''>): T | undefined {
  return values.find(v => v !== undefined && v !== null && v !== '') as T | undefined
}

function buildPatches (patch: ModelingFieldPatch) {
  const metaPatch: Record<string, unknown> = {}
  const catalogPatch: Record<string, unknown> = {}
  const copy = (metaKey: string, catalogKey: string, value: unknown) => {
    if (value === undefined) {return}
    metaPatch[metaKey] = value
    catalogPatch[catalogKey] = value
  }
  copy('chineseName', 'cnName', patch.chineseName)
  copy('description', 'description', patch.businessMeaning)
  copy('conceptCode', 'conceptCode', patch.conceptCode)
  copy('standardCode', 'standardCode', patch.standardCode)
  copy('owner', 'owner', patch.owner)
  copy('tags', 'tags', patch.tags)
  if (patch.sensitivity !== undefined) {
    // MetadataStore 使用 confidential，目录侧使用 sensitive，按各自枚举写回
    metaPatch.sensitivity = patch.sensitivity === 'sensitive' ? 'confidential' : patch.sensitivity
    catalogPatch.sensitivity = patch.sensitivity
  }
  return { metaPatch, catalogPatch }
}

export function listModelingFields (): ModelingField[] {
  const out: ModelingField[] = []
  for (const table of MetadataStore.getTables()) {
    const catalog = TableCatalogStore.byName(table.name)
    for (const field of (table.fields || []) as any[]) {
      const catalogField = catalog?.fields.find(f => f.name === field.name)
      const description = firstDefined<string>(field.description, catalogField?.description) ?? ''
      const level = field.modeledLevel ?? (description ? 80 : 30)
      out.push({
        fullPath: `${table.name}.${field.name}`,
        tableName: table.name,
        fieldName: field.name,
        tableId: catalog?.tableId,
        dataType: firstDefined<string>(field.type, field.dataType, catalogField?.type) ?? '',
        chineseName: firstDefined<string>(catalogField?.cnName, field.chineseName) ?? field.name,
        businessMeaning: description,
        owner: firstDefined<string>(field.owner, table.owner) ?? '',
        sensitivity: normalizeSensitivity(catalogField?.sensitivity ?? field.sensitivity),
        modeledLevel: level,
        status: statusOf(level),
        tags: field.tags || [],
        conceptCode: field.conceptCode,
        standardCode: field.standardCode,
        source: catalog ? 'catalog' : 'metadata'
      })
    }
  }
  return out
}

const PATCH_LABELS: Record<string, string> = {
  chineseName: '中文名', businessMeaning: '业务含义', conceptCode: '业务概念',
  standardCode: '数据标准', sensitivity: '敏感级别', owner: 'Owner', tags: '标签'
}

function describePatch (patch: ModelingFieldPatch): string {
  return Object.entries(patch)
    .filter(([key, value]) => value !== undefined && PATCH_LABELS[key])
    .map(([key, value]) => `${PATCH_LABELS[key]}=${Array.isArray(value) ? value.join('/') : value || '清空'}`)
    .join('；') || '字段元数据变更'
}

function writeField (field: ModelingField, patch: ModelingFieldPatch): { ok: boolean, message: string } {
  const { metaPatch, catalogPatch } = buildPatches(patch)
  const updatedInMeta = Boolean(MetadataStore.updateField(field.tableName, field.fieldName, metaPatch))
  let catalogResult = { ok: true, message: '' }
  if (field.tableId) {
    catalogResult = TableCatalogStore.updateFieldMeta(field.tableId, field.fieldName, catalogPatch)
  }
  if (!updatedInMeta && !catalogResult.ok) {
    return { ok: false, message: '字段不存在或所属表已删除' }
  }
  return { ok: true, message: catalogResult.ok ? '字段元数据已保存' : `已保存建模元数据（目录同步提示：${catalogResult.message}）` }
}

export function updateModelingField (field: ModelingField, patch: ModelingFieldPatch): { ok: boolean, approval?: boolean, message: string } {
  const catalog = field.tableId ? TableCatalogStore.byId(field.tableId) : undefined
  if (catalog?.status === 'online') {
    submitChangeRequest({
      tableName: field.tableName,
      fieldName: field.fieldName,
      patch: patch as Record<string, unknown>,
      patchLabel: describePatch(patch)
    })
    return { ok: true, approval: true, message: '在线表字段变更已提交审批，待治理责任人确认' }
  }
  return writeField(field, patch)
}

export function applyApprovedChange (request: MetadataChangeRequest): { ok: boolean, message: string } {
  const field = listModelingFields().find(f => f.tableName === request.tableName && f.fieldName === request.fieldName)
  if (!field) {return { ok: false, message: '字段已不存在，无法应用变更' }}
  return writeField(field, request.patch as ModelingFieldPatch)
}
