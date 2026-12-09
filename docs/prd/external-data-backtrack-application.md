# 外数离线回溯申请（回溯测试申请）产品需求文档

> 适用模块：`risk-app` / `external-data`  
> 页面路由：`/risk/variable-hub/external-data/offline-backtrack-application`  
> 下游路由：`/risk/variable-hub/external-data/backtrack-persist`  
> 文档状态：按当前 mock 实现整理，作为后续开发与验收基线  
> 更新日期：2026-12-07

---

## 1. 背景与目标

外数离线回溯用于「用既有样本批量回溯外部数据结果」，验证接口、策略或数据质量。当前链路覆盖：服务场景入口 → 回溯测试申请 → 服务记录/任务列表 → 回溯落库 → 临时库与 Hive 标准库。

本需求聚焦申请页面及其与落库页面的关联关系，目标：

1. 将样本、外数、字段匹配三者的关系收敛到「样本」维度，每个样本独立配置、独立校验。
2. 把外数选择和必填字段校验放进添加样本弹窗，主页面保持极简。
3. 通过字段格式规则与命中率校验，避免字段绑错导致回溯结果不可用。
4. 在落库环节延续样本映射结果，并为 `create_time` 清洗提供可验证的 SQL 测试能力。

---

## 2. 范围与上下游

| 环节 | 页面/实体 | 说明 |
|---|---|---|
| 入口 | 服务场景 `service-scene` | 选择「外数离线回溯申请」进入本页面 |
| 申请 | `offline-backtrack-application` | 本文档主体：机构、样本、外数、字段匹配、申请说明 |
| 服务记录 | `stores/external-data` + `task-list` | 提交后创建 `status='approving'` 的服务记录，任务列表按 backid 跟踪 |
| 落库 | `backtrack-persist` | 厂商返回文件后，按批次 backid 进入落库流程，配置 `create_time` 清洗 |
| 档案 | `archive` / `archive-detail` | 档案详情「服务记录」页签可反查本页提交的记录 |
| 结果 | Hive 标准库 | 落库结果按 `cert_no + create_time` 主键直接覆盖写入 |

---

## 3. 术语定义

| 术语 | 含义 |
|---|---|
| 样本 | 一批用于回溯的源数据，来自样本库表或用户上传的 CSV |
| 外数 | 外部数据产品，带接口编号和必填入参（要素） |
| 要素 / 必填字段 | 外数调用必需的输入字段：`name`（姓名）、`mobile`（手机号）、`certNo`（身份证号） |
| 字段匹配 | 为一个样本的每个必填字段指定其源数据列 |
| 清洗表达式 | 把回溯文件中的 `create_time` 源列转为标准格式的 Hive SQL 表达式 |
| backid | 落库批次标识，格式 `BACK + yyyyMMdd + 3 位序号` |

---

## 4. 用户与角色

| 角色 | 主要操作 |
|---|---|
| 数据/策略人员 | 发起回溯测试申请，选择样本与外数，完成字段匹配校验 |
| 外数运营 | 在服务任务列表跟踪审批与执行，进入回溯落库流程 |
| 审计/管理 | 查看服务记录、落库记录与字段映射留档 |

---

## 5. 端到端流程

```mermaid
flowchart LR
    A[服务场景入口] --> B[回溯测试申请]
    B -->|提交服务记录 approving| C[服务任务列表]
    C -->|厂商返回文件 / backid| D[回溯落库申请]
    D --> D1[选择机构与文件]
    D1 --> D2[预览与字段映射]
    D2 --> D3[create_time 清洗配置]
    D3 --> D4[临时库 → Hive 标准库]
    B -.反查.-> E[外数档案-服务记录]
    D4 -.留档.-> F[落库记录 PersistRecord]
```

---

## 6. 数据模型与关联关系

### 6.1 核心实体

