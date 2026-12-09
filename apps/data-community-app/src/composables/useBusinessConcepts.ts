import { computed, type ComputedRef } from 'vue'
import { BusinessConceptStore, type BusinessDomain, type DataElement } from '@/mock-shared/business-concept-store'
import {
  deriveEntities, relationState, type DemoEntity, type DemoRelation
} from '@/mock-shared/entity-relation-store'

export interface ConceptEntity extends DemoEntity {
  code: string
  domainCode: string
  domainName: string
  coreRelations: string[]
  attributes: Array<{ code: string, name: string, type: string, dataType: string, description: string }>
}

export interface BusinessConceptModel {
  domains: ComputedRef<BusinessDomain[]>
  entities: ComputedRef<ConceptEntity[]>
  relations: ComputedRef<DemoRelation[]>
  elements: ComputedRef<DataElement[]>
  resolveEntity: (code: string) => ConceptEntity | undefined
  getDomainName: (code: string) => string
  getEntityRelatedElements: (code: string) => DataElement[]
  getEntityRelatedTables: (code: string) => ReturnType<typeof BusinessConceptStore.getEntityRelatedTables>
}

const baseEntities = BusinessConceptStore.getEntities()

/**
 * 业务概念统一视图：业务域/要素取权威静态字典，实体与关系取管理与发现域共用的运行时仓库。
 * 这样总览、域管理、实体管理、图谱四个入口看到的是同一份实体事实源。
 */
export function useBusinessConcepts (): BusinessConceptModel {
  const domains = computed(() => BusinessConceptStore.getDomains())
  const elements = computed(() => BusinessConceptStore.getElements())
  const relations = computed(() => relationState.value)

  const entities = computed<ConceptEntity[]>(() => deriveEntities().map(e => {
    const base = baseEntities.find(item => item.code === e.id)
    const domain = domains.value.find(d => d.code === e.stageId)
    return {
      ...e,
      code: e.id,
      domainCode: e.stageId,
      domainName: domain?.name || e.stageId,
      coreRelations: relations.value
        .filter(r => r.src === e.id || r.dst === e.id)
        .map(r => r.label),
      attributes: base?.attributes ?? []
    }
  }))

  const resolveEntity = (code: string) => {
    if (!code) {return undefined}
    return entities.value.find(e =>
      e.id === code || e.entityCode === code || e.code === code || e.name === code
    )
  }

  const getDomainName = (code: string) =>
    domains.value.find(d => d.code === code)?.name || code

  /** 兼容 ENT001（稳定 id）、CUSTOMER（entityCode）、中文名三种引用方式 */
  const canonicalEntityCode = (code: string) => {
    const direct = baseEntities.find(e => e.code === code || e.name === code)
    if (direct) {return direct.code}
    const fromRuntime = entities.value.find(e => e.id === code || e.entityCode === code || e.name === code)
    return fromRuntime?.id ?? code
  }

  const getEntityRelatedElements = (code: string) => {
    const entityCode = canonicalEntityCode(code)
    return elements.value.filter(e => e.relatedEntityCode === entityCode)
  }

  const getEntityRelatedTables = (code: string) =>
    BusinessConceptStore.getEntityRelatedTables(canonicalEntityCode(code))

  return {
    domains,
    entities,
    relations,
    elements,
    resolveEntity,
    getDomainName,
    getEntityRelatedElements,
    getEntityRelatedTables
  }
}
