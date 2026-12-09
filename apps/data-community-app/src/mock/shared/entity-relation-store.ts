/**
 * 实体与关系的统一仓库（阶段二过渡层）
 *
 * 事实源仍由 datamap-demo 的派生层持有（含 localStorage 持久化），
 * 这里提供管理域与发现域共用的稳定入口，避免三方图谱各自维护副本。
 * 后续接真实 API 时只需替换本文件的转出目标。
 */
export {
  entities as entityState,
  deriveEntities,
  addEntity,
  updateEntity,
  removeEntity,
  resetEntities,
  isEntityDirty,
  entityExists,
  exportedEntitiesJson,
  type DemoEntity,
  type EntityInput,
  type DemoRelation,
  type DemoRelationType
} from '../../pages/datamap-demo/data/derive'

export {
  relations as relationState,
  addRelation,
  updateRelation,
  removeRelation,
  removeRelationsOfEntity,
  resetRelations,
  isDirty as isRelationDirty,
  exportedJson as exportedRelationsJson,
  relationCandidates,
  pairExists,
  type RelationCandidate
} from '../../pages/datamap-demo/data/relation-store'
