import type { Capability, Scope } from '@app/capability-registry'

/**
 * Consumer-driven contract testing
 *
 * 消费者（业务方 Agent）声明它依赖的工具契约，发布前校验服务端能力定义是否仍满足。
 * 破坏性变更（删除工具、移除必填参数语义、收紧 scope、废弃）会被拦截。
 */
export interface ConsumerContract {
  consumer: string
  /** 依赖的能力：id → 期望的最小版本与必需 scope */
  dependencies: ReadonlyArray<{
    toolId: string
    minVersion: string
    requiredScopes: readonly string[]
  }>
}

export interface ContractViolation {
  consumer: string
  toolId: string
  reason: string
}

function compareVersions(a: string, b: string): number {
  const parse = (v: string) => v.split('.').map(n => Number.parseInt(n, 10) || 0)
  const [a1, a2, a3] = parse(a)
  const [b1, b2, b3] = parse(b)
  if (a1 !== b1) return a1 - b1
  if (a2 !== b2) return a2 - b2
  return a3 - b3
}

/** 校验能力定义是否满足所有消费者契约 */
export function verifyContracts(
  contracts: readonly ConsumerContract[],
  capabilities: readonly Capability[]
): ContractViolation[] {
  const violations: ContractViolation[] = []
  const capMap = new Map(capabilities.map(c => [c.id, c]))

  for (const contract of contracts) {
    for (const dep of contract.dependencies) {
      const cap = capMap.get(dep.toolId)
      if (!cap) {
        violations.push({ consumer: contract.consumer, toolId: dep.toolId, reason: '工具已被删除或未注册' })
        continue
      }
      if (compareVersions(cap.version, dep.minVersion) < 0) {
        violations.push({
          consumer: contract.consumer,
          toolId: dep.toolId,
          reason: `版本回退: 期望 >= ${dep.minVersion}, 实际 ${cap.version}`
        })
      }
      const missingScopes = dep.requiredScopes.filter(s => !cap.requiredScopes.includes(s as Scope))
      if (missingScopes.length > 0) {
        violations.push({
          consumer: contract.consumer,
          toolId: dep.toolId,
          reason: `scope 被移除: ${missingScopes.join(', ')}`
        })
      }
      if (cap.deprecated) {
        violations.push({
          consumer: contract.consumer,
          toolId: dep.toolId,
          reason: `工具已废弃，替代方案: ${cap.replacement ?? '未指定'}`
        })
      }
    }
  }

  return violations
}

/** 示例消费者契约：数据治理 Agent 与分析 Agent */
export const defaultConsumerContracts: readonly ConsumerContract[] = [
  {
    consumer: 'data-governance-agent',
    dependencies: [
      { toolId: 'get_metric_definition', minVersion: '1.0.0', requiredScopes: ['metric:read'] },
      { toolId: 'apply_data_permission', minVersion: '1.0.0', requiredScopes: ['permission:write'] }
    ]
  },
  {
    consumer: 'analytics-agent',
    dependencies: [
      { toolId: 'search_assets', minVersion: '1.0.0', requiredScopes: ['search:read'] },
      { toolId: 'query_metrics', minVersion: '1.0.0', requiredScopes: ['query:execute'] }
    ]
  }
]
