# 数据导入与数据导出功能冲突分析

| 项目 | 内容 |
|---|---|
| 分析对象 | 数据导入任务（`management/service/import-tasks/create`）与统一查询数据导出（`exploration/unified-query/exports` + SQL 结果页导出弹窗） |
| 日期 | 2026-12-01 |
| 结论 | 无代码级硬冲突；C1（分隔符闭环）与 C7（BOM）已按“导出为正确口径”解决；C2~C6 为产品定位 / 体验差异，按优先级处理 |

## 1. 结论摘要

1. **没有硬冲突**：导入与导出使用不同的 store、路由、页面、编号前缀、类型定义和任务中心归属，当前不会互相覆盖数据或抢占路由。
2. **高优先级冲突已解决（C1）**：导出支持 1~3 字符的多字符分隔串；导入解析器已升级为支持多字符，输入长度与校验均复用导出侧口径，“导出 → 再导入”闭环打通。
3. **中优先级不一致仍待处理**：两者产品定位不同（导入是“数据任务服务”的任务类型，导出是独立的“导出任务”菜单 + SQL 结果弹窗），入口、状态模型、重试语义都不统一。
4. **BOM 差异已解决（C7）**：导入解码后主动去除 UTF-8 BOM，并通过回归测试验证导出文件回环导入时首列表头不被污染；编号前缀、UI 文案、数据快照等低优先级差异仍可区分。

## 2. 功能对照

| 维度 | 数据导入任务 | 数据导出 | 判定 |
|---|---|---|---|
| 路由 | `management/service/import-tasks/create`，name=`service-import-create` | `exploration/unified-query/exports`，name=`unified-query-exports` | 不冲突 |
| 页面 | 独立配置页 `create.vue`，标题“新建数据导入任务” | 配置在 `ResultTable.vue` 弹窗；列表页 `export-tasks.vue`，标题“我的导出 / 导出任务” | 不冲突，但形态不同 |
| 入口 | 数据任务服务 → 新建任务 → “数据导入任务”卡片 | 统一查询菜单“导出任务”；SQL 结果页“导出”按钮 | 入口分散 |
| Store | `importTask`（`stores-dca/management/import-task.ts`） | `uqExport`（`stores-dca/unified-query/export.ts`） | 不共享 |
| 任务编号 | `IMPOT{yyyyMMdd}-{NNN}` | `EXP{yyyyMMdd}-{NNN}` | 不冲突 |
| 运行编号 | `{taskId}-R{NNNN}`，每次重跑新增 run | 无 run 编号，重试复用原任务 id | 语义不一致 |
| 任务中心归属 | 属于“数据任务服务”，`taskType: 'import'`，进入统一任务实例聚合 | 不在任务类型弹窗中，不进入 `task-instance` 聚合 | 定位不一致 |
| 状态模型 | 任务态 `enabled/disabled/running/success/failed`；运行态 `pending/running/success/failed`；另有草稿 `draft` | `queued/exporting/success/failed/expired`；有 `progress` 百分比 | 枚举不兼容 |
| 失败 / 重试 | Hive 约 25% 随机失败，Doris 末批约 20% 失败；“重跑”生成新 run，StreamLoad label 追加 `-r{n}` | 无随机失败；“取消”把任务置 failed，“重试”沿用原 id 并把进度重置为 5 | 语义不一致 |
| 分隔符 | CSV / TSV / 自定义；自定义 1~3 字符分隔串 | CSV / TSV / 自定义；自定义 1~3 字符分隔串 | 已对齐 |
| 编码 | UTF-8 / GBK / GB2312 / Latin-1，解码后去 BOM | 固定 UTF-8 BOM 输出（Excel 友好） | 已解决 |
| 数据源范围 | 仅 Hive / Doris | 展示名可为 Doris / Hive / Spark（种子数据含 Spark） | 范围不对等 |
| 数据内容 | 只保存文件元数据、列结构与请求快照；mock 执行不消费文件原始行 | 保存结果集 `columns/rows` 快照，下载时重建文件 | 闭环能力不对等 |

## 3. 冲突与风险清单

### C1【高｜已解决】自定义分隔符无法形成“导出 → 导入”闭环