| 实体 | 来源 | 关键字段 | 说明 |
|---|---|---|---|
| 回溯机构 `CreditAgency` | `mock/creditAgencies.ts` | `id`、`agencyCode`、`agencyName`、`licenseNo`、`status` | 申请页只选启用机构 |
| 样本 `SampleEntry` | 页面运行时 | `uid`、`kind`、`name`、`columns[]`、`rows[]`、`externalData[]`、`bindings`、`checks[]` | 每个样本独立持有外数与字段映射 |
| 外数产品 `ExternalDataProduct` | `mock/externalDataCatalog.ts` | `name`、`interfaceId`、`agency`、`requiredParams[]` | 决定该样本需要匹配哪些必填字段 |
| 要素定义 `ParamDef` | 页面 `PARAM_DEFS` | `key`、`label`、`rule`、`re`、`match[]` | 规则与列名自动识别的单一事实源 |
| 服务记录 `ServiceRecord` | `stores/external-data.ts` | `id`、`serviceType`、`relatedProduct`、`applyData`、`status` | 申请提交产物 |
| 批次上下文 `BatchContext` | `TaskList.vue` → `backtrack-persist` | `backid`、`sectionKey` | 落库页面入口参数 |
| 落库记录 `PersistRecord` | `mock/backtrackPersist.ts` | `backid`、`mappingInfo.createTimeClean` | 清洗规则与字段映射留档 |

### 6.2 实体关系

```mermaid
erDiagram
    CREDIT_AGENCY ||--o{ SERVICE_RECORD : "发起"
    SERVICE_RECORD ||--o{ SAMPLE : "包含"
    SAMPLE ||--o{ EXTERNAL_DATA_PRODUCT : "关联"
    EXTERNAL_DATA_PRODUCT ||--o{ PARAM_DEF : "要求"
    SAMPLE ||--o{ FIELD_BINDING : "逐样本映射"
    PARAM_DEF ||--o{ FIELD_BINDING : "约束"
    SERVICE_RECORD ||--o| BATCH_CONTEXT : "生成 backid"
    BATCH_CONTEXT ||--o| PERSIST_RECORD : "落库留档"
    PERSIST_RECORD ||--o| DATE_CLEAN_RULE : "create_time 清洗"
```

### 6.3 关联口径

1. **机构 → 申请**：`form.agencyId` 关联 `CreditAgency.id`，展示机构编码与征信编号。
2. **样本 → 外数**：一个样本可关联多个外数；不同样本可关联不同外数，互不影响。
3. **外数 → 必填字段**：取所有关联外数 `requiredParams` 的并集，得到该样本需要匹配的字段集合。
4. **必填字段 → 样本列**：`bindings[key] = column`，每个样本独立保存；同一字段不可与另一样本字段共享配置。
5. **校验结果 → 提交**：每个样本、每个必填字段都必须校验通过，样本才允许添加；提交时再次检查全部样本 `checks.ok`。
6. **申请 → 落库**：申请生成服务记录；厂商回溯文件到位后，以 `backid` 进入落库流程，落库记录留档字段映射与清洗规则。

---

## 7. 功能需求

### FR-01 页面布局

- 页面标题为「回溯测试申请」，左侧蓝色标识条。
- 主页面仅保留三个表单区：**回溯机构**、**添加样本**、**申请说明**。
- 不展示独立的全局外数选择区、字段匹配表和回溯理由字段。
- 申请说明限制 500 字，输入框最大宽度 720px，提交时必填。
- 底部操作：取消申请、提交回溯申请。

### FR-02 回溯机构

- 从启用机构列表中下拉选择，展示 `机构名称（机构编码）`。
- 选中后展示蓝色机构编码标签和征信编号。
- 机构为必填项，未选择时提交给出提示。

### FR-03 样本列表

- 样本以卡片网格展示，每张卡片独立显示：来源类型（样本库 / CSV）、样本名、列数、行数、跳过行数、关联外数、必填字段校验状态。
- 外数标签显示具体产品名（如「个人基本信息核验」），完整名称通过 `title` 查看。
- 卡片操作：
  - **编辑**：重新打开分步弹窗，回填外数、字段映射和校验结果，默认落在第三步；样本来源锁定，CSV 文件名只读。
  - **删除**：移除该样本及其字段映射；支持删除 CSV 样本。
- 「添加样本」标签旁展示当前样本数量徽标。

### FR-04 添加样本弹窗（三步）

弹窗标题区分「添加样本 / 编辑样本」，步骤条与内容分页联动，支持点击已完成步骤回跳。

#### 步骤 1：样本来源

