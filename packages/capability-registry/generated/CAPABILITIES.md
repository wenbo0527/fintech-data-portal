# MCP 能力清单（自动生成）

> 本文件由 generate 脚本生成，请勿手动修改。事实源为 `capabilities/*.yaml`。

| 工具名 | 标题 | 层级 | 所需 scope | Owner | 状态 |
|---|---|---|---|---|---|
| acknowledge_alert | 确认告警 | L4 | alert:ack | report-monitor | 生效 |
| apply_data_permission | 申请数据权限 | L4 | permission:write | data-governance | 生效 |
| approve_asset_online | 审核资产上线 | L4 | permission:write | data-governance | 生效 |
| check_asset_readiness | 上线前预检资产 | L3 | asset:read, lineage:read | data-platform | 生效 |
| get_lineage | 查询数据血缘 | L1 | lineage:read | data-governance | 生效 |
| get_metric_definition | 查询指标口径 | L1 | metric:read | data-governance | 生效 |
| get_table_metadata | 查询表元数据 | L1 | asset:read | data-platform | 生效 |
| offline_asset | 下线资产 | L4 | quality:write | data-platform | 生效 |
| query_metrics | 指标查询 | L3 | query:execute, metric:read | data-platform | 生效 |
| request_asset_online | 提交资产上线申请 | L4 | quality:write | data-platform | 生效 |
| search_assets | 检索数据资产 | L2 | search:read | data-platform | 生效 |
