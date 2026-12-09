/**
 * 真实能力 handler 注册表：YAML 事实源的 handler 字段指向这里的实现。
 * 所有 handler 只接收 args（拿不到原始 token），授权与审计由 McpServer 统一处理。
 */
import type { CapabilityRegistry } from '@app/capability-registry'
import type { KnowledgeRepository } from '@app/knowledge-server'
import { retrieve } from '@app/knowledge-server'
import type { LineageRepository } from '@app/lineage-server'
import type { TableMetadata } from '@app/lineage-server'
import type { AssetLifecycleRepository } from '@app/asset-lifecycle-server'

export interface HandlerDeps {
  registry: CapabilityRegistry
  knowledge: KnowledgeRepository
  lineage: LineageRepository
  lifecycle: AssetLifecycleRepository
}

type Handler = (args: Record<string, unknown>) => Promise<unknown> | unknown

/**
 * 建立 handler 映射：已实现的能力用真实逻辑，未实现的保留 demo 标记（不伪装已实现）。
 */
export function createHandlers(deps: HandlerDeps): Record<string, Handler> {
  const { registry, knowledge, lineage, lifecycle } = deps

  const handlers: Record<string, Handler> = {
    get_metric_definition: args => {
      const code = String(args.code ?? '')
      const hits = retrieve(`指标 ${code} 口径 定义`, knowledge.list(), { topK: 3 })
      return {
        code,
        definition: hits.length > 0 ? hits[0]!.entry.content : `指标 ${code} 未在知识库登记口径解读`,
        knowledgeRefs: hits.map(h => h.entry.id),
        source: 'semantic-contract + knowledge-server'
      }
    },

    search_assets: args => {
      const query = String(args.query ?? '')
      const tables = lineage.listTables().filter(t =>
        t.name.includes(query) || (t.chineseName ?? '').includes(query)
      )
      return {
        query,
        assets: tables.map(t => ({ name: t.name, chineseName: t.chineseName, owner: t.owner, layer: t.layer, status: t.status })),
        count: tables.length,
        source: 'lineage-server table catalog'
      }
    },

    query_metrics: args => ({
      note: 'demo handler — 指标数值查询需接入 unified-query 真实数据源',
      args
    }),

    apply_data_permission: args => ({
      note: 'demo handler — 权限申请需接入 permission API 与审批流',
      args
    }),

    acknowledge_alert: args => ({
      note: 'demo handler — 告警确认需接入 report-monitor-backend',
      args
    }),

    get_lineage: args => {
      const asset = String(args.asset ?? '')
      const direction = (args.direction ?? 'downstream') as 'upstream' | 'downstream' | 'impact'
      const depth = Number(args.depth ?? 2)
      return {
        ...lineage.query({ asset, direction, depth }),
        source: 'lineage-server（表级 + 字段级血缘）'
      }
    },

    get_table_metadata: args => {
      const table = String(args.table ?? '')
      const meta: TableMetadata | undefined = lineage.getTable(table)
      const upstream = lineage.tableUpstream(table, 1)
      const downstream = lineage.tableDownstream(table, 1)
      return {
        found: Boolean(meta),
        metadata: meta ?? null,
        upstream: upstream.map(n => n.table),
        downstream: downstream.map(n => n.table),
        source: 'lineage-server table catalog'
      }
    },

    check_asset_readiness: args => ({
      ...lifecycle.checkReadiness(String(args.assetId ?? '')),
      source: 'asset-lifecycle-server'
    }),

    request_asset_online: args => ({
      ...lifecycle.submitForReview(String(args.assetId ?? ''), String(args.actor ?? 'mcp-agent')),
      source: 'asset-lifecycle-server（归一状态机 offline → reviewing）'
    }),

    approve_asset_online: args => ({
      asset: lifecycle.review(
        String(args.assetId ?? ''),
        args.decision === 'reject' ? 'reject' : 'approve',
        String(args.actor ?? 'mcp-agent'),
        args.reason ? String(args.reason) : undefined
      ),
      source: 'asset-lifecycle-server（human-in-the-loop）'
    }),

    offline_asset: args => ({
      ...lifecycle.checkOfflineImpact(String(args.assetId ?? '')),
      asset: lifecycle.offline(
        String(args.assetId ?? ''),
        String(args.actor ?? 'mcp-agent'),
        args.force === true,
        args.reason ? String(args.reason) : undefined
      ),
      source: 'asset-lifecycle-server（下线影响面已检查）'
    })
  }

  // 注册中心中尚无实现的能力显式标注，避免"看起来能用实则 demo"
  for (const cap of registry.listActive()) {
    if (!handlers[cap.id]) {
      handlers[cap.id] = args => ({ note: `未实现的能力: ${cap.id}`, args })
    }
  }

  return handlers
}
