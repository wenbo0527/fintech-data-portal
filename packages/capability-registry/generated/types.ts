/** 自动生成：请勿手动修改 */
export const CAPABILITIES = [
  {
    "id": "acknowledge_alert",
    "version": "1.1.0",
    "title": "确认告警",
    "description": "确认监控告警，需二次确认并写入操作审计。",
    "layer": "L4",
    "primitive": "tool",
    "requiredScopes": [
      "alert:ack"
    ],
    "owner": "report-monitor",
    "dryRun": false,
    "audit": "write",
    "handler": "report-monitor-backend/alerts.acknowledge",
    "knowledgeRefs": [],
    "whenToUse": "值班人员明确要求确认某条告警时使用，需 confirmed=true。",
    "whenNotToUse": [
      "查看告警列表",
      "关闭告警规则"
    ],
    "examples": [
      {
        "utterance": "确认告警 A100",
        "args": {
          "id": "A100"
        }
      }
    ],
    "idempotencyKey": "id",
    "deprecated": false
  },
  {
    "id": "apply_data_permission",
    "version": "1.0.0",
    "title": "申请数据权限",
    "description": "发起表级数据权限申请，默认 dry_run，需审批后生效。",
    "layer": "L4",
    "primitive": "tool",
    "requiredScopes": [
      "permission:write"
    ],
    "owner": "data-governance",
    "dryRun": true,
    "audit": "write",
    "handler": "data-community-app/api/permission.apply",
    "knowledgeRefs": [
      "asset://{assetId}"
    ],
    "whenToUse": "员工明确要求申请某张表或字段的访问权限时使用；只生成申请单，不直接授权。",
    "whenNotToUse": [
      "查询自己已有的权限",
      "查询表结构"
    ],
    "examples": [
      {
        "utterance": "帮我申请 user_profile 表的权限",
        "args": {
          "assetId": "T1001",
          "reason": "分析需要"
        }
      }
    ],
    "idempotencyKey": "assetId",
    "deprecated": false
  },
  {
    "id": "approve_asset_online",
    "version": "1.0.0",
    "title": "审核资产上线",
    "description": "数据管理员审核「审核中」的资产：通过则上线，驳回需填写至少 5 字原因。默认 dryRun 仅预览，关闭 dryRun 必须 confirmed=true。",
    "layer": "L4",
    "primitive": "tool",
    "requiredScopes": [
      "permission:write"
    ],
    "owner": "data-governance",
    "dryRun": true,
    "audit": "write",
    "handler": "asset-lifecycle-server/AssetLifecycleRepository.review",
    "knowledgeRefs": [
      "asset://{assetId}"
    ],
    "whenToUse": "数据管理员明确要求通过或驳回某上线申请时使用；AI 不得自行决定审核结果，必须 human-in-the-loop。",
    "whenNotToUse": [
      "提交上线申请（用 request_asset_online）",
      "下线已上线资产（用 offline_asset）",
      "普通员工查询审核进度（用 get_table_metadata）"
    ],
    "examples": [
      {
        "utterance": "审核通过 dws_user_value 的上线申请",
        "args": {
          "assetId": "dws_user_value",
          "decision": "approve"
        }
      },
      {
        "utterance": "驳回上线申请 原因是血缘缺失需补齐",
        "args": {
          "assetId": "dws_user_value",
          "decision": "reject",
          "reason": "血缘缺失需补齐"
        }
      }
    ],
    "deprecated": false
  },
  {
    "id": "check_asset_readiness",
    "version": "1.0.0",
    "title": "上线前预检资产",
    "description": "按资产 ID 执行上线前五项检查（元数据完整性/血缘可追溯/质量基线≥60/权限策略/字段分级），返回硬性与软性结果。只检查不变更状态。",
    "layer": "L3",
    "primitive": "tool",
    "requiredScopes": [
      "asset:read",
      "lineage:read"
    ],
    "owner": "data-platform",
    "dryRun": true,
    "audit": "read",
    "handler": "asset-lifecycle-server/AssetLifecycleRepository.checkReadiness",
    "knowledgeRefs": [
      "asset://{assetId}",
      "faq://kb-permission-apply"
    ],
    "whenToUse": "员工问某资产是否可上线、上线前要补什么、质量是否达标时使用；不会改变资产状态。",
    "whenNotToUse": [
      "真正提交上线申请（用 request_asset_online）",
      "查询资产字段与口径（用 get_table_metadata）"
    ],
    "examples": [
      {
        "utterance": "dws_loan_overdue 能上线吗 还缺什么",
        "args": {
          "assetId": "dws_loan_overdue"
        }
      }
    ],
    "deprecated": false
  },
  {
    "id": "get_lineage",
    "version": "1.0.0",
    "title": "查询数据血缘",
    "description": "按表或字段查询上下游血缘链路，支持多度展开与递归影响分析；数据来自 lineage-server 的表级/字段级血缘仓库。",
    "layer": "L1",
    "primitive": "tool",
    "requiredScopes": [
      "lineage:read"
    ],
    "owner": "data-governance",
    "dryRun": false,
    "audit": "read",
    "handler": "lineage-server/LineageRepository.query",
    "knowledgeRefs": [
      "lineage://{asset}",
      "knowledge://kb-metric-vs-query"
    ],
    "whenToUse": "员工询问某张表/某个字段的上游来源、下游去向、影响范围、加工逻辑时使用；需要看表结构/口径时用 get_table_metadata。",
    "whenNotToUse": [
      "查询指标数值或趋势",
      "查询表的字段清单与业务口径",
      "修改血缘关系"
    ],
    "examples": [
      {
        "utterance": "dim_user 这张表的数据从哪来",
        "args": {
          "asset": "dim_user",
          "direction": "upstream",
          "depth": 2
        }
      },
      {
        "utterance": "改 dim_user.user_id 会影响哪些下游",
        "args": {
          "asset": "dim_user.user_id",
          "direction": "impact",
          "depth": 3
        }
      }
    ],
    "deprecated": false
  },
  {
    "id": "get_metric_definition",
    "version": "1.0.0",
    "title": "查询指标口径",
    "description": "按指标 code 返回指标定义、口径与别名，数据来自 semantic-contract。",
    "layer": "L1",
    "primitive": "tool",
    "requiredScopes": [
      "metric:read"
    ],
    "owner": "data-governance",
    "dryRun": false,
    "audit": "read",
    "handler": "semantic-contract/metrics.getByCode",
    "knowledgeRefs": [
      "metric://{code}",
      "faq://kb-metric-vs-query",
      "knowledge://kb-caliber-difference"
    ],
    "whenToUse": "员工询问指标口径、定义、别名或计算规则时使用；需要指标数值时改用 query_metrics。",
    "whenNotToUse": [
      "查询指标数值趋势",
      "查询物理表字段信息"
    ],
    "examples": [
      {
        "utterance": "活跃用户的口径是什么",
        "args": {
          "code": "active_user"
        }
      }
    ],
    "deprecated": false
  },
  {
    "id": "get_table_metadata",
    "version": "1.0.0",
    "title": "查询表元数据",
    "description": "按表名返回字段清单、业务/开发口径、负责人、分级、质量分、上下架状态与血缘上下游摘要，数据来自 table-catalog-store。",
    "layer": "L1",
    "primitive": "tool",
    "requiredScopes": [
      "asset:read"
    ],
    "owner": "data-platform",
    "dryRun": false,
    "audit": "read",
    "handler": "lineage-server/LineageRepository.getTable",
    "knowledgeRefs": [
      "asset://{table}",
      "faq://kb-metric-vs-query"
    ],
    "whenToUse": "员工询问某张表的字段、口径、负责人、敏感级别、质量分、是否上线时使用；需要字段级血缘时用 get_lineage。",
    "whenNotToUse": [
      "查询指标定义或公式",
      "查询字段的上游来源或下游影响",
      "执行 SQL 查询数据"
    ],
    "examples": [
      {
        "utterance": "dim_user 表有哪些字段 谁负责",
        "args": {
          "table": "dim_user"
        }
      }
    ],
    "deprecated": false
  },
  {
    "id": "offline_asset",
    "version": "1.0.0",
    "title": "下线资产",
    "description": "将已上线资产下线到「已下线」状态。自动检查下游在线资产与在线服务，有引用必须 force=true 二次确认。默认 dryRun 仅预览，关闭 dryRun 必须 confirmed=true。",
    "layer": "L4",
    "primitive": "tool",
    "requiredScopes": [
      "quality:write"
    ],
    "owner": "data-platform",
    "dryRun": true,
    "audit": "write",
    "handler": "asset-lifecycle-server/AssetLifecycleRepository.offline",
    "knowledgeRefs": [
      "asset://{assetId}",
      "lineage://{assetId}"
    ],
    "whenToUse": "员工明确要求下架/停用某资产时使用；下线前应先看影响面，确认无下游引用或已获授权。",
    "whenNotToUse": [
      "归档/逻辑删除资产",
      "查询资产下游影响（用 get_lineage）",
      "只检查是否可上线（用 check_asset_readiness）"
    ],
    "examples": [
      {
        "utterance": "下线 dim_user 这张表",
        "args": {
          "assetId": "dim_user",
          "force": false
        }
      }
    ],
    "deprecated": false
  },
  {
    "id": "query_metrics",
    "version": "1.0.0",
    "title": "指标查询",
    "description": "按维度与时间范围查询指标值，执行前需确认查询范围。",
    "layer": "L3",
    "primitive": "tool",
    "requiredScopes": [
      "query:execute",
      "metric:read"
    ],
    "owner": "data-platform",
    "dryRun": true,
    "audit": "write",
    "handler": "data-community-app/api/unified-query.execute",
    "knowledgeRefs": [
      "metric://{code}"
    ],
    "whenToUse": "员工要查看指标数值、趋势、按维度拆解时使用；默认 dry_run 仅预览查询范围。",
    "whenNotToUse": [
      "只问指标定义",
      "查询明细客户数据"
    ],
    "examples": [
      {
        "utterance": "查最近 7 天活跃用户数",
        "args": {
          "codes": [
            "active_user"
          ],
          "timeRange": "7d"
        }
      }
    ],
    "deprecated": false
  },
  {
    "id": "request_asset_online",
    "version": "1.0.0",
    "title": "提交资产上线申请",
    "description": "在上线预检通过后把资产从「未上线」提交到「审核中」，生成预检快照。默认 dryRun 仅预览，关闭 dryRun 必须 confirmed=true。",
    "layer": "L4",
    "primitive": "tool",
    "requiredScopes": [
      "quality:write"
    ],
    "owner": "data-platform",
    "dryRun": true,
    "audit": "write",
    "handler": "asset-lifecycle-server/AssetLifecycleRepository.submitForReview",
    "knowledgeRefs": [
      "asset://{assetId}",
      "faq://kb-permission-apply"
    ],
    "whenToUse": "员工明确要求提交某资产上线审核时使用；提交前应先调用 check_asset_readiness 确认可上线。",
    "whenNotToUse": [
      "只检查是否可上线（用 check_asset_readiness）",
      "审核通过（用 approve_asset_online）",
      "下架资产（用 offline_asset）"
    ],
    "examples": [
      {
        "utterance": "帮我把 dws_user_value 提交上线审核",
        "args": {
          "assetId": "dws_user_value"
        }
      }
    ],
    "deprecated": false
  },
  {
    "id": "search_assets",
    "version": "1.2.0",
    "title": "检索数据资产",
    "description": "按关键词与类型检索资产目录中的表、指标、外数与 API。",
    "layer": "L2",
    "primitive": "tool",
    "requiredScopes": [
      "search:read"
    ],
    "owner": "data-platform",
    "dryRun": false,
    "audit": "read",
    "handler": "data-community-app/api/community.search",
    "knowledgeRefs": [
      "asset://{assetId}"
    ],
    "whenToUse": "员工想找某类数据资产、只记得关键词、需要定位表或指标时使用。",
    "whenNotToUse": [
      "已知资产 ID 要看详情",
      "要查资产的具体数值"
    ],
    "examples": [
      {
        "utterance": "帮我找客户相关的表",
        "args": {
          "query": "客户",
          "type": "table"
        }
      }
    ],
    "deprecated": false
  }
] as const
export type CapabilityId = typeof CAPABILITIES[number]['id']