- 导出侧：`mock/unified-query/delimiter.ts:25-43` 定义 CSV / TSV / 自定义，自定义允许 1~3 字符；`buildDelimitedText()` 在 `delimiter.ts:87-101` 使用 `join(delim)` 生成文本，注释明确“分隔串长度可为 1-3”。`ResultTable.vue:362-368` 用 `validateCustomDelimiter()` 校验，只限制非空、长度 ≤3、不含换行，因此 `||`、`::` 这类多字符分隔串是合法导出配置。
- 导入侧（修复前）：`mock/service/import-tasks.ts` 的 `splitLine()` 逐字符遍历并判断 `ch === delimiter`，多字符分隔串永不命中；且预设含分号 / 竖线、`maxlength=4`，与导出不一致。
- 影响（修复前）：用户用 `||` 导出文件，再在导入页选择自定义 `||`，解析结果只有 1 列，字段映射和建表全部错误。
- **解决结果（以导出为正确口径）**：
  1. `mock/service/import-tasks.ts` 的 `splitLine()` 已升级为按 `line.startsWith(delim, i)` 匹配，支持 1-3 字符分隔串，同时保留引号包裹与 `""` 转义处理；
  2. `create.vue` 的自定义输入 `maxlength` 改为复用导出侧 `MAX_CUSTOM_DELIMITER_LEN`（3），占位文案同步为“1-3 字符”；
  3. `create.vue` 的校验直接复用导出侧 `validateCustomDelimiter()`，空值 / 超长 / 换行均被拦截；
  4. 导入分隔符预设精简为 CSV / TSV / 自定义三项，展示名与导出口径一致；
  5. 回归测试 `apps/data-community-app/src/mock/service/__tests__/import-delimiter.test.ts` 覆盖三项预设、多字符切分、引号转义与导出文件回环导入。

### C2【中】产品定位、入口与数据源范围不一致

- 导入是“数据任务服务”的一种任务类型：`task-scheduler.vue:255-265` 有“数据导入任务”卡片，`pickImport()` 跳转创建页；`task-instance.ts:37-38` 的 `taskType` 联合类型含 `import`。
- 导出是独立菜单与弹窗能力：`router/index.ts:789-794` 注册 `unified-query-exports`；`export-tasks.vue` 标题为“我的导出”；`task-scheduler.vue:236-267` 的新建任务弹窗只有同步 / 调度 / 导入三类，没有导出。
- 导出数据源是宽松字符串，`mock/unified-query/types.ts:259` 允许 Spark（种子数据已出现），导入仅支持 Hive / Doris（`create.vue:53-56`）。
- 影响：统一查询的业务用户容易把“导出任务”和“数据任务服务”当成同一个任务中心；从 Spark 查询结果导出的文件也无法直接作为导入源。
- 建议：保持分离时，在两侧增加互相引导与明确的类型徽标；若要把导出纳入数据任务服务，需显式定义导出任务与查询结果导出的边界，并统一数据源枚举。

### C3【中】状态模型与“重试 / 重跑”语义不一致

- 导出：`export.ts:86-100` 用定时器推进 `progress`，`queued/exporting → success`；`cancel()` 把任务置 `failed`（`export.ts:137-144`）；`retry()` 沿用原任务 id，`progress=5` 重新推进，不生成运行记录（`export.ts:146-155`）。
- 导入：`import-task.ts:237-402` 中 `submit()` = `createTask()` + `submitRun()`；每次执行生成独立 run id；失败重跑生成新 run，StreamLoad label 追加 `-r{n}` 保证幂等；另有草稿态 `draft: true` 不执行。
- 影响：若统一 UI 用同一个“重试”按钮，用户无法预期是“原任务重跑进度”还是“生成一次新执行记录”；`expired`（导出）与 `draft`（导入）在对方模型中无对应状态。
- 建议：为两边使用不同动作文案（如“重试导出”与“重跑导入”），并维护状态映射表；不要直接合并 `retry()` 实现。

### C4【中】若纳入统一任务中心，现有结构无法直接承载导出

- `task-instance.ts:37-38`、`:105-110` 的 `taskType` 仅 `sync | schedule | import`；`task-scheduler.vue:33-117` 的类型筛选、详情抽屉和重跑分支按现有三类写死。
- 路由名 `unified-query-exports` 与 `service-import-create` 已存在且语义不同；状态枚举、编号前缀、详情数据结构也不同。
- 影响：新增“导出任务”类型不是改一个卡片即可，必须同步扩展类型联合、筛选、详情映射、状态映射和编号策略。
- 建议：若决定合并，按“新增 taskType=export”逐一改造，并保留 `EXP` 前缀或定义更明确的导出任务前缀，避免与 `IMPOT` 混淆。

### C5【低】编号与文案相近，但可区分

- 编号前缀分别为 `EXP` 与 `IMPOT`（`export.ts:19-23`、`import-task.ts:41-50`），不会碰撞。
- 两边都出现“任务编号 / 文件名 / 分隔符 / 数据源 / 成功 / 失败 / 取消 / 重试（重跑）”等文案，同屏展示时可能造成认知重叠。
- 建议：在统一列表或导航中通过 taskType 图标、颜色和“导入 / 导出”后缀明确区分。

### C6【低】数据闭环能力不对等

