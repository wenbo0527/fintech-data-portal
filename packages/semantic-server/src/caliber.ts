import type { CaliberRepository, CaliberSnapshot, ImpactItem, ImpactReport } from './types.js'

/**
 * 口径版本仓库：从 semantic-contract 的 Metric.definitions 构建快照。
 * 指标定义（口径）与物理实现（表/字段）解耦：变更只影响引用该口径的能力。
 */
export class InMemoryCaliberRepository implements CaliberRepository {
  private readonly snapshots = new Map<string, CaliberSnapshot[]>()

  constructor(seed: readonly CaliberSnapshot[] = []) {
    for (const item of seed) this.add(item)
  }

  add(item: CaliberSnapshot): void {
    const list = this.snapshots.get(item.metricCode) ?? []
    if (list.some(s => s.version === item.version)) {
      throw new Error(`口径版本重复: ${item.metricCode}@${item.version}`)
    }
    list.push(item)
    this.snapshots.set(item.metricCode, list)
  }

  snapshot(metricCode: string, version: string): CaliberSnapshot | undefined {
    return this.snapshots.get(metricCode)?.find(s => s.version === version)
  }

  history(metricCode: string): readonly CaliberSnapshot[] {
    return this.snapshots.get(metricCode) ?? []
  }

  latest(metricCode: string): CaliberSnapshot | undefined {
    const list = this.snapshots.get(metricCode) ?? []
    return list[list.length - 1]
  }
}

/**
 * 变更影响分析：口径变更时找出所有引用该指标的能力。
 * 引用关系来自能力定义 knowledgeRefs，不复制指标内容。
 */
export function analyzeImpact(options: {
  metricCode: string
  fromVersion: string
  toVersion: string
  references: ReadonlyArray<{
    id: string
    kind: ImpactItem['kind']
    knowledgeRefs: readonly string[]
  }>
}): ImpactReport {
  const uri = `metric://${options.metricCode}`
  const impacted: ImpactItem[] = options.references
    .filter(ref => ref.knowledgeRefs.some(r => r === uri || r.startsWith(`${uri}@`) || r.startsWith(uri + '/')))
    .map(ref => ({
      kind: ref.kind,
      id: ref.id,
      reason: `引用了指标口径 ${uri}`
    }))

  return {
    metricCode: options.metricCode,
    fromVersion: options.fromVersion,
    toVersion: options.toVersion,
    impacted,
    requiresReplay: impacted.some(i => i.kind === 'tool')
  }
}
