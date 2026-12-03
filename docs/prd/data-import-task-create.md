# 新建数据导入任务 - 产品需求文档

| 项目 | 内容 |
|---|---|
| 文档状态 | 依据现有页面功能反向梳理（as-built） |
| 页面路径 | `/data-community/management/service/import-tasks/create` |
| 路由名称 | `service-import-create` |
| 页面标题 | 新建数据导入任务 |
| 所属模块 | 统一查询 / 数据任务服务 |
| 更新日期 | 2026-12-01 |

## 1. 背景

数据任务服务此前已支持同步任务的创建与执行，但缺少“把本地分隔符文本文件上传后直接导入 Hive / Doris 表”的能力。**统一查询的业务用户**需要一种一次性、可配置、可追溯的导入方式：在本地选择 CSV / TSV / TXT 文件，指定解析规则与目标表，保存后立即执行一次，并能在任务列表查看执行结果、失败原因与重跑记录，无需依赖数据工程师或 DBA 代操作。

2026-11 起，目标为 Doris 的导入链路改为 **StreamLoad（HTTP PUT）** 协议语义；目标为 Hive 时保持原有直写链路。该差异需要在配置页中被清晰地表达、预览和校验。

## 2. 目标与范围

### 2.1 核心目标

1. 支持 CSV / TSV / 自定义（1-3 字符分隔串）文本文件在浏览器本地解析并预览。
2. 支持写入 Hive 或 Doris 的目标库表，可新建表或写入已有表。
3. 通过字段映射明确“文件列 → 表列”的对应关系，未启用的列不参与导入。
4. 保存即执行一次（单次任务），失败可重跑；也可先存为草稿。
5. Doris 场景提供 StreamLoad 请求预览、写权限门禁、分批计划与协议参数配置。
6. 所有配置错误在页面顶部集中提示，阻止无效任务被创建。
7. 与统一查询导出功能对齐：自定义分隔符 1-3 字符、校验规则与 UTF-8 BOM 兼容，保证“导出文件 → 再导入”可闭环。

### 2.2 范围边界

- **在范围内**：配置页的表单、解析、校验、预览、提交、跳转与创建后的任务状态联动；以及与统一查询导出对齐的分隔符 / BOM 兼容口径。
- **不在范围内**：真实后端接口、真实文件上传、真实 StreamLoad 请求发送、权限服务端校验、调度系统对接。当前实现为纯前端 mock，数据保存在 Pinia store 内存中，刷新页面会丢失（详见第 9 节）。

## 3. 用户与入口

### 3.1 目标用户

本功能的**目标用户是统一查询的业务用户**，即从「统一查询 → 数据任务服务」入口自助发起数据导入的日常业务人员，而非数据工程师或平台运维 / DBA。

- 典型诉求：把本地 CSV / TSV / TXT 等分隔符文本文件一次性导入 Hive 或 Doris 目标表，并立即看到执行结果；失败时能看懂原因并发起重跑。
- 使用前提：业务用户只需理解文件解析规则、目标库表与字段映射；Doris 写入账号等权限由平台 ETL 服务账号或 DBA 保障，用户遇到门禁时按页面引导「去申请账号」或联系 DBA 即可。
- StreamLoad 请求预览、协议参数等内容面向业务用户做可理解性展示，帮助其确认“这条导入会以什么请求发出去”，但不要求用户具备协议运维能力。

### 3.2 入口路径

1. 进入「统一查询 → 数据任务服务」页面。
2. 点击「新建任务」，在弹窗中选择「数据导入任务」卡片。
3. 路由跳转到本配置页（`router.push({ name: 'service-import-create' })`）。

顶部操作按钮：

| 按钮 | 行为 |
|---|---|
| 取消 | 不做保存，跳转到「统一查询 → 数据任务服务」任务列表 |
| 存草稿 | 按同一套校验规则校验，通过后创建 `draft: true` 的任务，不触发执行 |
| 保存并导入（primary） | 校验通过后创建任务并立即触发一次执行；Doris 门禁未通过时该按钮禁用 |

## 4. 功能需求

### 4.1 页面结构