- 导出把查询结果快照存入 `ExportTask.data`（`types.ts:270-271`），下载时由 `export-tasks.vue:199-219` 重建文件；是真实内容。
- 导入只保存文件名、大小、列定义和 StreamLoad 请求快照（`import-tasks-types.ts:218-266`），mock 执行使用定时器与随机行数，不消费用户上传文件的原始行。
- 影响：当前 mock 下“导出文件 → 导入文件”只能验证配置解析，不能验证数据真正写入。
- 建议：若产品口径强调闭环，应在 mock 中让导入执行使用已解析的行数 / 样例数据；否则在文档中明确这是演示边界。

### C7【低｜已解决】编码与 BOM 需回归验证

- 导出文本在 `delimiter.ts:101` 前置 `\uFEFF`（UTF-8 BOM）。
- 导入按所选编码用 `TextDecoder` 解码（`create.vue:511-531`），UTF-8 默认行为通常会去除 BOM，但 GBK / Latin-1 等组合下未做专门处理。
- **解决结果**：`create.vue` 的 `decodeFile()` 增加 `stripBom()`，解码后主动去除开头的 UTF-8 BOM；回归测试已验证导出文件回环导入时首列列名正确。

## 4. 建议优先级

| 优先级 | 动作 |
|---|---|
| P0（已完成） | 统一分隔符能力：导入解析器升级为多字符，maxlength 与校验复用导出侧常量 / 函数 |
| P1 | 明确产品定位：保持“数据任务服务”和“导出任务”分离时，增加互相引导与类型徽标；统一“重试 / 重跑”文案与语义 |
| P1（部分完成） | 已覆盖逗号、Tab、自定义多字符与 BOM 回环；中文列名回环仍建议补充人工验收 |
| P2 | 若要把导出纳入统一任务中心，按 C4 清单扩展 taskType、状态映射、详情与编号策略 |
| P2 | 统一数据源枚举，避免导出出现 Spark 而导入无法承接 |

### 4.1 已落地变更

| 文件 | 变更 |
|---|---|
| `apps/data-community-app/src/mock/service/import-tasks.ts` | `splitLine()` 支持 1-3 字符分隔串，保留引号与 `""` 转义；更新注释 |
| `apps/data-community-app/src/pages/management/service/import-tasks/create.vue` | 复用导出侧 `MAX_CUSTOM_DELIMITER_LEN` / `validateCustomDelimiter()`；`decodeFile()` 去除 UTF-8 BOM |
| `apps/data-community-app/src/mock/service/__tests__/import-delimiter.test.ts` | 新增多字符切分、引号转义、BOM 回环回归测试 |
| `docs/prd/data-import-task-create.md` | 同步更新字段口径、校验规则与验收标准 |

## 5. 建议回归用例

1. 用逗号分隔导出 CSV，再在导入页以逗号 + UTF-8 上传：识别列数、行数、首列列名与导出一致。
2. 用自定义 `||` 导出文件，再在导入页输入 `||`：应正确解析为两列，行数与首列表头与导出一致（已由自动化回归覆盖）。
3. 导入页自定义分隔符留空或超过 3 个字符：保存应被拦截并提示，不再静默按逗号解析。
4. 从统一查询菜单进入“导出任务”，确认不会误认为“数据任务服务”的任务类型；从数据任务服务新建任务弹窗中不应出现导出卡片（除非产品决定合并）。
5. 导出任务失败后点“重试”、导入任务失败后点“重跑”：分别确认是否生成新运行编号与 StreamLoad label。
6. 导出带 UTF-8 BOM 与中文列名的文件后导入为新表：确认首列名无 BOM、中文列名按预期写入建表语句。

## 6. 关键代码索引

| 文件 | 作用 |
|---|---|
| `apps/data-community-app/src/pages/management/service/import-tasks/create.vue` | 导入配置页、分隔符输入、校验与提交 |
| `apps/data-community-app/src/mock/service/import-tasks.ts` | 导入分隔符预设与 `splitLine` 解析器 |
| `apps/data-community-app/src/stores-dca/management/import-task.ts` | 导入任务状态、执行模拟与重跑语义 |
| `apps/data-community-app/src/components-dca/unified-query/ResultTable.vue` | 导出弹窗、快速 / 常规导出提交 |
| `apps/data-community-app/src/mock/unified-query/delimiter.ts` | 导出分隔符枚举、多字符校验与文件文本生成 |
| `apps/data-community-app/src/stores-dca/unified-query/export.ts` | 导出任务 store、编号、进度与重试 |
| `apps/data-community-app/src/mock/unified-query/types.ts` | `ExportTask` / `ExportStatus` / `ExportMode` 定义 |
| `apps/data-community-app/src/stores-dca/unified-query/task-instance.ts` | 统一任务实例 `taskType` 联合类型 |
| `apps/data-community-app/src/pages/unified-query/task-scheduler.vue` | 数据任务服务新建任务弹窗与类型分支 |
