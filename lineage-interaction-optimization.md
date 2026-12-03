# 数据血缘交互优化分析报告

> 针对 `/data-community/discovery/data-map/table/dim_user?tab=lineage`
> 场景：上下游有时会有大几十张表，当前方案无法有效承载

---

## 一、现状分析

### 1.1 技术栈与结构

| 组件 | 路径 | 职责 |
|---|---|---|
| `LineageGraph.vue` | `apps/data-community-app/src/pages/lineage/components/LineageGraph.vue` | X6 Graph 实例、dagre 布局、展开逻辑、抽屉详情、工具栏 |
| `LineageNode.vue` | `apps/data-community-app/src/pages/lineage/components/LineageNode.vue` | 自定义节点（Vue Shape），240×120 固定卡片，左右 `+` 展开按钮 |
| `lineage-data.ts` | `apps/data-community-app/src/mock/shared/lineage-data.ts` | 血缘数据源（mock，`dataLineageConfig`） |

布局：dagre `rankdir: 'LR'`，`nodesep: 50, ranksep: 80`；连线 manhattan 路由。

### 1.2 已有能力

- 节点两侧 `+` 按钮逐层展开上游/下游；`layers` prop 可自动展开 N 层
- 独立血缘页支持表名/数据类型/层数/仅异常筛选
- 节点点击 → 抽屉（负责人/加工逻辑）→ 跳转资产详情
- 工具栏：放大/缩小/自适应/刷新/全屏

### 1.3 大数据量下的痛点（按代码定位）

| # | 痛点 | 代码证据 | 影响 |
|---|---|---|---|
| P1 | **只展开、不能收起**。`upstreamExpanded/downstreamExpanded` 置 true 后无法还原 | `LineageGraph.vue:232-233`、`LineageNode.vue:144-154` | 一旦展开几十张表，画布彻底失控，只能刷新重来 |
| P2 | **无聚合分组**。同库/同域几十张表逐个平铺 | `generateNodes` 逐表生成节点 | 节点数 = 表数，无信息聚散手段 |
| P3 | **展开规模不可预知**。`+` 按钮无数量提示 | `LineageNode.vue:29-44` | 用户一键可能炸出 30+ 节点，惊吓式体验 |
| P4 | **全量重建 + 视口丢失**。每次展开/筛选都 `fromJSON` 重画整图并 `centerContent()` | `LineageGraph.vue:413-421`、`watch 424-429` | 正在查看的节点跳走；dagre 全量重排，大图卡顿 |
| P5 | **无搜索/定位/高亮**。几十节点找一张表只能肉眼扫 | 工具栏无此能力 | 检索效率低 |
| P6 | **无迷你地图**。 | — | 大画布方位感全失 |
| P7 | **单层过高**。一层几十节点 × `nodesep 50` + 节点高 120 → 画布高 6000px+，自适应后节点小到不可读 | `layout()` `LineageGraph.vue:327-353` | "自适应"变成"看不清" |
| P8 | **连线无信息、无链路高亮**。`relationFields/transformationLogic` 存在边 data 中从未展示；hover 无任何反馈 | `convertEdges` `LineageGraph.vue:147-155` | 血缘最核心的"沿链路追踪"能力缺失 |
| P9 | **滚轮缩放被禁用** | `mousewheel.enabled: false` `LineageGraph.vue:363-365` | 大图导航全靠拖拽 + 按钮缩放 |
| P10 | **每节点一个 Vue 组件实例**（Vue Shape），且每次 `fromJSON` 全部销毁重建 | `register` + `fromJSON` | 几十~几百节点时渲染压力明显 |

---

## 二、优化方案

### P0 — 信息聚散控制（解决"大几十张表"的核心矛盾）

#### 1. 可折叠节点（优先级最高，改动最小）

- `+` 展开后变为 `−`；收起时移除该方向分支子树，节点保留标记（如角标「上游已折叠」）。
- 实现要点：`expandNode` 增加反向逻辑；递归收集 `nodeId` 上游/下游子树节点 id，从 `graphData` 中移除并重置父节点的 `upstreamExpanded=false`；重置为 false 后节点回到"可再展开"状态。
- 收益：用户可以把注意力收回到单条链路，是大数据量血缘的"刚需"。

#### 2. 按库/业务域聚合节点（Cluster）

- 同库且同方向的多张上游表聚合为一个聚合节点：`ods 库 · 23 张表`，点击展开为明细卡片（或二级抽屉列表）。
- 实现要点：`generateNodes` 生成前按 `getDbName(tbl)` 分组；组节点注册新 shape（如 `lineage-cluster`），尺寸可按数量缩放。
- 提供全局开关「聚合模式 / 明细模式」，明细分界线大约在 15~20 张表。
- 收益：节点数从 O(表数) 降为 O(库数)，几十张表场景下图高度骤降。
- 参考：DataWorks、Apache Atlas、阿里 DataHub 的血缘图均采用同库聚合 + 逐层下钻。