页面按「五步配置 + 一个预览」组织，使用卡片分区：

1. ① 目标数据源
2. ② 源文件（任意分隔符）
3. ③ 写入目标表
4. ④ 字段映射 / 新表列结构
5. ⑤ 导入策略与任务信息
6. ⑥ StreamLoad 请求预览（仅 Doris 显示）

页面顶部有错误汇总区：当存在校验错误时显示红色 alert，标题为 `保存校验未通过(共 N 项)`，逐条以「字段标签 + 错误信息」列出。

### 4.2 ① 目标数据源

| 字段 | 类型 | 必填 | 默认值 | 规则 |
|---|---|---|---|---|
| 导入到 | 单选按钮组 | 是 | `hive` | 可选 `Hive` / `Doris`，不支持其他数据源 |
| 目标集群 / 库 | 级联选择 | 是 | 空 | 选项按当前数据源过滤，值为 `cluster/database`；数据源来自同步任务元数据白名单 |

数据源对应的写入方式提示：

- Hive：展示灰色「直写」标签，提示“Hive 直写（现有链路，不经过 StreamLoad）”。
- Doris：展示蓝色「StreamLoad」标签，提示“Doris StreamLoad（HTTP PUT · 单次同步提交 · 超限自动分批）”。

联动：切换数据源会清空已选的集群 / 库和已有表，避免跨数据源残留。

### 4.3 ② 源文件与解析

| 字段 | 类型 | 必填 | 默认值 | 规则 |
|---|---|---|---|---|
| 分隔符 | 下拉 + 条件输入框 | 是 | CSV（逗号 `,`） | 仅三项预设：CSV（逗号 `,`）、TSV（制表符 `\t`）、自定义；自定义为 1-3 字符分隔串，长度上限与导出共用同一常量 |
| 文件编码 | 下拉 | 是 | `UTF-8` | 可选 UTF-8 / GBK / GB2312 / Latin-1 |
| 首行为表头 | 开关 | 是 | 开 | 开：首行作为列名；关：列名自动编号 `col_1`、`col_2`… |
| 源文件 | 拖拽 / 点击上传 | 是 | 无 | 单文件；接受 `.csv`、`.tsv`、`.txt`、`.tab`、`text/plain` |

解析规则：

- 文件在浏览器本地解码，**不上传服务器**；界面明确提示“解析在浏览器本地完成，不上传服务器”。
- 编码映射：`gb2312 → gbk`、`latin1 → windows-1252`，其他使用对应 TextDecoder label；解码失败时回退 UTF-8。
- BOM 兼容：解码后去除文件开头的 UTF-8 BOM，避免导出文件回环导入时首列表头带 BOM 字符。
- 行分隔：统一处理 `\r\n`、`\r` 为 `\n`，过滤空白行。
- 列切分：按所选分隔符切分，支持 1-3 字符分隔串；支持双引号包裹字段，引号内的分隔符不切分，`""` 表示转义引号。
- 口径对齐：自定义分隔符的长度上限与校验复用导出侧常量 / 函数，导出生成的多字符分隔串文件可直接作为导入源。
- 类型推断：取前 50 行非空样例推断 `int` / `bigint` / `double` / `date` / `boolean` / `string`；推断结果可手动修改。
- 样例值：取该列首个非空值。

解析成功后展示：

- 文件名、文件大小、识别列数、数据行数（不含表头）。
- 数据预览表格：最多前 20 行样例中再截取前 8 行、最多 12 列展示，超长省略并支持 tooltip。
- 成功提示：`解析完成:X 列 · Y 行`；未解析出有效数据时提示检查分隔符 / 编码。

联动：修改分隔符或表头开关会按已读文本重新解析；修改编码会重新读取并解析文件。

### 4.4 ③ 写入目标表

| 字段 | 类型 | 必填 | 默认值 | 规则 |
|---|---|---|---|---|
| 目标表操作 | 单选按钮组 | 是 | 新建表 | `新建表` / `写入已有表` |
| 新表名 | 文本框 | 新建表时必填 | 由文件名推导 | 正则 `^[a-zA-Z_][a-zA-Z0-9_]*$`；最多由文件名生成 48 字符的 `imp_xxx` |
| 选择已有表 | 可搜索下拉 | 已有表时必填 | 空 | 仅列出当前目标集群 / 库下的表；未选库时禁用；展示表名、列数、表注释 |

