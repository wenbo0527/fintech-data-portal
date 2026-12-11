import { reactive } from 'vue'

export type ConceptTab = 'overview' | 'domain' | 'entity' | 'graph'

export const TAB_ROUTE_NAMES: Record<ConceptTab, string> = {
  overview: 'business-concept',
  domain: 'business-domain',
  entity: 'business-entity',
  graph: 'business-graph'
}

export const ROUTE_TABS: Record<string, ConceptTab> = {
  'business-concept': 'overview',
  'business-domain': 'domain',
  'business-entity': 'entity',
  'business-graph': 'graph'
}

/** 四个业务概念入口共享的选中态，保证切换 Tab / 路由时上下文不丢 */
export const conceptState = reactive({
  domainCode: '',
  entityId: '',
  graphEntityId: ''
})

export function focusDomain (code: string) {
  conceptState.domainCode = code
  conceptState.entityId = ''
}

export function focusEntity (domainCode: string, entityId: string) {
  if (domainCode) {conceptState.domainCode = domainCode}
  conceptState.entityId = entityId
}

export function focusGraphEntity (entityId: string) {
  conceptState.graphEntityId = entityId
  if (entityId) {conceptState.entityId = entityId}
}