- 单选：**从样本库添加** / **上传 CSV 样本**。
- 样本库方式：选择样本库 → 选择样本表；表字段作为后续字段匹配候选。
- CSV 方式：点击或拖拽上传，仅支持 UTF-8 `.csv`；首行作为表头，列数不一致的行跳过；每次确认只添加一个 CSV 样本。
- 样本就绪后显示「样本已就绪」及列数/行数；编辑模式显示「编辑中」。

#### 步骤 2：选择外数

- 多选外数产品，候选来自 `externalDataCatalogMock`，展示产品名与接口号。
- 选中后列出每个外数的出数机构与必填字段。
- 显示统计：「已选 N 个外数，需匹配 M 个必填字段」。
- 至少选择一个外数才能进入下一步。

#### 步骤 3：匹配外数必填字段并校验

- 四列表头：**字段 / 格式要求 / 样本列 / 校验**。
- 字段与格式要求：
  - 姓名：中文（含·）或英文名；
  - 手机号：`1[3-9]` 开头 11 位数字；
  - 身份证号：18 位，末位允许 X。
- 样本列下拉自动按列名模式预填（`cust_name`、`mobile`、`cert_no` 等），允许人工改选或清空。
- 同一字段不可重复绑定同一样本的同一列。
- 点击「校验字段」或「添加样本 / 保存修改」触发校验：
  - 逐样本、逐字段检查格式；
  - 命中率不低于 95%；
  - 全部通过后才允许添加或保存。
- 校验失败展示具体样本、字段与原因，弹窗保持打开。

### FR-05 提交与状态

- 提交前置校验：机构、至少一个有效样本、申请说明、所有样本校验通过。
- 提交载荷：

```text
{
  name: "{机构名称}-外数离线回溯",
  serviceType: "外数离线回溯申请",
  description,
  relatedProduct: [外数名称...],
  relatedProductIds: [interfaceId...],
  status: "approving",
  currentStage: "approval",
  applyData: {
    agency: { id, name, code, licenseNo },
    samples: [{ kind, name, database, table, rows, columns, skipped,
                externalData, bindings, checks }],
    sampleSummary: { count, rows },
    externalData: [{ name, interfaceId, agency, requiredParams }],
    bindings: [{ element, requiredBy, perSample: [{ sample, sampleField, hitCount, total }] }]
  }
}
```

- 提交成功后展示结果弹窗（样本数、总行数、外数数量），可跳转服务任务列表。
- 服务记录写入 `services` 与 localStorage 人工副本，档案详情「服务记录」可反查。

### FR-06 回溯落库与 backid 关联

- 从服务任务列表点击批次进入 `backtrack-persist`，携带 `backid` 或 `taskId`。
- 页面按 `backid` 恢复批次上下文并定位待处理环节。
- 落库流程三步：
  1. 选择机构与文件获取方式（SFTP / 手动上传）；
  2. 预览文件、处理前置外发任务、产品与字段映射；
  3. 解析落临时库 → 一致性抽样校验 → 落 Hive 标准库。
- `sample_tag` 为独立枚举字段，与 `cert_no`、`create_time` 并列，不从 CSV 列取值。
- 主键写入策略：`cert_no + create_time` 直接覆盖；按标准表交集列写入。

### FR-07 create_time 清洗配置

- `create_time` 为必填映射字段，展开配置区可设置清洗规则。
- 配置区默认收起，字段行展示当前方案摘要与校验状态；校验失败自动展开。
- 清洗方案：
  - 预置方案：原样、8 位日期、短横线日期、中文日期、日期时间、ISO 时间、紧凑时间、毫秒时间戳、自定义 SQL；
  - 目标格式：`yyyyMMdd` / `yyyy-MM-dd HH:mm:ss`；
  - 源字段变化时预置 SQL 自动替换字段名，自定义 SQL 需人工维护。
- 展示方案示例（原值 → 清洗结果），并支持校验表达式合法性。
- 生成 **Hive 测试脚本**：用前端预览的前 5 行样例数据构造 `tmp` 表，输出 `raw_value` 与 `create_time`，可直接复制运行。
- 提供「执行测试」按钮：前端模拟执行，弹窗展示行号、原始值、清洗结果和状态；明确标注未连接真实 Hive。
- 清洗规则写入落库记录 `mappingInfo.createTimeClean` 留档。