说明文案：

- 新建表：目标库下没有该表，首次执行时按解析出的列结构自动建表，列名 / 类型可在第 ④ 步调整。
- 写入已有表：需要把文件列映射到表列。

联动：切换模式时清空另一模式的字段并重新执行字段映射；切换目标库时清空已选已有表。

### 4.5 ④ 字段映射 / 新表列结构

表格每行对应一个解析出的文件列：

| 列 | 说明 |
|---|---|
| 导入 | 开关，控制该列是否参与导入；默认全部启用 |
| 文件列 | 解析得到的文件列名（只读） |
| 样例值 | 该列首个非空样例（只读） |
| 列名（新建表） | 可编辑，作为建表列名 |
| 类型（新建表） | 可编辑下拉：`string` / `int` / `bigint` / `double` / `decimal(18,2)` / `date` / `datetime` / `boolean` |
| 文件类型（已有表） | 解析推断类型（只读展示） |
| 目标表列（已有表） | 可搜索、可清空的下拉，选项来自所选表的列（含列类型） |

规则：

- 新建表：`targetColumn` 默认等于文件列名；只保留启用列生成建表语句，例如 `CREATE TABLE IF NOT EXISTS \`db\`.\`table\` (...) STORED AS ORC;`（Hive）或带 `ENGINE=OLAP DUPLICATE KEY(1)` 的 Doris 建表语句。
- 已有表：按列名大小写不敏感自动匹配目标表列；未匹配到的列 `targetColumn` 为空，需用户手动选择；清空表示不导入该列。
- Doris 场景提示：启用列按列序写入 StreamLoad `columns` 请求头；关闭的列不出现在 header 中，即不参与导入。

### 4.6 ⑤ 导入策略与任务信息

| 字段 | 适用条件 | 类型 | 默认值 | 规则 |
|---|---|---|---|---|
| 写入方式 | 仅已有表 | 单选 | 追加 `append` | 可选追加 / 覆盖 `overwrite`；新建表固定为“首次全量写入”，不可选 |
| 错误行处理 | 仅 Hive | 开关 | 开（跳过错误行） | 开：跳过错误行继续；关：遇错误行即失败 |
| max_filter_ratio | 仅 Doris | 数字输入 | `0.01` | 范围 0~1，精度 3；超过该比例整批 Quality Failed |
| strict_mode | 仅 Doris | 开关 | 关 | 开：不合规值置默认值后写入；关：整行过滤并计入 NumberFilteredRows |
| timeout(秒) | 仅 Doris | 数字输入 | `600` | 不得小于 60 秒 |
| label 前缀 | 仅 Doris | 文本 | `imp` | 最长 16 位，正则 `^[a-z][a-z0-9_]{0,15}$` |
| 精确一次 | 仅 Doris | 开关 | 开 | 开：命中 `Label Already Exists` 视为已成功（幂等不重写）；关：视为失败，重跑换新 label |
| 目标分区 partitions | 仅 Doris 且目标为分区表 | 文本 | 空 | 如 `dt=2026-11-27`，留空表示自动路由 |
| 任务名称 | 通用 | 文本 | 空 | 最多 60 字符；留空自动生成 `导入·<文件名>` |
| 备注 | 通用 | 文本 | 空 | 最多 80 字符，选填 |

Doris 执行步骤提示：

- 新建表：`CREATE TABLE` 建表 → `PUT _stream_load` 写入（StreamLoad 要求目标表已存在）。
- 已有表 + 覆盖：`TRUNCATE <db.table>` 清空 → `PUT _stream_load` 写入（StreamLoad 本身无覆盖语义）。
- 已有表 + 追加：单步 `PUT _stream_load` 追加写入；任一批失败整体回滚，不会出现半批可见。