#### 3. 展开数量预告

- `+` 按钮显示 badge「×23」；`dataLineageConfig` 中可预先 count 该方向关联数，无需拉取数据。
- 超过阈值（如 10）时可二次确认或默认聚合展开。
- 收益：消除"惊吓式展开"，用户可预期。

#### 4. 右侧表列表面板（图 + 列表双视图）

- 画布右侧增加可搜索列表面板（上游 / 下游两组 a-collapse），支持按表名/库/负责人筛选。
- 点击列表项 → 图中高亮该节点 + `graph.centerCell()` 定位 + 邻居高亮。
- 面板可折叠，不挤占画布。
- 收益：大图场景下"找表"从肉眼扫变成搜索；列表天然承载几十条数据无压力，与图互补。

### P1 — 大图导航与性能

#### 5. 图内搜索与定位

- 工具栏加搜索框，输入即过滤高亮匹配节点（其余降透明度），回车/选中即居中定位。

#### 6. 迷你地图

- 使用 X6 内置 `Minimap`（或 `graph.use(new Minimap({...}))`），挂左下角，80~120px 见方。

#### 7. 链路聚焦模式（hover / click 高亮）

- hover 连线或节点：高亮其直接上下游 + 全链路祖先/后代路径，其余边与节点降透明度（如 0.15）；Esc 或点击空白恢复。
- 配合"影响分析"语义：主节点到叶子节点的路径加粗着色。
- 收益：这是血缘图相对"表清单"的核心价值，几十条边交叉时没有此能力基本不可读。

#### 8. 增量渲染，保留视口

- 现状每次 `render()` 全量 `fromJSON(layoutData)` + `centerContent()`，视口跳变 + 性能差。
- 改法：
  - 展开节点时仅对新增子图做局部布局（新增节点相对锚点节点摆放，或 dagre 仅参与新节点），用 `graph.addNode / addEdge` 增量加入；
  - 布局后对**锚点节点**做 `translate` 校正（保持锚点屏幕位置不变），而不是 `centerContent()`；
  - 筛选变化才全量重排。
- 收益：展开大分支时不闪、不跳、不卡。

#### 9. 开启滚轮缩放

- `mousewheel: { enabled: true, modifiers: ['ctrl'] }` 或直接滚轮缩放 + 空格/右键拖拽平移（业界习惯：滚轮=缩放）。

### P2 — 信息密度与细节

#### 10. 紧凑节点模式

- 节点数 > 阈值时自动（或手动切换）使用 200×48 紧凑卡片：仅图标 + 表名 + 状态点；库名/负责人等进 hover tooltip 或抽屉。
- 实现：注册第二个 shape `lineage-node-compact`，或给 LineageNode 加 `compact` prop 切换样式。

#### 11. 边信息展示

- `relationFields`（关系字段）以边标签形式展示（或 hover tooltip）；`transformationLogic` hover 展示摘要。
- 收益：目前这些数据已采集但完全未利用，补上后血缘才有"字段级"价值。

#### 12. 层数指示与"到底"提示

- 展开按钮处显示"已到源头/已到末端"，避免用户反复点击无响应的 `+`。
- 顶栏显示当前全图统计：上游 N 层 M 张 / 下游 X 层 Y 张。

---

## 三、建议落地顺序

| 阶段 | 内容 | 改动量 | 预期效果 |
|---|---|---|---|
| 第一批 | ①可折叠 ③展开数量预告 ⑨滚轮缩放 | 小（LineageNode + expandNode） | 立刻可控、可预期 |
| 第二批 | ④右侧列表面板 ⑤搜索定位 ⑦链路聚焦 | 中 | 大图可检索、可追踪 |
| 第三批 | ②库级聚合 ⑧增量渲染 ⑥迷你地图 | 中大 | 几十~几百张表也能流畅承载 |
| 第四批 | ⑩紧凑节点 ⑪边信息 ⑫统计提示 | 小 | 信息密度与专业度 |

## 四、一句话总结

当前方案是"无聚散控制的全量平铺图"，表少时清晰，表多时失控。优化主线是给血缘图加上**收放能力**（折叠 + 聚合 + 数量预告）、**检索能力**（列表 + 搜索 + 定位）和**追踪能力**（链路高亮 + 边信息），并把全量重排改为增量渲染以保住视口与性能。