### FR-08 字段映射规则

- 必填字段集合由所选外数的 `requiredParams` 并集决定。
- 每个样本的映射独立保存，样本删除时同步清理。
- 校验口径统一来自 `PARAM_DEFS`，界面展示的规则与校验逻辑同源。

---

## 8. 非功能要求

- **单一事实源**：机构、样本表、外数目录、要素规则分别由对应 mock 文件维护，页面不重复定义。
- **确定性数据**：样本行按表名固定种子生成，刷新结果稳定。
- **前端模拟边界**：所有清洗测试与落库执行均为 mock，必须在界面明确提示。
- **状态一致性**：申请状态为 `approving`，落库结果由后台任务模拟完成；变更需通过 store 统一写入。
- **构建校验**：改动后需通过 ESLint（无新增错误）与 `vite build`。

---

## 9. 验收标准

1. 从服务场景进入申请页，页面仅有回溯机构、添加样本、申请说明三个表单区，无回溯理由。
2. 点击「添加样本」打开三步弹窗；样本来源与外数分别在不同步骤展示，步骤高亮正确且可点击已完成步骤回跳。
3. 选择样本库表或上传 CSV 后进入外数步骤，选择一个或多个外数；第三步自动列出必填字段、格式要求和样本列候选。
4. 故意把手机号绑定到身份证列，校验失败并给出字段级原因；修正后校验通过，样本成功添加。
5. 添加两个关联不同外数的样本，分别编辑其中一个样本的外数与字段映射，另一个样本不受影响。
6. 删除 CSV 样本后，其外数与字段映射一并移除，提交时不携带该样本。
7. 未填机构/样本/申请说明时提交，分别给出明确提示；全部完成后提交成功，任务列表与服务记录可见新记录。
8. 从任务列表按 `backid` 进入回溯落库，能恢复到对应环节；`create_time` 配置区默认收起，展开后可展示示例、生成测试脚本、复制脚本并执行测试。
9. 测试脚本包含 `WITH tmp AS (...)`、样例值转义正确，`raw_value` 与 `create_time` 两列输出清晰。

---

## 10. 代码落点

| 需求 | 主要文件 |
|---|---|
| 申请页面 | `apps/risk-app/src/modules/external-data/pages/OfflineBacktrackApplication.vue` |
| 回溯落库页面 | `apps/risk-app/src/modules/external-data/pages/BacktrackPersist.vue` |
| 落库流程逻辑 | `apps/risk-app/src/modules/external-data/composables/useBacktrackPersist.ts` |
| create_time 清洗规则 | `apps/risk-app/src/modules/external-data/utils/dateCleanExpression.ts` |
| 外数目录与必填字段 | `apps/risk-app/src/modules/external-data/mock/externalDataCatalog.ts` |
| 样本库表 | `apps/risk-app/src/modules/external-data/mock/hiveTables.ts` |
| 机构目录 | `apps/risk-app/src/modules/external-data/mock/creditAgencies.ts` |
| 服务申请 store | `apps/risk-app/src/modules/external-data/stores/external-data.ts` |
| 落库记录与批次 mock | `apps/risk-app/src/modules/external-data/mock/backtrackPersist.ts` |
| 路由 | `apps/risk-app/src/router.ts`、`apps/risk-app/src/registry.ts` |

---

## 11. 迭代变更记录

| 编号 | 变更内容 |
|---|---|
| CR-01 | 页面按参考图重构为单页布局，删除回溯理由 |
| CR-02 | 样本独立添加，支持样本库与 CSV；CSV 可删除 |
| CR-03 | 外数选择与字段校验下沉到添加样本弹窗，主页面仅保留极简表单 |
| CR-04 | 弹窗改为三步分页：样本来源 / 选择外数 / 匹配校验，支持步骤回跳与样本编辑 |
| CR-05 | 字段匹配区增加字段格式要求展示 |
| CR-06 | 样本卡片支持编辑回填，外数标签展示具体产品名，申请说明收窄 |
| CR-07 | 新增 create_time 清洗配置：折叠摘要、示例预览、格式化 SQL、Hive 测试脚本、执行测试 |
| CR-08 | 删除 create_time 配置区的重复样本数据预览块 |