保存摘要（只读 descriptions）需展示：目标数据源、目标库表、目标表操作、分隔符、源文件信息、启用列数、写入方式、执行方式（保存后立即执行一次）；Doris 额外展示写入链路账号、StreamLoad 参数、分批 / label 预览。

### 4.7 ⑥ StreamLoad 请求预览（仅 Doris）

当已选择目标库与目标表时，展示 `StreamLoadPanel`，内容包括：

- 请求方法与 URL：`PUT http://{feHost}:8030/api/{database}/{table}/_stream_load`。
- 请求头表格：`Expect: 100-continue`、`format: csv`、`column_separator`、`row_delimiter: \n`、`columns`、`label`、`strict_mode`、`max_filter_ratio`、`timeout`；分区表追加 `partitions`；`Authorization: Basic base64(account:${DORIS_PASSWORD})` 做脱敏展示。
- 可复制的 curl 命令（不含明文密码）。
- 分批计划：按文件大小 64 MB 与行数 20 万取较大值估算批次数，至少 1 批。
- label 规则：`{prefix}_{taskId}_R{runSeq}[-r{retrySeq}]-{batchIndex}`；预览中 taskId 使用 `{taskId}` 占位，保存时替换为真实任务编号。

预览随参数变化实时重算；该面板**只做展示与复制，不发送任何 HTTP 请求**。

### 4.8 StreamLoad 写权限门禁（仅 Doris）

在页面顶部展示门禁 alert：

- 已就绪（info）：`StreamLoad 执行账号已就绪`，展示实际执行账号。
- 未就绪（warning）：`StreamLoad 暂不可提交`，展示原因，并提供「去申请账号」按钮，跳转「数据库账号管理」页。

账号选择顺序：

1. 个人 Doris 账号 `active` 且权限为 `write` / `admin` 且覆盖目标库 → 使用个人账号。
2. 否则回落平台 ETL 服务账号 `doris_etl_load`（覆盖 `ADM` / `RISK` / `TEMP` 库，`internal` 集群）→ 允许导入，并提示个人只读账号不参与写入。
3. 两者都不覆盖 → 阻断提交，提示联系 DBA 开通。

门禁未通过时，`保存并导入` 按钮禁用，且 `存草稿`也会因同一套校验被拦截。密码以 `${DORIS_PASSWORD}` 占位，不出现在页面与任务快照中。

### 4.9 校验规则汇总

保存（`存草稿` 与 `保存并导入` 共用）前逐条校验，错误汇总到页面顶部：

| 字段 | 条件 | 错误信息 |
|---|---|---|
| 目标库 | 未选择集群 / 库 | 请选择目标集群 / 库 |
| 自定义分隔符 | 为空、超过 3 字符或包含换行 | 复用导出侧校验：请填写自定义分隔符 / 最长 3 个字符 / 不能包含换行 |
| 源文件 | 未解析出至少 1 列 | 请上传并成功解析至少 1 列的文件 |
| 新表名 | 新建表模式且表名不匹配正则 | 表名仅允许字母 / 数字 / 下划线，且以字母或下划线开头 |
| 目标表 | 已有表模式未选表 | 请选择要写入的已有表 |
| 字段 | 启用列数为 0 | 至少启用 1 列 |
| 字段映射 | 已有表模式下存在启用但未映射的列 | `N` 个启用列尚未映射目标表列 |
| StreamLoad 账号 | Doris 且门禁未通过 | 展示门禁 note |
| max_filter_ratio | 不在 0~1 | 错误行容忍率需在 0 ~ 1 之间 |
| timeout | 小于 60 | timeout 不得小于 60 秒 |
| label 前缀 | 不符合正则 | 小写字母开头，仅含小写字母 / 数字 / 下划线，最长 16 位 |
| columns | 解析成功但无启用列 | 至少启用 1 列才能生成 StreamLoad columns 头 |

校验不通过时弹出 `保存校验未通过,请先处理红色提示`，不创建任务。

### 4.10 提交与创建后联动

