export const TOOLS = [
  { name: "acknowledge_alert", title: "确认告警", layer: "L4" },
  { name: "apply_data_permission", title: "申请数据权限", layer: "L4" },
  { name: "approve_asset_online", title: "审核资产上线", layer: "L4" },
  { name: "check_asset_readiness", title: "上线前预检资产", layer: "L3" },
  { name: "get_lineage", title: "查询数据血缘", layer: "L1" },
  { name: "get_metric_definition", title: "查询指标口径", layer: "L1" },
  { name: "get_table_metadata", title: "查询表元数据", layer: "L1" },
  { name: "offline_asset", title: "下线资产", layer: "L4" },
  { name: "query_metrics", title: "指标查询", layer: "L3" },
  { name: "request_asset_online", title: "提交资产上线申请", layer: "L4" },
  { name: "search_assets", title: "检索数据资产", layer: "L2" },
] as const