- 提交入参由表单组装：任务名（空则自动生成）、数据源、集群 / 库、表模式与目标表、文件元数据、分隔符与标签、编码、表头、启用列、写入方式、错误行处理、StreamLoad 配置（Doris）、备注、草稿标记、创建人（当前 mock 固定 `王运营`）。
- 任务编号：`IMPOT{YYYYMMDD}-{NNN}`；运行编号：`{taskId}-R{NNNN}`。
- 提交成功后给出提示：草稿为 `任务「X」已存为草稿`；非草稿为 `任务「X」已创建,首次导入执行已触发`，随后跳转到任务列表。
- 任务列表 / 详情抽屉可查看任务状态、最近一次运行状态、写入链路、StreamLoad 请求快照与分批结果；失败任务可重跑。

## 5. 数据模型

### 5.1 创建入参（核心字段）

```ts
interface CreateImportTaskInput {
  name: string
  targetDatasource: 'hive' | 'doris'
  targetCluster: string
  targetDatabase: string
  tableMode: 'new' | 'existing'
  targetTable: string
  fileName: string
  fileSize: number
  delimiter: string
  delimiterLabel: string
  encoding: 'utf-8' | 'gbk' | 'gb2312' | 'latin1'
  hasHeader: boolean
  columns: ImportColumn[]          // 仅保留启用列
  writeMode: 'append' | 'overwrite'
  skipErrorRows: boolean           // Hive 链路语义
  streamLoad?: StreamLoadConfig    // 仅 Doris
  note?: string
  draft: boolean
  creator: string
}
```

### 5.2 关键实体

- `ImportTask`：任务配置实体，含状态（`enabled` / `disabled` / `running` / `success` / `failed`）、`draft` 标记、创建时间、最近运行时间。
- `ImportRun`：单次执行记录，含 `pending → running → success / failed` 状态、读取 / 写入 / 拒绝行数、耗时、错误信息、`loadMode`（`stream_load` / `direct`）、请求快照与分批结果。
- `ImportColumn`：`index`、`name`、`type`、`targetColumn`、`enabled`、`sample`。
- `StreamLoadConfig`：`feHost`、`feHttpPort=8030`、`account`、`format='csv'`、`columnSeparator`、`columnsHeader`、`labelPrefix`、`label`、`rowsTotal`、`batches`、`labelExactlyOnce`、`strictMode`、`maxFilterRatio`、`timeoutSec`、`partitions?`。
- `StreamLoadResponse`：`Status` / `TxnId` / `Label` / `NumberTotalRows` / `NumberLoadedRows` / `NumberFilteredRows` / `NumberUnqualifiedRows` / `LoadBytes` / `LoadTimeMs` / `Message` / `ErrorURL`，字段名保持 Doris 原生大小写。

完整类型定义见 `apps/data-community-app/src/mock/service/import-tasks-types.ts`。

## 6. 状态与执行语义（当前 mock 实现）

| 链路 | 触发 | 执行表达 |
|---|---|---|
| Hive 直写 | `保存并导入` | 约 600ms 后进入 running，约 1.4~2.2s 结束；约 25% 概率失败（新建表无建表权限 / 字段类型不匹配），用于演示重跑 |
| Doris StreamLoad | `保存并导入` | 按计划批次数逐批 setTimeout 回放 PUT；每批合成 FE 响应并累计行数；末批约 20% 概率失败（新建表为 `Fail`，已有表为 `Quality Failed`），任一批失败则整体失败 |
| 草稿 | `存草稿` | 仅创建任务，状态 `disabled`，不生成运行记录 |

重跑：仅允许失败任务重跑；新运行 label 追加 `-r{retrySeq}`，保证 label 唯一与幂等语义。

## 7. 非功能需求

1. **本地处理**：文件解析完全在浏览器内完成，不在网络层传输文件内容；任务快照只保存文件元数据与列结构，不保存文件原文。
2. **凭据安全**：StreamLoad 密码使用 `${DORIS_PASSWORD}` 占位，页面、curl 与任务快照均不落明文密码。
3. **容错**：不支持的编码 label 回退 UTF-8；保存异常时弹出错误提示并恢复按钮状态。
4. **一致性**：目标库表选项复用同步任务元数据白名单，避免二次维护。
5. **可追溯**：每次执行生成独立运行编号，Doris 执行保留请求快照、分批结果与 FE 响应字段。
6. **与导出一致性**：自定义分隔符上限、校验规则与 UTF-8 BOM 处理与统一查询导出保持一致，并通过回归测试验证回环导入。

## 8. 验收标准

1. 从「数据任务服务 → 新建任务 → 数据导入任务」可进入本页，页面标题与六个分区正确显示。
2. 分隔符下拉仅提供 CSV / TSV / 自定义三项；上传逗号分隔 CSV 后，能正确展示文件名、大小、列数、行数、样例数据；切换分隔符 / 表头 / 编码后能重新解析。
3. 新建表模式下可修改列名和类型，建表语句预览随启用列实时更新。
4. 写入已有表模式下，同名列自动映射，未匹配列可手动选择；清空映射会被校验拦截。
5. 必填项缺失、表名非法、启用列为空、映射缺失时，顶部错误汇总逐条展示，保存不生效。
6. 选择 Doris 后显示 StreamLoad 请求预览、门禁提示与协议参数；门禁未通过时 `保存并导入` 禁用，并提供「去申请账号」入口。
7. `max_filter_ratio`、`timeout`、`labelPrefix` 非法时分别给出对应错误提示。
8. `存草稿` 创建任务但不触发执行；`保存并导入` 创建任务并触发一次执行，提示后跳转到任务列表。
9. Doris 任务执行后，详情中可见 PUT 请求快照、分批结果与 FE 响应字段；失败任务可重跑且 label 带 `-r{n}`。
10. 取消按钮不保存任何数据并返回任务列表。
11. 用自定义分隔符 `||` 从统一查询导出文件，再在导入页选择自定义 `||` 上传：识别列数、行数与首列表头均与导出一致；自定义分隔符为空或超过 3 字符时保存被拦截。

## 9. 当前实现边界与后续规划

当前版本是**纯前端 mock**：

- 无真实 HTTP 接口；`StreamLoadPanel` 与任务快照中的请求仅用于展示和复制。
- 数据保存在 Pinia store 内存中，刷新页面后恢复种子数据。
- 创建人固定为演示账号 `王运营`，写权限门禁读取本地数据库账号 mock 状态。
- Hive / Doris 执行结果由定时器与随机失败概率模拟。
- 导出文件回环导入已做回归验证（多字符分隔串、引号转义、UTF-8 BOM），但仍不发起真实 HTTP 请求。

后续可演进方向：

1. 接入真实文件上传与后端导入任务 API，持久化任务与运行记录。
2. 由服务端执行 StreamLoad 并从密钥管理服务注入密码，前端仅展示脱敏请求。
3. 服务端校验写权限与目标表元数据，支持分区表、主键表更多协议选项。
4. 支持定时 / 周期调度、批量文件与断点续传。

## 10. 关键实现文件（供开发对照）

| 文件 | 作用 |
|---|---|
| `apps/data-community-app/src/router/index.ts` | 路由注册（第 547-554 行） |
| `apps/data-community-app/src/pages/management/service/import-tasks/create.vue` | 配置页表单、解析、联动、校验、提交 |
| `apps/data-community-app/src/stores-dca/management/import-task.ts` | 任务 / 运行记录状态管理与模拟执行 |
| `apps/data-community-app/src/mock/service/import-tasks.ts` | 分隔符 / 编码常量、解析器、种子数据 |
| `apps/data-community-app/src/mock/unified-query/delimiter.ts` | 导出侧分隔符上限与校验，导入侧复用 |
| `apps/data-community-app/src/mock/service/__tests__/import-delimiter.test.ts` | 多字符分隔串与 BOM 回环回归测试 |
| `apps/data-community-app/src/mock/service/import-tasks-types.ts` | 全部类型与枚举定义 |
| `apps/data-community-app/src/mock/service/stream-load.ts` | StreamLoad 协议拼装、门禁、分批与响应合成 |
| `apps/data-community-app/src/components-dca/service/StreamLoadPanel.vue` | 请求预览面板 |
| `apps/data-community-app/src/pages/unified-query/task-scheduler.vue` | 新建任务入口、任务列表与详情抽屉 |
