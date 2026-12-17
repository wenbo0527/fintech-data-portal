<template>
  <div class="archive-detail">
    <div class="page-header">
      <a-breadcrumb class="breadcrumb">
        <a-breadcrumb-item>外数档案</a-breadcrumb-item>
        <a-breadcrumb-item>产品详情</a-breadcrumb-item>
      </a-breadcrumb>
      <div class="header-content">
        <div class="title-section">
          <div class="title-wrapper">
            <h1 class="title">{{ header.name }}</h1>
          </div>
          <!-- 顶部只保留：接口编号、产品分类、数源种类/分类、合作机构、供应商、两个状态、数据管理人、描述、单价 -->
          <a-descriptions :column="{ xs: 1, sm: 2, md: 3, lg: 4 }" class="header-info" :label-style="{ 'color': 'var(--color-text-3)' }" :value-style="{ 'font-weight': 500 }">
            <a-descriptions-item label="接口编号">{{ header.interfaceNo || '待补充' }}</a-descriptions-item>
            <a-descriptions-item label="产品分类">{{ header.productCategory || '—' }}</a-descriptions-item>
            <a-descriptions-item label="数源种类">{{ header.dataType || '—' }}</a-descriptions-item>
            <a-descriptions-item label="数源分类">{{ header.dataCategory || '—' }}</a-descriptions-item>
            <a-descriptions-item label="合作机构">{{ header.cooperationOrg || '—' }}</a-descriptions-item>
            <a-descriptions-item label="供应商"><a-tag size="small" bordered>{{ header.supplier || '—' }}</a-tag></a-descriptions-item>
            <a-descriptions-item label="外数状态"><a-tag :color="externalStatusColor(header.externalStatus)" size="small">{{ externalStatusLabel(header.externalStatus) }}</a-tag></a-descriptions-item>
            <a-descriptions-item label="档案状态"><a-tag :color="archiveStatusColor(header.archiveStatus)" size="small">{{ archiveStatusLabel(header.archiveStatus) }}</a-tag></a-descriptions-item>
            <a-descriptions-item label="数据管理人">{{ header.dataManager || '待补充' }}</a-descriptions-item>
            <a-descriptions-item label="单价">{{ header.price ? `${header.price}元/次` : '—' }}</a-descriptions-item>
            <a-descriptions-item label="描述" :span="4"><span class="description-text">{{ header.description || '—' }}</span></a-descriptions-item>
          </a-descriptions>
        </div>
        <div class="actions">
          <a-space :size="8">
            <a-button type="text" @click="goBackList"><template #icon><IconArrowLeft /></template>返回档案</a-button>
            <a-divider direction="vertical" />
            <!-- 档案发布后要把数据用起来，下一站是台账与任务：补两个跳去风险要素侧的出口 -->
            <a-button @click="goLedgerRegister">登记为特征</a-button>
            <a-button @click="goTaskCenter">发起周期评估</a-button>
            <a-dropdown @select="(key: any) => openEdit(key as EditMode)">
              <a-button type="primary"><template #icon><IconEdit /></template>编辑档案<IconDown /></a-button>
              <template #content>
                <a-doption value="basic">编辑基本信息</a-doption>
                <a-doption value="interface">编辑接口信息</a-doption>
                <a-doption value="storage">编辑数据存储与血缘</a-doption>
              </template>
            </a-dropdown>
          </a-space>
        </div>
      </div>
    </div>
    <div class="detail-content">
      <a-tabs v-model:active-key="activeTab" class="detail-tabs">
        <!-- 1. 产品基础信息 -->
        <a-tab-pane key="basic" title="产品基础信息">
          <!-- 接口基本信息已并入基本属性，不再单独成卡 -->
          <a-card class="detail-card" title="基本属性" :bordered="false"><a-descriptions :column="2" :data="productBasic" /></a-card>

          <!-- 批量/回溯型展示离线调用信息 -->
          <template v-if="hasPersist">
            <a-card class="detail-card" title="离线调用信息" :bordered="false"><a-descriptions :column="2" :data="offlineCallInfo" /></a-card>
          </template>

        </a-tab-pane>

        <!-- 2. 管理信息 -->
        <a-tab-pane key="management" title="管理信息">
          <a-card class="detail-card" title="外数价格清单" :bordered="false">
            <a-alert type="info" style="margin-bottom: 16px;">
              当前有效单价：<strong>{{ formatUnitPrice(activePrice?.unitPrice ?? header.price) }}</strong>
              <span v-if="activePrice">（来源：{{ activePrice.contractName }} · {{ activePrice.contractNo }}）</span>
              <span v-else>（来源：档案登记单价）</span>
              ；可在下方选择历史合同签约价，或在「编辑档案 - 基础信息」中手工调整。
            </a-alert>
            <a-table :data="priceList" :pagination="false" :scroll="{ x: 'max-content' }">
              <template #columns>
                <a-table-column title="当前有效" :width="100">
                  <template #cell="{ record }">
                    <a-radio :model-value="activePriceKey" :value="record.key" @change="setCurrentPrice(record)">
                      <span v-if="activePriceKey === record.key">有效</span>
                    </a-radio>
                  </template>
                </a-table-column>
                <a-table-column title="合同编号" data-index="contractNo" :width="140" />
                <a-table-column title="合同名称" data-index="contractName" :width="220" />
                <a-table-column title="签订日期" data-index="signDate" :width="120" />
                <a-table-column title="有效期至" data-index="validUntil" :width="120" />
                <a-table-column title="签约单价" :width="120">
                  <template #cell="{ record }">{{ formatUnitPrice(record.unitPrice) }}</template>
                </a-table-column>
                <a-table-column title="计价方式" data-index="billingType" :width="110" />
                <a-table-column title="合同状态" :width="100">
                  <template #cell="{ record }"><a-tag :color="record.inEffect ? 'green' : 'gray'" size="small">{{ record.inEffect ? '有效' : '已失效' }}</a-tag></template>
                </a-table-column>
                <a-table-column title="备注" data-index="remark" />
              </template>
              <template #empty><a-empty description="暂无关联合同的签约价格，可在编辑档案中手工设置单价" /></template>
            </a-table>
          </a-card>

          <a-card class="detail-card" title="商务合同" :bordered="false">
            <div style="margin-bottom: 16px; font-weight: 600; font-size: 14px;">合同概览</div>
            <a-descriptions :column="2">
              <a-descriptions-item label="累计补充金额">{{ formatCurrency(contractInfo.totalSupplementAmount) }}</a-descriptions-item>
              <a-descriptions-item label="关联框架协议数">{{ contractInfo.frameworkAgreements.length }}</a-descriptions-item>
            </a-descriptions>
            <a-divider style="margin: 16px 0" />
            <div style="margin-bottom: 16px; font-weight: 600; font-size: 14px;">框架协议列表</div>
            <a-table :data="contractInfo.frameworkAgreements" :pagination="false">
              <template #columns>
                <a-table-column title="协议编号" data-index="id" />
                <a-table-column title="协议名称" data-index="name" />
                <a-table-column title="签署日期" data-index="signDate" />
                <a-table-column title="合同金额">
                  <template #cell="{ record }">{{ formatCurrency(record.amount) }}</template>
                </a-table-column>
                <a-table-column title="免费量" data-index="freeQuota" />
                <a-table-column title="免费量有效期" data-index="validPeriod" />
                <a-table-column title="已减免量" data-index="deductedAmount" />
                <a-table-column title="备注" data-index="remark" />
              </template>
              <template #empty><a-empty description="暂无关联框架协议" /></template>
            </a-table>
            <a-divider style="margin: 16px 0" />
            <div style="margin-bottom: 16px; font-weight: 600; font-size: 14px;">补充合同列表</div>
            <a-table :data="contractInfo.supplementaryAgreements" :pagination="false">
              <template #columns>
                <a-table-column title="合同编号" data-index="id" />
                <a-table-column title="合同名称" data-index="name" />
                <a-table-column title="签署日期" data-index="signDate" />
                <a-table-column title="免费量" data-index="freeQuota" />
                <a-table-column title="免费量有效期" data-index="validPeriod" />
                <a-table-column title="已减免量" data-index="deductedAmount" />
                <a-table-column title="备注" data-index="remark" />
              </template>
              <template #empty><a-empty description="暂无关联补充合同" /></template>
            </a-table>
            <a-divider style="margin: 16px 0" />
            <div style="margin-bottom: 16px; font-weight: 600; font-size: 14px;">核销列表</div>
            <a-table :data="contractInfo.writeoffs" :pagination="false">
              <template #columns>
                <a-table-column title="账单月" data-index="month" />
                <a-table-column title="核销金额">
                  <template #cell="{ record }">{{ formatCurrency(record.amount) }}</template>
                </a-table-column>
                <a-table-column title="核销减免量" data-index="discountAmount" />
                <a-table-column title="关联合同" data-index="contractName" />
                <a-table-column title="备注信息" data-index="remark" />
              </template>
              <template #empty><a-empty description="暂无核销记录" /></template>
            </a-table>
          </a-card>
        </a-tab-pane>

        <!-- 3. 接口入参/出参与调用样本准备：共享在线/离线切换，避免重复切换与对照困难 -->
        <a-tab-pane key="ioParams" title="接口与样本准备">
          <div class="sample-mode-bar">
            <a-radio-group v-model="serviceMode" type="button" size="medium">
              <a-radio value="online">在线匹配调用</a-radio>
              <a-radio value="offline">离线回溯</a-radio>
            </a-radio-group>
            <span class="sample-mode-tip">{{ serviceModeTip }}</span>
          </div>
          <a-card class="detail-card" :bordered="false" :title="serviceMode === 'online' ? '接口入参' : '回溯入参'">
            <template #extra><a-button type="text" size="small" @click="openIoDrawer('input')">查看详情</a-button></template>
            <a-table :columns="inputColumns" :data="visibleInputParams" :pagination="false" />
          </a-card>
          <a-card class="detail-card" :bordered="false" :title="serviceMode === 'online' ? '接口出参' : '回溯出参'">
            <template #extra><a-button type="text" size="small" @click="openIoDrawer('output')">查看详情</a-button></template>
            <a-table :columns="outputColumns" :data="visibleOutputParams" :pagination="false" />
          </a-card>
          <a-divider orientation="left" style="margin: 16px 0 8px">调用样本准备</a-divider>
          <div class="sample-mode-tip" style="margin-bottom: 12px;">{{ sampleModeTip }}</div>
          <template v-if="visibleSampleTemplates.length > 0">
            <a-card class="detail-card" v-for="template in visibleSampleTemplates" :key="template.id" style="margin-bottom: 16px;">
              <div style="margin-bottom: 16px; font-weight: 600; font-size: 16px; display: flex; justify-content: space-between; align-items: center;">
                <span>{{ template.name }} <a-tag color="blue" style="margin-left: 8px;">{{ template.serviceType }}</a-tag></span>
                <a-space>
                  <span style="font-size: 12px; font-weight: 400; color: var(--color-text-3);">更新时间: {{ template.updateTime }}</span>
                  <a-button type="primary" size="small" @click="openSampleTemplate(template)">查看模板准备</a-button>
                </a-space>
              </div>
              <a-tabs default-active-key="field" type="rounded" size="small">
                <a-tab-pane key="field" title="字段命名校验">
                  <a-table :data="template.fieldRules" :pagination="false" size="small" :bordered="false">
                    <template #columns>
                      <a-table-column title="字段名" data-index="name" />
                      <a-table-column title="类型" data-index="type" />
                      <a-table-column title="是否必填">
                        <template #cell="{ record }">
                          <a-tag :color="record.required ? 'red' : 'gray'" size="small">{{ record.required ? '是' : '否' }}</a-tag>
                        </template>
                      </a-table-column>
                    </template>
                  </a-table>
                </a-tab-pane>
                <a-tab-pane key="data" title="数据结果校验">
                  <a-table :data="template.dataRules" :pagination="false" size="small" :bordered="false">
                    <template #columns>
                      <a-table-column title="目标字段" data-index="targetField" />
                      <a-table-column title="规则类型" data-index="ruleType">
                        <template #cell="{ record }">
                          {{ getRuleTypeName(record.ruleType) }}
                        </template>
                      </a-table-column>
                      <a-table-column title="规则参数" data-index="ruleValue">
                        <template #cell="{ record }">
                          {{ record.ruleValue || '—' }}
                        </template>
                      </a-table-column>
                    </template>
                  </a-table>
                </a-tab-pane>
              </a-tabs>
            </a-card>
          </template>
          <a-card class="detail-card" v-else>
            <a-empty :description="serviceMode === 'online' ? '暂无在线匹配调用的样本准备模板' : '暂无离线回溯的样本准备模板'" />
          </a-card>
        </a-tab-pane>

        <!-- 5. 离线落库信息（含标准化底表结构与落库字段映射） -->
        <a-tab-pane key="storage" title="离线落库信息">
          <template v-if="storageTables.length">
            <a-alert style="margin-bottom: 16px;">
              此外部数据由于接口出参的复杂性或业务要求，返回数据被分别落入以下 {{ storageTables.length }} 张物理表中。
            </a-alert>
            <a-row :gutter="16">
              <a-col :span="12" v-for="(table, index) in storageTables" :key="index">
                <a-card class="detail-card" :title="table.name" :bordered="true" style="margin-bottom: 16px; background-color: var(--color-fill-1);">
                  <template #extra>
                    <a-space>
                      <a-button type="text" size="small" @click="viewTableFields(table.name)">查看表结构</a-button>
                      <a-button type="text" size="small" @click="viewDataLineage(table.name)">分析血缘</a-button>
                    </a-space>
                  </template>
                  <a-descriptions :column="1" :label-style="{ 'color': 'var(--color-text-3)' }">
                    <a-descriptions-item label="表描述">{{ table.description || '—' }}</a-descriptions-item>
                    <a-descriptions-item label="存储出参范围">{{ table.fieldsRange || '—' }}</a-descriptions-item>
                    <a-descriptions-item label="更新策略">{{ table.updateStrategy || '—' }}</a-descriptions-item>
                  </a-descriptions>
                </a-card>
              </a-col>
            </a-row>
          </template>
          <!-- 未配置落库表时给空态，不再凭空造出 main / detail 两张表（R75） -->
          <a-card v-else class="detail-card">
            <a-empty :description="hasPersist ? '尚未配置落库目标表，请在「编辑档案 - 数据存储与血缘」中补充' : '该产品为在线实时调用，无落库环节'" />
          </a-card>
          <a-divider orientation="left" style="margin-top: 8px">落库字段映射</a-divider>
          <InterfaceFieldMappingPanel
            :product-code="dataId"
            :product-name="header.name || ''"
            :supplier="header.supplier || ''"
            :target-table="header.targetTable || ''"
          />
        </a-tab-pane>

        <!-- 服务记录：服务场景入口发起的在线调用 / 离线回溯 -->
        <a-tab-pane key="serviceRecords" title="服务记录">
          <ServiceRecordsPanel
            :product-id="dataId"
            :product-code="header.productCode || header.code || ''"
            :interface-no="header.interfaceNo || ''"
            :product-name="header.name || ''"
          />
        </a-tab-pane>

        <!-- 8. 效果评估 -->
        <a-tab-pane key="evaluation" title="效果评估">
          <div class="eval-filter-bar" style="margin-bottom: 16px;">
            <a-space wrap>
              <a-select v-model="evalSelectedSuppliers" multiple style="min-width: 260px" placeholder="选择供应商（可多选）" allow-clear>
                <a-option v-for="sp in evalSuppliers" :key="sp" :value="sp">{{ sp }}</a-option>
              </a-select>
              <a-checkbox v-model="evalAllSuppliers">全选</a-checkbox>
              <a-select v-model="evalMonthStart" style="width: 150px" placeholder="起始月份">
                <a-option v-for="m in evalMonths" :key="m" :value="m">{{ m }}</a-option>
              </a-select>
              <span style="color: var(--color-text-3);">~</span>
              <a-select v-model="evalMonthEnd" style="width: 150px" placeholder="结束月份">
                <a-option v-for="m in evalMonths" :key="m" :value="m">{{ m }}</a-option>
              </a-select>
            </a-space>
            <a-alert type="info" style="margin-top: 8px;">
              支持单月多供应商对比 或 单供应商多月趋势，不可同时多选供应商和多选月份。
            </a-alert>
          </div>

          <a-card class="detail-card" title="外数调用样本情况分析" :bordered="false">
            <a-table :columns="evalSampleColumns" :data="evalSampleTableData" :pagination="false" :scroll="{ x: 'max-content' }">
              <template #empty><a-empty description="暂无样本数据" /></template>
            </a-table>
          </a-card>

          <a-card class="detail-card" title="外数效果分析" :bordered="false">
            <a-table :columns="evalEffectColumns" :data="evalEffectTableData" :pagination="false" :scroll="{ x: 'max-content' }">
              <template #empty><a-empty description="暂无效果数据" /></template>
            </a-table>
          </a-card>
        </a-tab-pane>
      </a-tabs>
    </div>
    <a-drawer
      v-model:visible="editVisible"
      :title="editDrawerTitle"
      :width="820"
      :footer="false"
      :mask-closable="false"
    >
      <a-form :model="editForm" layout="vertical">
        <!-- 编辑基本信息 -->
        <template v-if="editMode === 'basic'">
          <a-row :gutter="16">
            <a-col :span="8">
              <a-form-item field="name" label="数源名称" required>
                <a-input v-model="editForm.name" placeholder="请输入数源名称" />
              </a-form-item>
            </a-col>
            <a-col :span="8">
              <a-form-item field="cooperationOrg" label="合作机构" required>
                <a-select v-model="editForm.cooperationOrg" allow-clear allow-search placeholder="选择合作机构" :options="cooperationOrgOptions" />
              </a-form-item>
            </a-col>
            <a-col :span="8">
              <!-- 原「渠道」轴已并入供应商（2026-11-03）；候选取字典全集且 allow-create 兼容新厂商 -->
              <a-form-item field="supplier" label="供应商" required>
                <a-select v-model="editForm.supplier" allow-clear allow-create allow-search placeholder="选择或输入供应商名称" :options="supplierOptions" />
              </a-form-item>
            </a-col>
            <a-col :span="8">
              <a-form-item field="externalDataType" label="调用方式" required>
                <a-select v-model="editForm.externalDataType" placeholder="请选择调用方式">
                  <a-option v-for="t in EXTERNAL_DATA_TYPES" :key="t" :value="t">{{ t }}</a-option>
                </a-select>
              </a-form-item>
            </a-col>
            <a-col :span="8">
              <!-- 外数状态：接口接入/上线/下线，作为独立字段人工维护 -->
              <a-form-item field="externalStatus" label="外数状态">
                <a-select v-model="editForm.externalStatus" placeholder="请选择外数状态">
                  <a-option v-for="s in externalStatusOptions" :key="s.value" :value="s.value">{{ s.label }}</a-option>
                </a-select>
              </a-form-item>
            </a-col>
            <a-col :span="8">
              <!-- R129：档案状态由业务事件写入，普通编辑不得改状态，这里只读展示当前值 -->
              <a-form-item field="archiveStatus" label="档案状态">
                <a-tag :color="archiveStatusColor(editForm.archiveStatus)" size="large">{{ archiveStatusLabel(editForm.archiveStatus) }}</a-tag>
                <div style="margin-top: 4px; font-size: 12px; color: var(--color-text-3);">状态由业务事件驱动，不可人工修改</div>
              </a-form-item>
            </a-col>
            <a-col :span="8">
              <a-form-item field="dataManager" label="数据管理人">
                <a-input v-model="editForm.dataManager" placeholder="技术负责人姓名" />
              </a-form-item>
            </a-col>
            <a-col :span="8">
              <a-form-item field="dataType" label="数源种类" required>
                <a-select v-model="editForm.dataType" placeholder="请选择数源种类" @change="onDetailDataTypeChange">
                  <a-option v-for="t in DATA_SOURCE_TYPES" :key="t" :value="t">{{ t }}</a-option>
                </a-select>
              </a-form-item>
            </a-col>
            <a-col :span="8">
              <a-form-item field="dataCategory" label="数源分类">
                <a-select v-model="editForm.dataCategory" placeholder="请选择数源分类" :disabled="!editForm.dataType">
                  <a-option v-for="c in dataSourceCategoriesOf(editForm.dataType)" :key="c" :value="c">{{ c }}</a-option>
                </a-select>
              </a-form-item>
            </a-col>
            <a-col :span="8">
              <a-form-item field="unitPrice" label="单价（元/次）">
                <a-input-number v-model="editForm.unitPrice" :min="0" :precision="4" style="width: 100%" placeholder="默认取合同签约价" />
                <template #extra>
                  <div style="font-size: 12px; color: var(--color-text-3); margin-top: 4px;">默认取管理合同签约价，可手工调整</div>
                </template>
              </a-form-item>
            </a-col>
            <a-col :span="24">
              <!-- 描述为唯一文本维护入口，业务分类走上面的数源种类/数源分类 -->
              <a-form-item field="description" label="描述">
                <a-textarea v-model="editForm.description" placeholder="请补充该数源的描述与用途（选填）" :auto-size="{ minRows: 2, maxRows: 4 }" />
              </a-form-item>
            </a-col>
            <a-col :span="24">
              <a-form-item field="tags" label="标签">
                <a-select v-model="editForm.tags" multiple allow-create placeholder="选择或输入标签（回车自定义）" :options="tagOptions" style="width: 100%" />
              </a-form-item>
            </a-col>
          </a-row>
        </template>

        <!-- 编辑接口信息 -->
        <template v-if="editMode === 'interface'">
          <a-alert type="info" style="margin-bottom: 16px;">
            接口信息选填；选择接口号后自动带出接口地址、请求方式与入参出参，带出后只读不可修改；如需调整请先到接口档案变更。未选接口号时可手工填写。
          </a-alert>
          <a-row :gutter="16">
            <a-col :span="8">
              <a-form-item field="interfaceNo" label="接口号">
                <a-select
                  v-model="editForm.interfaceNo"
                  placeholder="选择接口号自动带出"
                  allow-clear
                  allow-create
                  allow-search
                  :options="interfaceNoOptions"
                  @change="applyInterfaceProfile"
                />
              </a-form-item>
            </a-col>
            <a-col :span="16">
              <a-form-item field="apiUrl" label="接口地址">
                <a-select v-model="editForm.apiUrl" placeholder="请选择或输入接口地址" allow-create allow-search :disabled="interfaceLocked">
                  <a-option value="https://api.provider.com/v1/query">https://api.provider.com/v1/query (默认查询)</a-option>
                  <a-option value="https://api.provider.com/v2/auth">https://api.provider.com/v2/auth (身份核验)</a-option>
                  <a-option value="https://api.provider.com/v1/batch">https://api.provider.com/v1/batch (批量接口)</a-option>
                </a-select>
              </a-form-item>
            </a-col>
            <a-col :span="8">
              <a-form-item field="requestMethod" label="请求方式">
                <a-select v-model="editForm.requestMethod" placeholder="选择请求方式" :disabled="interfaceLocked">
                  <a-option value="GET">GET</a-option>
                  <a-option value="POST">POST</a-option>
                </a-select>
              </a-form-item>
            </a-col>
          </a-row>

          <a-divider orientation="left" style="margin-top: 0">数据要素模型</a-divider>
          <div style="margin-bottom: 16px;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
              <span><strong>入参定义</strong><a-tag v-if="interfaceLocked" color="gray" size="small" style="margin-left: 8px;">接口带出 · 只读</a-tag></span>
              <a-button v-if="!interfaceLocked" type="outline" size="small" @click="addInputParam">添加参数</a-button>
            </div>
            <a-table :data="editForm.inputParams" :pagination="false" size="small">
              <template #columns>
                <a-table-column title="参数名">
                  <template #cell="{ record }">
                    <a-input v-if="!interfaceLocked" v-model="record.name" size="small" />
                    <span v-else>{{ record.name }}</span>
                  </template>
                </a-table-column>
                <a-table-column title="类型">
                  <template #cell="{ record }">
                    <a-select v-if="!interfaceLocked" v-model="record.type" size="small">
                      <a-option value="string">String</a-option>
                      <a-option value="number">Number</a-option>
                    </a-select>
                    <span v-else>{{ record.type }}</span>
                  </template>
                </a-table-column>
                <a-table-column title="必填">
                  <template #cell="{ record }">
                    <a-switch v-if="!interfaceLocked" v-model="record.required" size="small" />
                    <span v-else>{{ record.required ? '是' : '否' }}</span>
                  </template>
                </a-table-column>
                <a-table-column title="是否为要素">
                  <template #cell="{ record }">
                    <a-switch v-if="!interfaceLocked" v-model="record.isElement" size="small" />
                    <span v-else>{{ record.isElement ? '是' : '否' }}</span>
                  </template>
                </a-table-column>
                <a-table-column v-if="!interfaceLocked" title="操作" :width="80">
                  <template #cell="{ rowIndex }"><a-button type="text" status="danger" size="small" @click="removeInputParam(rowIndex)">删除</a-button></template>
                </a-table-column>
              </template>
            </a-table>
          </div>

          <div style="margin-bottom: 16px;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
              <span><strong>出参定义</strong><a-tag v-if="interfaceLocked" color="gray" size="small" style="margin-left: 8px;">接口带出 · 只读</a-tag></span>
              <a-button v-if="!interfaceLocked" type="outline" size="small" @click="addOutputParam">添加参数</a-button>
            </div>
            <a-table :data="editForm.outputParams" :pagination="false" size="small">
              <template #columns>
                <a-table-column title="参数名">
                  <template #cell="{ record }">
                    <a-input v-if="!interfaceLocked" v-model="record.name" size="small" />
                    <span v-else>{{ record.name }}</span>
                  </template>
                </a-table-column>
                <a-table-column title="类型">
                  <template #cell="{ record }">
                    <a-select v-if="!interfaceLocked" v-model="record.type" size="small">
                      <a-option value="string">String</a-option>
                      <a-option value="number">Number</a-option>
                      <a-option value="boolean">Boolean</a-option>
                    </a-select>
                    <span v-else>{{ record.type }}</span>
                  </template>
                </a-table-column>
                <a-table-column title="描述">
                  <template #cell="{ record }">
                    <a-input v-if="!interfaceLocked" v-model="record.description" size="small" />
                    <span v-else>{{ record.description || '—' }}</span>
                  </template>
                </a-table-column>
                <a-table-column v-if="!interfaceLocked" title="操作" :width="80">
                  <template #cell="{ rowIndex }"><a-button type="text" status="danger" size="small" @click="removeOutputParam(rowIndex)">删除</a-button></template>
                </a-table-column>
              </template>
            </a-table>
          </div>
        </template>

        <!-- 编辑数据存储与血缘 -->
        <template v-if="editMode === 'storage'">
          <a-alert type="info" style="margin-bottom: 16px;">
            接口信息与标准化外数底表均已配置时为「已上线」，仅填一项为「待完善技术档案」，均未填为「引入中」。
          </a-alert>
          <a-row :gutter="16">
            <a-col :span="10">
              <a-form-item field="targetDatabase" label="数据库">
                <a-select v-model="editForm.targetDatabase" allow-search placeholder="搜索数据库">
                  <a-option v-for="db in databaseOptions" :key="db" :value="db">{{ db }}</a-option>
                </a-select>
              </a-form-item>
            </a-col>
            <a-col :span="14">
              <a-form-item field="targetTable" label="数据表" :required="isPersistedType(editForm.externalDataType)">
                <a-select v-model="editForm.targetTable" allow-search allow-create placeholder="搜索或输入表名">
                  <a-option v-for="t in tableOptions" :key="t.value" :value="t.value">{{ t.label }}</a-option>
                </a-select>
                <template #extra>
                  <div style="font-size: 12px; color: var(--color-text-3); margin-top: 4px;">
                    一张权威底表，字段具体落位在详情页「落库字段映射」页签维护
                  </div>
                </template>
              </a-form-item>
            </a-col>
          </a-row>
          <a-row :gutter="16">
            <a-col :span="10">
              <a-form-item field="wideTableDatabase" label="宽表库名">
                <a-select v-model="editForm.wideTableDatabase" allow-search placeholder="搜索库名">
                  <a-option v-for="db in databaseOptions" :key="db" :value="db">{{ db }}</a-option>
                </a-select>
              </a-form-item>
            </a-col>
            <a-col :span="14">
              <a-form-item field="wideTableName" label="宽表表名">
                <a-select v-model="editForm.wideTableName" allow-search allow-create placeholder="搜索或输入宽表表名">
                  <a-option v-for="t in wideTableOptions" :key="t.value" :value="t.value">{{ t.label }}</a-option>
                </a-select>
              </a-form-item>
            </a-col>
          </a-row>
          <a-space v-if="fullTargetTable">
            <a-button type="outline" size="small" @click="viewTableFields(fullTargetTable)">查看字段</a-button>
            <a-button type="outline" size="small" @click="viewDataLineage(fullTargetTable)">查看血缘</a-button>
          </a-space>
        </template>

        <div style="text-align: right; margin-top: 24px; padding-top: 16px; border-top: 1px solid var(--color-neutral-3);">
          <a-space>
            <a-button @click="editVisible = false">取消</a-button>
            <a-button type="primary" :loading="savingEdit" @click="saveEdit">保存</a-button>
          </a-space>
        </div>
      </a-form>
    </a-drawer>

    <!-- 查看表字段抽屉 -->
    <a-drawer v-model:visible="tableFieldsVisible" :width="500" :title="tableFieldsTitle">
      <a-table :data="tableFields" :pagination="false">
        <template #columns>
          <a-table-column title="字段名" data-index="name" />
          <a-table-column title="类型" data-index="type" />
          <a-table-column title="注释" data-index="comment" />
        </template>
      </a-table>
    </a-drawer>

    <!-- 接口入参/出参详情抽屉：与调用样本准备一致的查看方式 -->
    <a-drawer v-model:visible="ioDrawerVisible" :width="760" :title="ioDrawerTitle">
      <a-descriptions :column="2" bordered size="medium" style="margin-bottom: 16px;">
        <a-descriptions-item label="查看内容">{{ ioDrawerKind === 'input' ? '接口入参' : '接口出参' }}</a-descriptions-item>
        <a-descriptions-item label="调用场景">{{ serviceMode === 'online' ? '在线匹配调用' : '离线回溯' }}</a-descriptions-item>
        <a-descriptions-item label="关联产品">{{ header.name || '—' }}</a-descriptions-item>
        <a-descriptions-item label="字段数量">{{ (ioDrawerKind === 'input' ? visibleInputParams : visibleOutputParams).length }}</a-descriptions-item>
      </a-descriptions>
      <a-alert type="info" style="margin-bottom: 16px;">{{ serviceModeTip }}</a-alert>
      <a-divider orientation="left">{{ ioDrawerKind === 'input' ? '入参字段明细' : '出参字段明细' }}</a-divider>
      <a-table
        :columns="ioDrawerKind === 'input' ? inputColumns : outputColumns"
        :data="ioDrawerKind === 'input' ? visibleInputParams : visibleOutputParams"
        :pagination="false"
        size="small"
      />
    </a-drawer>

    <!-- 模板准备详情抽屉：区分在线批量调用 / 离线回溯 -->
    <a-drawer v-model:visible="sampleTemplateVisible" :width="720" :title="currentSampleTemplate?.name || '模板准备详情'">
      <template v-if="currentSampleTemplate">
        <a-descriptions :column="2" bordered size="medium" style="margin-bottom: 16px;">
          <a-descriptions-item label="模板名称">{{ currentSampleTemplate.name }}</a-descriptions-item>
          <a-descriptions-item label="目标服务类型">{{ currentSampleTemplate.serviceType }}</a-descriptions-item>
          <a-descriptions-item label="关联产品">{{ currentSampleTemplate.serviceProduct || header.name || '—' }}</a-descriptions-item>
          <a-descriptions-item label="更新时间">{{ currentSampleTemplate.updateTime || '—' }}</a-descriptions-item>
        </a-descriptions>
        <a-divider orientation="left">准备方式</a-divider>
        <a-alert type="info" style="margin-bottom: 16px;">{{ samplePrepDescription }}</a-alert>
        <a-divider orientation="left">建议表结构（字段命名校验）</a-divider>
        <a-table :data="currentSampleTemplate.fieldRules || []" :pagination="false" size="small" style="margin-bottom: 16px;">
          <template #columns>
            <a-table-column title="字段名" data-index="name" />
            <a-table-column title="类型" data-index="type" />
            <a-table-column title="是否必填">
              <template #cell="{ record }">{{ record.required ? '是' : '否' }}</template>
            </a-table-column>
          </template>
        </a-table>
        <a-divider orientation="left">数据校验规则（数据结果校验）</a-divider>
        <a-table :data="currentSampleTemplate.dataRules || []" :pagination="false" size="small">
          <template #columns>
            <a-table-column title="目标字段" data-index="targetField" />
            <a-table-column title="规则类型">
              <template #cell="{ record }">{{ getRuleTypeName(record.ruleType) }}</template>
            </a-table-column>
            <a-table-column title="规则参数">
              <template #cell="{ record }">{{ record.ruleValue || '—' }}</template>
            </a-table-column>
          </template>
        </a-table>
      </template>
    </a-drawer>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, h, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useExternalDataStore } from '@/modules/external-data/stores'
import { useContractStore } from '../../budget/stores/contract'
import { getActivePricingMap } from '../../budget/api/pricingArchive'
import { subjectOfAxes } from '../../budget/api/supplierDictionary'
import { useSettlementFlowStore } from '../../budget/stores/settlementFlow'
import { IconArrowLeft, IconDown, IconEdit, IconStorage } from '@arco-design/web-vue/es/icon'
import { Message } from '@arco-design/web-vue'
import DateUtils from '@/utils/dateUtils'
import { buildDataCommunityUrl } from '@/utils/appLinks'
import InterfaceFieldMappingPanel from '../components/InterfaceFieldMappingPanel.vue'
import ServiceRecordsPanel from '../components/ServiceRecordsPanel.vue'
import { getStdTableColumns } from '../mock/stdTableSchema'
import { hiveTablesMock } from '../mock/hiveTables'
import { INTERFACE_PROFILES, getInterfaceProfile } from '../mock/interfaceProfiles'
import { COOPERATION_ORG_OPTIONS, SUPPLIER_OPTIONS, cooperationOrgOfProduct } from '../mock/orgDictionaries'
import { hashUnit } from '../mock/stableHash'
import { buildExternalPriceEntries, getActivePriceKey, isContractOfProduct, setActivePriceKey, type ExternalPriceItem } from '../mock/externalPriceList'
import {
  ARCHIVE_STATUS_META,
  EXTERNAL_STATUS_META, EXTERNAL_STATUS_OPTIONS,
  PRODUCT_CATEGORY_LABEL,
  EXTERNAL_DATA_TYPES,
  DATA_SOURCE_TYPES, dataSourceCategoriesOf,
  isPersistedType,
  techProfileOf,
  resolveInputParams,
  resolveOutputParams,
  type ArchiveProduct,
  type ArchiveStatus,
  type ExternalStatus,
  type ExternalDataType,
  type InterfaceParam,
} from '../mock/archiveProducts'

const route = useRoute()
const router = useRouter()
const store = useExternalDataStore()
const contractStore = useContractStore()
const settlementFlowStore = useSettlementFlowStore()

const activeTab = ref('basic')
const dataId = computed(() => String(route.params.id || ''))
/** 合作机构（闭集四档）与供应商（开放枚举）两轴候选，与档案列表共用 mock/orgDictionaries.ts 同一字典 */
const cooperationOrgOptions = COOPERATION_ORG_OPTIONS.map((n) => ({ label: n, value: n }))
/** 供应商候选：走字典全集，不按存量数据反推（否则刚下线的厂商在编辑时就选不到了） */
const supplierOptions = SUPPLIER_OPTIONS.map((n) => ({ label: n, value: n }))
/** 标签候选：与档案列表页编辑抽屉共用同一份业务口径，允许回车自定义 */
const tagOptions = ['推荐', '汰换', '观察', '外数', '风控', '批量', '特殊'].map((t) => ({ label: t, value: t }))
/** 接口号候选：接口档案 + 存量档案已用编号，与列表页编辑抽屉同口径 */
const interfaceNoOptions = computed(() => {
  const map = new Map<string, string>()
  INTERFACE_PROFILES.forEach((p) => map.set(p.interfaceNo, p.interfaceName))
  ;(store.products as any[]).forEach((p) => {
    const no = String(p.interfaceNo || '').trim()
    if (no && !map.has(no)) map.set(no, '')
  })
  return Array.from(map.entries()).map(([value, name]) => ({ value, label: name ? `${value} · ${name}` : value }))
})
const header = ref<any>({})
const editVisible = ref(false)
const savingEdit = ref(false)
/** 编辑抽屉：与档案列表页一致，按 basic/interface/storage 三个模式分区编辑、分区写入 */
type EditMode = 'basic' | 'interface' | 'storage'
const editMode = ref<EditMode>('basic')
const editDrawerTitle = computed(() => ({ basic: '编辑基本信息', interface: '编辑接口信息', storage: '编辑数据存储与血缘' })[editMode.value])
/** 外数价格清单：历史合同签约价 + 当前有效选择 */
const priceList = ref<ExternalPriceItem[]>([])
const activePriceKey = ref('')
const activePrice = computed(() => priceList.value.find((p) => p.key === activePriceKey.value))
/** 打开编辑时的单价快照，未改动则不标记为人工价 */
const initialEditUnitPrice = ref<number | undefined>(undefined)

const editForm = ref({
  name: '', cooperationOrg: '', supplier: '',
  /** 外数状态：可人工维护 */
  externalStatus: 'importing' as ExternalStatus,
  /** R129：档案状态只读展示，不随普通编辑提交 */
  archiveStatus: 'importing' as ArchiveStatus,
  /** 调用方式：与列表页编辑抽屉同口径，决定是否有落库环节 */
  externalDataType: '' as ExternalDataType | '',
  dataManager: '', interfaceNo: '',
  /** 业务分类：数源种类 → 数源分类级联 */
  dataType: '', dataCategory: '',
  /** 单价：默认取合同签约价，可在表单内手工覆盖 */
  unitPrice: 0,
  /** 描述为唯一文本维护入口，保存时同步写入 usageScene 兼容列表筛选/导出 */
  description: '', tags: [] as string[],
  apiUrl: '', requestMethod: 'POST',
  inputParams: [{ name: '', type: 'string', required: true, isElement: false }] as InterfaceParam[],
  outputParams: [{ name: '', type: 'string', description: '' }] as InterfaceParam[],
  /** 与列表页一致：库名 + 表名两段录入，保存时拼回 targetTable（库.表） */
  targetDatabase: 'dw_dwd', targetTable: '',
  /** 外数宽表地址：与数据标准表一致拆成库名 + 表名 */
  wideTableDatabase: 'dw_dwd', wideTableName: '', wideTableUrl: ''
})
/** 数源种类切换后清空不属于新种类的数源分类 */
const onDetailDataTypeChange = (type: string | number | undefined) => {
  const t = String(type || '')
  const category = String(editForm.value.dataCategory || '')
  if (category && !dataSourceCategoriesOf(t).includes(category)) editForm.value.dataCategory = ''
}

const databaseOptions = Array.from(new Set(hiveTablesMock.map((t) => t.database)))
/** 数据表候选：按所选库联动，与列表页编辑抽屉同口径 */
const tableOptions = computed(() => hiveTablesMock.filter((t) => t.database === editForm.value.targetDatabase).map((t) => ({ label: `${t.table} · ${t.description}`, value: t.table })))
/** 完整落库表名（库.表），权威字段 targetTable 仍存完整名 */
const fullTargetTable = computed(() => {
  const db = String(editForm.value.targetDatabase || '').trim()
  const table = String(editForm.value.targetTable || '').trim()
  return db && table ? `${db}.${table}` : ''
})
/** 接口号带出的接口信息只读，避免与接口档案不一致；未选接口号时仍可手工填写 */
const interfaceLocked = computed(() => !!editForm.value.interfaceNo)
/** 选择接口编号即带出接口地址、请求方式与入出参，与列表页共用同一份接口档案 */
const applyInterfaceProfile = (no: string | number | undefined) => {
  const value = String(no || '').trim()
  if (!value) return
  const profile = getInterfaceProfile(value)
  editForm.value.apiUrl = profile.apiUrl
  editForm.value.requestMethod = profile.requestMethod
  editForm.value.inputParams = profile.inputParams.map((x) => ({ ...x }))
  editForm.value.outputParams = profile.outputParams.map((x) => ({ ...x }))
}
const wideTableOptions = computed(() => hiveTablesMock.filter((t) => t.database === editForm.value.wideTableDatabase).map((t) => ({ label: `${t.table} · ${t.description}`, value: t.table })))
const fullWideTable = computed(() => {
  const db = String(editForm.value.wideTableDatabase || '').trim()
  const table = String(editForm.value.wideTableName || '').trim()
  return db && table ? `${db}.${table}` : ''
})

const tableFieldsVisible = ref(false)
const tableFieldsTitle = ref('表字段详情')
/** 表结构取自落库标准底表列级元数据（mock/stdTableSchema.ts），改造前是写死的 5 个字段 */
const tableFields = ref<{ name: string; type: string; comment: string }[]>([])

const viewTableFields = (tableName?: string) => {
  if (!tableName) { Message.warning('落库表名为空，无法查看表结构'); return }
  tableFields.value = getStdTableColumns().map((c) => ({ name: c.column, type: c.type, comment: c.comment }))
  tableFieldsTitle.value = `表字段详情 · ${tableName}`
  tableFieldsVisible.value = true
}

const viewDataLineage = (tableName?: string) => {
  if (tableName) {
    Message.info(`正在打开表 ${tableName} 的血缘分析（数据社区）...`)
    window.open(buildDataCommunityUrl(`/discovery/lineage?tableName=${encodeURIComponent(tableName)}`), '_blank')
  } else {
    Message.warning('落库表名为空，无法查看血缘')
  }
}

const openEdit = (mode: EditMode) => {
  const base = store.productById(dataId.value)
  if (!base) { Message.error('档案主数据未就绪，请返回列表重新进入'); return }
  const tech = techProfileOf(base)
  editMode.value = mode
  editForm.value.name = base.name || ''
  editForm.value.cooperationOrg = base.cooperationOrg || ''
  editForm.value.supplier = base.supplier || ''
  // 外数状态可人工维护；档案状态只读回填（R129）
  editForm.value.externalStatus = base.externalStatus || 'importing'
  editForm.value.archiveStatus = base.archiveStatus
  editForm.value.externalDataType = base.externalDataType || ''
  editForm.value.dataManager = base.dataManager || ''
  editForm.value.interfaceNo = base.interfaceNo || ''
  editForm.value.dataType = base.dataType || ''
  editForm.value.dataCategory = base.dataCategory || ''
  // 单价回填当前展示值（合同签约价或人工价），仅在用户改动时才标记为人工价
  editForm.value.unitPrice = Number(header.value.price || 0)
  initialEditUnitPrice.value = editForm.value.unitPrice
  // 描述为唯一文本入口：优先取描述，缺省回落旧的使用场景值
  editForm.value.description = base.description || base.usageScene || tech.description
  editForm.value.tags = [...(base.tags || [])]
  editForm.value.apiUrl = base.apiUrl || tech.apiUrl
  editForm.value.requestMethod = base.requestMethod || tech.requestMethod
  editForm.value.inputParams = resolveInputParams(base).map((x) => ({ ...x }))
  editForm.value.outputParams = resolveOutputParams(base).map((x) => ({ ...x }))
  // 与列表页一致：存量「库.表」拆到库/表两个下拉，无库前缀时按默认 dw_dwd 处理
  const fullName = String(base.targetTable || '')
  const dot = fullName.indexOf('.')
  editForm.value.targetDatabase = dot > 0 ? fullName.slice(0, dot) : 'dw_dwd'
  editForm.value.targetTable = dot > 0 ? fullName.slice(dot + 1) : fullName
  // 旧版 wideTableUrl 按「库.表」拆分，新数据优先读独立字段
  const wideUrl = String(base.wideTableUrl || '')
  const wideDot = wideUrl.indexOf('.')
  editForm.value.wideTableDatabase = base.wideTableDatabase || (wideDot > 0 ? wideUrl.slice(0, wideDot) : 'dw_dwd')
  editForm.value.wideTableName = base.wideTableName || (wideDot > 0 ? wideUrl.slice(wideDot + 1) : wideUrl)
  editForm.value.wideTableUrl = wideUrl
  editVisible.value = true
}

// 添加/删除入参
const addInputParam = () => {
  editForm.value.inputParams.push({ name: '', type: 'string', required: true, isElement: false })
}
const removeInputParam = (index: number) => {
  editForm.value.inputParams.splice(index, 1)
}

// 添加/删除出参
const addOutputParam = () => {
  editForm.value.outputParams.push({ name: '', type: 'string', description: '' })
}
const removeOutputParam = (index: number) => {
  editForm.value.outputParams.splice(index, 1)
}

const contractInfo = ref<{
  totalSupplementAmount: number;
  frameworkAgreements: Array<{ id: string; name: string; signDate: string; amount: number; freeQuota: number; validPeriod: string; remark: string; deductedAmount: number }>;
  supplementaryAgreements: Array<{ id: string; name: string; signDate: string; freeQuota: number; validPeriod: string; remark: string; deductedAmount: number }>;
  writeoffs: Array<{ month: string; amount: number; discountAmount: number; remark: string; contractName: string }>;
}>({
  totalSupplementAmount: 0,
  frameworkAgreements: [],
  supplementaryAgreements: [],
  writeoffs: []
})
/** 单价展示：未配置价格显示「—」 */
const formatUnitPrice = (v?: number) => v === undefined || v === null || Number.isNaN(Number(v)) ? '—' : `${v}元/次`
/** 选择历史合同签约价作为当前有效价，同时回写档案单价 */
const setCurrentPrice = async (record: ExternalPriceItem) => {
  if (activePriceKey.value === record.key) return
  const prevKey = activePriceKey.value
  activePriceKey.value = record.key
  setActivePriceKey(dataId.value, record.key)
  try {
    await store.saveProduct({
      id: dataId.value,
      unitPrice: record.unitPrice,
      unitPriceSource: 'contract',
    }, '选择当前有效合同签约价')
    header.value.price = record.unitPrice
    Message.success(`已将「${record.contractName}」的签约价设为当前有效单价`)
  } catch (e: any) {
    activePriceKey.value = prevKey
    setActivePriceKey(dataId.value, prevKey)
    Message.error(e?.message || '设置当前有效价格失败')
  }
}

const goBackList = () => { router.push({ path: '/variable-hub/external-data/archive' }) }

/** 拿着落库目标表去特征清单登记新特征 */
const goLedgerRegister = () => {
  router.push({
    path: '/variable-management',
    query: {
      action: 'register_from_external',
      table: header.value?.targetTable || '',
      archiveId: header.value?.productCode || header.value?.id || '',
      interfaceNo: header.value?.interfaceNo || ''
    }
  })
}

/** 档案上线后的下一环：到任务管理为该外数建常态性评估 */
const goTaskCenter = () => { router.push('/tasks/evaluation/create') }
/** 展示名/颜色统一取自各状态字典，改造前本页漏了 pending_tech_profile 分支导致徽标显示「—」 */
const archiveStatusMeta = (s?: string) => ARCHIVE_STATUS_META[s as ArchiveStatus]
const archiveStatusLabel = (s?: string) => archiveStatusMeta(s)?.label || s || '—'
const archiveStatusColor = (s?: string) => archiveStatusMeta(s)?.color || 'gray'
const externalStatusMeta = (s?: string) => EXTERNAL_STATUS_META[s as ExternalStatus]
const externalStatusLabel = (s?: string) => externalStatusMeta(s)?.label || s || '—'
const externalStatusColor = (s?: string) => externalStatusMeta(s)?.color || 'gray'
const externalStatusOptions = EXTERNAL_STATUS_OPTIONS.filter(o => o.value !== 'all').map(o => ({ value: o.value as string, label: o.label }))
/** 在线实时调用：无落库环节 */
const isRealtime = computed(() => header.value.externalDataType === '在线实时调用')
/** 批量/回溯型：有落库环节 */
const hasPersist = computed(() => isPersistedType(header.value.externalDataType))
const formatDate = (d?: string | Date) => { try { return DateUtils.formatDateTime(d || '') } catch { return '—' } }
// 稳定散列统一取 mock/stableHash（全模块唯一一份），不再在本页私写一份
/** 最近 n 个自然月（含当月），YYYY-MM */
function recentMonths(n: number): string[] {
  const out: string[] = []
  const d = new Date()
  for (let i = n - 1; i >= 0; i--) {
    const m = new Date(d.getFullYear(), d.getMonth() - i, 1)
    out.push(`${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, '0')}`)
  }
  return out
}
/**
 * 效果评估快照
 * 分组轴＝供应商（原为「渠道」，该轴已于 2026-11-03 并入供应商），候选只取**同一合作机构下**档案里实际
 * 登记过的供应商，避免把别家机构的厂商混进来。
 * 指标本身 owner 是效果评估任务（variable-hub），mock 阶段按（产品,供应商,月份）稳定散列派生，
 * 替代改造前的 Math.random()，刷新不会换数。
 */
function buildEvaluationSnapshot(base: ArchiveProduct) {
  const ownSupplier = base.supplier || ''
  const pool = Array.from(new Set(
    (store.products as ArchiveProduct[])
      .filter((p) => p.cooperationOrg === base.cooperationOrg)
      .map((p) => p.supplier)
      .filter((x) => !!x && x !== '—'),
  ))
  if (ownSupplier && !pool.includes(ownSupplier)) {pool.unshift(ownSupplier)}
  const suppliers = ['全部供应商', ...pool]
  const months = recentMonths(6)
  const sampleData: Record<string, Record<string, any>> = {}
  const effectData: Record<string, Record<string, any>> = {}
  for (const sp of suppliers) {
    sampleData[sp] = {}
    effectData[sp] = {}
    for (const m of months) {
      const monthIdx = parseInt(m.split('-')[1], 10) || 1
      const supplierFactor = sp === '全部供应商' ? 1 : 0.25 + (monthIdx / 12)
      const seed = `${base.id}|${sp}|${m}`
      const callCount = Math.floor(8000 * supplierFactor + hashUnit(`${seed}|call`) * 3000)
      const badRate = 6 + hashUnit(`${seed}|bad`) * 14
      const nullRate = 0.5 + hashUnit(`${seed}|null`) * 6
      const badCount = Math.floor((callCount * badRate) / 100)
      const goodCount = Math.floor(callCount * 0.72)
      sampleData[sp][m] = { callCount, goodCount, badCount, grayCount: callCount - badCount - goodCount, badRate, nullRate }
      effectData[sp][m] = {
        psi: 0.02 + hashUnit(`${seed}|psi`) * 0.35,
        ks: 0.15 + hashUnit(`${seed}|ks`) * 0.45,
        lift: 1.1 + hashUnit(`${seed}|lift`) * 3.2,
      }
    }
  }
  return { suppliers, months, sampleData, effectData }
}
const formatCurrency = (n?: number) => { try { if (n == null) return '—'; return Number(n).toLocaleString('zh-CN', { style: 'currency', currency: 'CNY' }) } catch { return '—' } }

// 与顶部重复的字段（接口编号/供应商/单价/数据管理人/描述）不再重复展示；档案负责人与数据管理人同角，不重复
// 接口基本信息字段并入基本属性，避免再开一张孤立卡片
const productBasic = computed(() => {
  const base = [
    { label: '接入时间', value: formatDate(header.value.createdAt) },
    { label: '上线时间', value: header.value.onlineTime ? formatDate(header.value.onlineTime) : '尚未上线' },
    { label: '接口标签', value: header.value.interfaceTag || '—' },
    { label: '更新频率', value: header.value.updateFrequency || '—' },
    { label: '数据来源', value: header.value.dataSource || '—' },
    { label: '标签', value: (header.value.tags || []).join('、') || '—' },
  ]
  // 在线实时调用才有接口地址等配置，直接并入基本属性
  if (isRealtime.value) {
    base.push(
      { label: '接口地址', value: header.value.apiUrl || '—' },
      { label: '测试环境', value: header.value.testEnvUrl || '—' },
      { label: '生产环境', value: header.value.prodEnvUrl || '—' },
      { label: '缓存时间', value: header.value.cacheTime ? `${header.value.cacheTime}分钟` : '—' },
      { label: '请求方式', value: header.value.requestMethod || '—' },
      { label: 'Headers', value: header.value.headers || '—' },
    )
  }
  return base
})

// 批量/回溯型：离线调用信息
const offlineCallInfo = computed(() => [
  { label: '样本表名', value: header.value.sampleTableName || '—' },
  { label: '落库目标表', value: header.value.targetTable || '待补充' },
  { label: '关联周期任务', value: header.value.offlineTaskName || '—' }
])

const inputParams = ref<any[]>([])
const outputParams = ref<any[]>([])

const inputColumns = [{ title: '参数名称', dataIndex: 'name' },{ title: '参数类型', dataIndex: 'type' },{ title: '是否必填', dataIndex: 'required', render: ({ record }: any) => record.required ? '是' : '否' },{ title: '参数说明', dataIndex: 'description' }]
const outputColumns = [{ title: '参数名称', dataIndex: 'name' },{ title: '参数类型', dataIndex: 'type' },{ title: '参数说明', dataIndex: 'description' }]

/**
 * 入参/出参与调用样本准备共用一个在线/离线切换（原为两个独立 TAB 各切一次）：
 * - 在线匹配调用：展示档案维护的接口入参与接口出参，并筛选在线样本模板
 * - 离线回溯：入参取离线回溯模版字段规则，出参取标准化外数底表列结构，并筛选回溯样本模板
 */
const serviceMode = ref<'online' | 'offline'>('online')
const ioDrawerVisible = ref(false)
const ioDrawerKind = ref<'input' | 'output'>('input')
const ioDrawerTitle = computed(() => `${ioDrawerKind.value === 'input' ? '入参' : '出参'}详情 · ${serviceMode.value === 'online' ? '在线匹配调用' : '离线回溯'}`)
const serviceModeTip = computed(() => serviceMode.value === 'online'
  ? '在线匹配调用：入参/出参来自档案登记的接口定义'
  : '离线回溯：入参取回溯样本模版字段，出参取标准化外数底表结构')
const offlineInputParams = computed(() => {
  const tpl = sampleTemplates.value.find((t) => t.serviceType === '外数离线回溯申请')
  return (tpl?.fieldRules || []).map((f: any) => ({ name: f.name, type: f.type, required: f.required, description: '离线回溯样本字段' }))
})
const offlineOutputParams = computed(() => getStdTableColumns().map((c) => ({
  name: c.column, type: c.type, required: c.required, description: c.comment,
})))
const visibleInputParams = computed(() => serviceMode.value === 'online' ? inputParams.value : offlineInputParams.value)
const visibleOutputParams = computed(() => serviceMode.value === 'online' ? outputParams.value : offlineOutputParams.value)
const openIoDrawer = (kind: 'input' | 'output') => {
  ioDrawerKind.value = kind
  ioDrawerVisible.value = true
}

// 离线落库表：直接由主数据上那张权威落库目标表派生（改造前不管有没有配表都凭空造出 main/detail 两张，R75）
const storageTables = computed(() => {
  const t = header.value.targetTable
  if (!t) {return []}
  return [{
    name: t,
    description: '外数调用结果按「落库字段映射」写入该标准底表',
    fieldsRange: `${outputParams.value.length} 个接口出参字段（详见落库字段映射页签）`,
    updateStrategy: `${header.value.updateFrequency || 'T+1'} 批量写入`,
  }]
})

// 样本准备：在线匹配调用 / 离线回溯 分开维护的服务校验模板
const sampleTemplates = ref<any[]>([])
const sampleTemplateVisible = ref(false)
const currentSampleTemplate = ref<any>(null)
const visibleSampleTemplates = computed(() => sampleTemplates.value.filter((t) => (
  serviceMode.value === 'online' ? t.serviceType === '在线批量调用' : t.serviceType === '外数离线回溯申请'
)))
const sampleModeTip = computed(() => serviceMode.value === 'online'
  ? '在线匹配调用：按接口出参字段准备在线样本表，关注加密与格式校验'
  : '离线回溯：按回溯样本表准备，关注主键唯一性与事件时间完整性')
const samplePrepDescription = computed(() => serviceMode.value === 'online'
  ? '在线批量调用模板准备：按本产品接口出参定义样本表字段，配置字段命名校验（字段名/类型/必填）与数据结果校验（加密、格式、非空），校验通过后用于在线批量调用服务。'
  : '离线回溯模板准备：按回溯样本表准备，配置主键与事件时间等字段命名校验，以及唯一性、非空等数据结果校验，校验通过后用于离线回溯落库。')
const openSampleTemplate = (template: any) => {
  currentSampleTemplate.value = template
  sampleTemplateVisible.value = true
}
const getRuleTypeName = (type: string) => {
  const map: Record<string, string> = {
    regex: '正则表达式',
    range: '数值范围',
    enum: '枚举值',
    not_null: '非空检查',
    is_encrypted: '是否加密',
    is_unique: '是否唯一'
  }
  return map[type] || type
}

// ===== 效果评估 =====
const evalSelectedSuppliers = ref<string[]>([])
const evalMonthStart = ref('')
const evalMonthEnd = ref('')
const evaluationData = ref<any>({})

const evalSuppliers = computed(() => evaluationData.value.suppliers || [])
const evalMonths = computed(() => evaluationData.value.months || [])

// 选中区间内的月份
const evalSelectedMonths = computed(() => {
  const months = evalMonths.value
  if (!evalMonthStart.value || !evalMonthEnd.value) return months.slice(-1)
  const si = months.indexOf(evalMonthStart.value)
  const ei = months.indexOf(evalMonthEnd.value)
  if (si === -1 || ei === -1) return months.slice(-1)
  return months.slice(Math.min(si, ei), Math.max(si, ei) + 1)
})

// 当前生效的供应商（默认取第一个）
const activeSuppliers = computed(() =>
  evalSelectedSuppliers.value.length > 0
    ? evalSelectedSuppliers.value
    : (evalSuppliers.value.length > 0 ? [evalSuppliers.value[0]] : [])
)

// 全选供应商
const evalAllSuppliers = computed({
  get: () => evalSuppliers.value.length > 0 && evalSelectedSuppliers.value.length === evalSuppliers.value.length,
  set: (val: boolean) => { evalSelectedSuppliers.value = val ? [...evalSuppliers.value] : [] }
})

// 样本指标定义
const sampleMetricDefs = [
  { key: 'callCount', label: '调用人数', fmt: (v: number) => v.toLocaleString('zh-CN'), desc: '调用该外数的总客户数' },
  { key: 'goodCount', label: '好客户', fmt: (v: number) => v.toLocaleString('zh-CN'), desc: '好客户数量' },
  { key: 'badCount', label: '坏客户', fmt: (v: number) => v.toLocaleString('zh-CN'), desc: '坏客户数量' },
  { key: 'grayCount', label: '灰客户', fmt: (v: number) => v.toLocaleString('zh-CN'), desc: '灰度/不确定客户数量' },
  { key: 'badRate', label: '坏占比', fmt: (v: number) => `${v.toFixed(2)}%`, desc: '坏客户/总调用人数' },
  { key: 'nullRate', label: '空值率', fmt: (v: number) => `${v.toFixed(2)}%`, desc: '外数返回空值占比' },
]

// 效果指标定义
const effectMetricDefs = [
  { key: 'psi', label: 'PSI', fmt: (v: number) => v.toFixed(4), desc: '群体稳定性指标，<0.1稳定，0.1-0.25轻微偏移，>0.25不稳定' },
  { key: 'ks', label: 'KS', fmt: (v: number) => v.toFixed(4), desc: '区分好坏客户能力，>0.3良好，>0.5很强' },
  { key: 'lift', label: 'LIFT', fmt: (v: number) => v.toFixed(2), desc: '相比随机选择，坏客户识别效率的提升倍数' },
]

// 样本值颜色
function sampleColor(key: string, v: number): string {
  if (key === 'badRate' && v > 15) return 'rgb(var(--red-6))'
  if (key === 'nullRate' && v > 5) return 'rgb(var(--orange-6))'
  return 'var(--color-text-1)'
}

// 效果值颜色
function effectColor(key: string, v: number): string {
  if (key === 'psi') { if (v > 0.25) return 'rgb(var(--red-6))'; if (v > 0.1) return 'rgb(var(--orange-6))'; return 'rgb(var(--green-6))' }
  if (key === 'ks') { if (v < 0.3) return 'rgb(var(--orange-6))'; if (v < 0.5) return 'rgb(var(--arcoblue-6))'; return 'rgb(var(--green-6))' }
  if (key === 'lift') { if (v < 1.5) return 'rgb(var(--orange-6))'; if (v < 3) return 'rgb(var(--arcoblue-6))'; return 'rgb(var(--green-6))' }
  return 'var(--color-text-1)'
}

// 构建 render 函数
function makeSampleRender(sp: string, m: string) {
  return ({ record }: any) => {
    const raw = record[`${sp}__${m}`]
    if (raw == null) return '—'
    const def = sampleMetricDefs.find(d => d.key === record.metricKey)
    return h('span', { style: { color: sampleColor(record.metricKey, raw), fontWeight: 600 } }, def ? def.fmt(raw) : String(raw))
  }
}
function makeEffectRender(sp: string, m: string) {
  return ({ record }: any) => {
    const raw = record[`${sp}__${m}`]
    if (raw == null) return '—'
    const def = effectMetricDefs.find(d => d.key === record.metricKey)
    return h('span', { style: { color: effectColor(record.metricKey, raw), fontWeight: 600 } }, def ? def.fmt(raw) : String(raw))
  }
}

// 样本表格列（动态，供应商多月时分组表头）
const evalSampleColumns = computed(() => {
  const suppliers = activeSuppliers.value
  const months = evalSelectedMonths.value
  const cols: any[] = [{ title: '指标', dataIndex: 'metric', width: 100, fixed: 'left', render: ({ record }: any) => h('span', { title: record.metricDesc || '' }, record.metric) }]
  for (const sp of suppliers) {
    if (months.length <= 1) {
      const m = months[0] || ''
      cols.push({ title: sp, dataIndex: `${sp}__${m}`, width: 130, align: 'center', render: makeSampleRender(sp, m) })
    } else {
      cols.push({ title: sp, children: months.map((m: string) => ({ title: m, dataIndex: `${sp}__${m}`, width: 100, align: 'center', render: makeSampleRender(sp, m) })) })
    }
  }
  return cols
})

// 样本表格数据
const evalSampleTableData = computed(() => {
  const data = evaluationData.value
  if (!data.sampleData) return []
  const suppliers = activeSuppliers.value
  const months = evalSelectedMonths.value
  return sampleMetricDefs.map(def => {
    const row: any = { metric: def.label, metricKey: def.key, metricDesc: def.desc }
    for (const sp of suppliers) for (const m of months) {
      const s = data.sampleData[sp]?.[m]
      row[`${sp}__${m}`] = s ? s[def.key] : null
    }
    return row
  })
})

// 效果表格列
const evalEffectColumns = computed(() => {
  const suppliers = activeSuppliers.value
  const months = evalSelectedMonths.value
  const cols: any[] = [{ title: '指标', dataIndex: 'metric', width: 100, fixed: 'left', render: ({ record }: any) => h('span', { title: record.metricDesc || '' }, record.metric) }]
  for (const sp of suppliers) {
    if (months.length <= 1) {
      const m = months[0] || ''
      cols.push({ title: sp, dataIndex: `${sp}__${m}`, width: 130, align: 'center', render: makeEffectRender(sp, m) })
    } else {
      cols.push({ title: sp, children: months.map((m: string) => ({ title: m, dataIndex: `${sp}__${m}`, width: 100, align: 'center', render: makeEffectRender(sp, m) })) })
    }
  }
  return cols
})

// 效果表格数据
const evalEffectTableData = computed(() => {
  const data = evaluationData.value
  if (!data.effectData) return []
  const suppliers = activeSuppliers.value
  const months = evalSelectedMonths.value
  return effectMetricDefs.map(def => {
    const row: any = { metric: def.label, metricKey: def.key, metricDesc: def.desc }
    for (const sp of suppliers) for (const m of months) {
      const e = data.effectData[sp]?.[m]
      row[`${sp}__${m}`] = e ? e[def.key] : null
    }
    return row
  })
})

// 互斥限制：多供应商时强制单月，多月时强制单供应商
watch(evalSelectedSuppliers, (suppliers) => {
  if (suppliers.length > 1 && evalMonthStart.value && evalMonthEnd.value && evalMonthStart.value !== evalMonthEnd.value) {
    evalMonthEnd.value = evalMonthStart.value
  }
})
watch([evalMonthStart, evalMonthEnd], () => {
  if (evalMonthStart.value && evalMonthEnd.value && evalMonthStart.value !== evalMonthEnd.value && evalSelectedSuppliers.value.length > 1) {
    evalSelectedSuppliers.value = [evalSelectedSuppliers.value[0]]
  }
})

/**
 * 头部通用字段：全部取自产品主数据（唯一事实源），缺值就置空，不再由页面猜值。
 * 拆成函数是为了把「字段映射」与「加载流程」两件事分开（loadDetail 本身还要拉多个数据源）。
 */
const buildHeaderCore = (base: ArchiveProduct, tech: ReturnType<typeof techProfileOf>) => ({
  id: base.id,
  name: base.name,
  code: base.code,
  supplier: base.supplier,
  // 两轴口径：合作机构＝持牌征信机构四档，供应商＝实际供数/接入厂商（口径见 mock/orgDictionaries.ts）
  cooperationOrg: base.cooperationOrg || cooperationOrgOfProduct(base.id),
  // 外数类型直接取主数据，不再按 id 奇偶猜（猜出来的类型与列表、落库向导对不上）
  externalDataType: base.externalDataType || '在线实时调用',
  productCategory: PRODUCT_CATEGORY_LABEL[base.productCategory || ''] || '—',
  dataType: base.dataType || '',
  dataCategory: base.dataCategory || '',
  archiveStatus: base.archiveStatus,
  externalStatus: base.externalStatus,
  interfaceNo: base.interfaceNo || '',
  archiveOwner: base.archiveOwner || '',
  dataManager: base.dataManager || '',
  createdAt: base.createdAt,
  onlineTime: base.onlineTime || '',
  interfaceTag: base.interfaceNo ? '主接口' : '待补充',
  description: base.description || tech.description,
  tags: Array.isArray(base.tags) ? base.tags : ['外数', '风控'],
  price: base.unitPrice || 0,
  updateFrequency: tech.updateFrequency,
  dataSource: tech.dataSource,
  requestMethod: base.requestMethod || tech.requestMethod,
  apiUrl: base.apiUrl || tech.apiUrl,
  headers: 'Authorization, Content-Type',
  timeout: tech.timeoutSec,
  qpsLimit: tech.qpsLimit,
  // 落库表名只取主数据，不再编一个 dwd.external_table 顶上去
  targetTable: base.targetTable || '',
})

/** 头部类型专属字段：在线实时与离线/回溯各自一段 */
const buildHeaderTypeExtras = (base: ArchiveProduct, tech: ReturnType<typeof techProfileOf>) => ({
  // 在线实时独有
  testEnvUrl: 'https://test-api.provider.com/v1',
  prodEnvUrl: 'https://api.provider.com/v1',
  cacheTime: tech.cacheTimeSec,
  apiDescription: tech.description,
  // 离线/回溯型独有
  sampleTableName: base.sampleTable || '',
  interfaceName: base.interfaceName || '',
  offlineTaskName: tech.offlineTaskName || '',
})

const loadDetail = async () => {
  try {
    await store.fetchProducts()
    await store.fetchBurndown({ range: 'month', productId: dataId.value })
    await store.fetchLifecycleData({ productId: dataId.value })
    await store.fetchServices()
    const fromStore = store.productById(dataId.value) as ArchiveProduct | undefined
    if (!fromStore) {
      Message.error(`未找到编号为 ${dataId.value} 的外数档案，请返回列表重新进入`)
      header.value = { name: '档案不存在' }
      return
    }
    const base = fromStore
    const tech = techProfileOf(base)

    header.value = { ...buildHeaderCore(base, tech), ...buildHeaderTypeExtras(base, tech) }
    // 入参/出参均取产品主数据解析结果（人工维护过则以档案为准），与落库映射候选源同一事实
    inputParams.value = resolveInputParams(base)
    outputParams.value = resolveOutputParams(base)

    // Load Sample Templates
    sampleTemplates.value = [
      {
        id: '1',
        name: '在线批量标准模版',
        serviceType: '在线批量调用',
        serviceProduct: header.value.name,
        updateTime: '2023-10-25 10:00:00',
        fieldRules: [
          { name: 'request_id', type: 'STRING', required: true },
          { name: 'id_no', type: 'STRING', required: true },
          { name: 'mobile', type: 'STRING', required: true }
        ],
        dataRules: [
          { targetField: 'mobile', ruleType: 'is_encrypted', ruleValue: '' },
          { targetField: 'id_no', ruleType: 'is_encrypted', ruleValue: '' }
        ]
      },
      {
        id: '2',
        name: '离线回溯通用模版',
        serviceType: '外数离线回溯申请',
        serviceProduct: '全部',
        updateTime: '2023-10-20 15:30:00',
        fieldRules: [
          { name: 'primary_key', type: 'STRING', required: true },
          { name: 'event_time', type: 'DATETIME', required: true }
        ],
        dataRules: [
          { targetField: 'primary_key', ruleType: 'is_unique', ruleValue: '' },
          { targetField: 'event_time', ruleType: 'not_null', ruleValue: '' }
        ]
      }
    ]

    // Load Contracts：优先按合同显式关联的外数 ID 回看；存量合同无 ID 时再按两轴兜底
    await contractStore.fetchContractList()
    const contracts = contractStore.list.filter((c: any) => isContractOfProduct(
      c, String(base.id), String(header.value.cooperationOrg || ''), String(header.value.supplier || '')
    ))

    // 外数价格清单：从定价档案取基准价，按合同签约时间倒序派生历史签约价
    // 档案侧两轴 ≠ 定价侧主体（如百行档案的供应商是京东、朴道档案是字节），先按两轴反解签约主体
    const subject = subjectOfAxes(header.value.cooperationOrg, header.value.supplier)
    const pricingMap = await getActivePricingMap(subject || String(header.value.supplier || ''))
    priceList.value = buildExternalPriceEntries({
      productId: String(base.id),
      productCode: String(base.productCode || base.id),
      cooperationOrg: String(header.value.cooperationOrg || ''),
      supplier: String(header.value.supplier || ''),
      contracts,
      pricing: pricingMap[String(base.productCode || base.id)] || null,
    })
    if (base.unitPriceSource === 'manual') {
      activePriceKey.value = ''
      header.value.price = base.unitPrice || 0
    } else {
      const storedKey = getActivePriceKey(String(base.id))
      const stored = priceList.value.find((p) => p.key === storedKey)
      const fallback = priceList.value.find((p) => p.inEffect) || priceList.value[0]
      activePriceKey.value = stored?.key || fallback?.key || ''
      header.value.price = stored?.unitPrice ?? fallback?.unitPrice ?? base.unitPrice ?? 0
    }

    const frameworks = contracts.filter(c => c.contractType === 'framework')
    const supplements = contracts.filter(c => c.contractType === 'supplement')
    
    contractInfo.value.frameworkAgreements = frameworks.map(c => ({
      id: c.id,
      name: c.contractName,
      signDate: c.startDate.split('T')[0],
      amount: c.amount,
      freeQuota: c.productCount ? c.productCount * 1000 : 0, // Mock free quota logic
      validPeriod: `${c.startDate.split('T')[0]} ~ ${c.endDate.split('T')[0]}`,
      remark: '无',
      deductedAmount: c.writtenOffAmount || 0
    }))
    contractInfo.value.supplementaryAgreements = supplements.map(c => ({
      id: c.id,
      name: c.contractName,
      signDate: c.startDate.split('T')[0],
      freeQuota: c.productCount ? c.productCount * 500 : 0, // Mock free quota logic
      validPeriod: `${c.startDate.split('T')[0]} ~ ${c.endDate.split('T')[0]}`,
      remark: '无',
      deductedAmount: c.writtenOffAmount || 0
    }))
    contractInfo.value.totalSupplementAmount = supplements.reduce((sum, c) => sum + (c.amount || 0), 0)
    
    // Load Writeoffs
    const writeoffList = []
    const prefix = `${header.value.supplier}-`
    for (const [key, snapshot] of Object.entries(settlementFlowStore.writeoffByKey)) {
      if (key.startsWith(prefix)) {
        const month = key.replace(prefix, '')
        if (snapshot && snapshot.records) {
          for (const record of snapshot.records) {
            const contract = contracts.find(c => c.id === record.contractId)
            writeoffList.push({
              month,
              amount: record.amount,
              discountAmount: record.discountAmount || 0,
              remark: record.remark || '',
              contractName: contract ? contract.contractName : record.contractId
            })
          }
        }
      }
    }
    contractInfo.value.writeoffs = writeoffList.sort((a, b) => b.month.localeCompare(a.month))

    // 效果评估快照：供应商口径、月份窗口与指标派生都收在 buildEvaluationSnapshot 里
    evaluationData.value = buildEvaluationSnapshot(base)
    evalSelectedSuppliers.value = [evaluationData.value.suppliers[0]]
    evalMonthStart.value = evaluationData.value.months[0]
    evalMonthEnd.value = evaluationData.value.months[evaluationData.value.months.length - 1]
  } catch { Message.error('加载详情失败') }
}
onMounted(loadDetail)

/** 与列表页一致：按模式只写自己的字段，避免一次编辑覆盖其他分区数据 */
const saveEdit = async () => {
  const id = dataId.value
  const base = store.productById(id)
  if (!base) { Message.error('档案不存在，无法保存'); return }
  const pick = (arr: InterfaceParam[]) => arr
    .map((x) => ({ name: String(x.name || '').trim(), type: x.type, required: x.required, description: x.description, isElement: x.isElement }))
    .filter((x) => x.name)

  if (editMode.value === 'basic') {
    const name = editForm.value.name.trim()
    if (!name) { Message.warning('请填写数源名称'); return }
    if (!editForm.value.cooperationOrg) { Message.warning('请选择合作机构'); return }
    if (!editForm.value.supplier) { Message.warning('请选择或输入供应商'); return }
    if (!editForm.value.externalDataType) { Message.warning('请选择调用方式'); return }
    if (!editForm.value.dataType) { Message.warning('请选择数源种类'); return }
    const description = editForm.value.description.trim()
    const unitPriceChanged = Number(editForm.value.unitPrice) !== initialEditUnitPrice.value
    savingEdit.value = true
    try {
      const payload: any = {
        id,
        name,
        cooperationOrg: editForm.value.cooperationOrg,
        supplier: editForm.value.supplier,
        externalDataType: editForm.value.externalDataType || undefined,
        dataManager: editForm.value.dataManager.trim(),
        dataType: editForm.value.dataType.trim(),
        dataCategory: editForm.value.dataCategory.trim(),
        // 描述为唯一文本入口，同步写 usageScene 兼容列表筛选/导出
        description,
        usageScene: description,
        tags: editForm.value.tags.map((t) => t.trim()).filter(Boolean),
      }
      if (unitPriceChanged) {
        payload.unitPrice = Number(editForm.value.unitPrice)
        payload.unitPriceSource = 'manual'
      }
      await store.saveProduct(payload, '详情页编辑基本信息')
      if (base.externalStatus !== editForm.value.externalStatus) {
        await store.transitionExternalStatus(id, editForm.value.externalStatus, '详情页编辑基本信息时变更外数状态')
      }
      editVisible.value = false
      Message.success('基本信息已保存')
      await loadDetail()
    } catch (e: any) {
      Message.error(e?.message || '保存失败')
    } finally {
      savingEdit.value = false
    }
    return
  }

  if (editMode.value === 'interface') {
    const inputParams = pick(editForm.value.inputParams)
    const outputParams = pick(editForm.value.outputParams)
    // 出参是落库字段映射的候选源（R53），清空它会让映射页签无从生成
    if (!outputParams.length) { Message.warning('产品出参至少保留一个字段'); return }
    savingEdit.value = true
    try {
      await store.saveProduct({
        id,
        interfaceNo: editForm.value.interfaceNo.trim(),
        // apiUrl 供详情页展示，interfaceName 作为「接口信息已配置」的持久标记供状态推导读取
        apiUrl: editForm.value.apiUrl.trim() || undefined,
        interfaceName: editForm.value.apiUrl.trim() || undefined,
        requestMethod: editForm.value.requestMethod,
        inputParams,
        outputParams,
      }, '详情页编辑接口信息')
      await store.syncTechProfileStatus(id, '详情页编辑接口信息后校正技术档案齐备度')
      editVisible.value = false
      Message.success('接口信息已保存')
      await loadDetail()
    } catch (e: any) {
      Message.error(e?.message || '保存失败')
    } finally {
      savingEdit.value = false
    }
    return
  }

  // storage：落库要求按编辑后的调用方式判定，避免改成离线型后仍按旧值放行
  if (isPersistedType(editForm.value.externalDataType) && !editForm.value.targetTable.trim()) {
    Message.warning('批量/回溯型产品必须配置数据表'); return
  }
  savingEdit.value = true
  try {
    await store.saveProduct({
      id,
      targetTable: fullTargetTable.value,
      wideTableDatabase: editForm.value.wideTableDatabase.trim(),
      wideTableName: editForm.value.wideTableName.trim(),
      wideTableUrl: fullWideTable.value || undefined,
    }, '详情页编辑数据存储与血缘')
    await store.syncTechProfileStatus(id, '详情页编辑数据存储与血缘后校正技术档案齐备度')
    editVisible.value = false
    Message.success('数据存储与血缘已保存')
    await loadDetail()
  } catch (e: any) {
    Message.error(e?.message || '保存失败')
  } finally {
    savingEdit.value = false
  }
}
</script>

<style scoped>
.archive-detail { padding: 24px; min-height: calc(100vh - 64px); background-color: var(--color-fill-2); }
.breadcrumb { margin-bottom: 16px; }
.sample-mode-bar {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 10px 14px;
  margin-bottom: 16px;
  flex-wrap: wrap;
  background-color: var(--color-fill-1);
  border: 1px solid var(--color-border-2);
  border-radius: 6px;
}
.sample-mode-tip { font-size: 12px; color: var(--color-text-3); }

/* 头部样式优化 */
.page-header { background: #fff; padding: 20px 24px; border-radius: 8px; margin-bottom: 16px; box-shadow: 0 2px 5px rgba(0,0,0,0.02); }
.header-content { display: flex; justify-content: space-between; align-items: flex-start; }
.title-section { flex: 1; margin-right: 24px; }
.title-wrapper { display: flex; align-items: center; margin-bottom: 16px; }
.title { margin: 0; font-size: 20px; font-weight: 600; color: var(--color-text-1); line-height: 1.4; }
.header-info { margin-top: 8px; }
.description-text { color: var(--color-text-2); display: inline-block; max-width: 100%; white-space: normal; line-height: 1.5; }

.actions { flex-shrink: 0; }

/* 内容区样式优化 */
.detail-content { background: #fff; border-radius: 8px; padding: 20px 24px; min-height: 500px; box-shadow: 0 2px 5px rgba(0,0,0,0.02); }
.detail-tabs :deep(.arco-tabs-nav-tab) { justify-content: flex-start; }
.detail-card { margin-bottom: 16px; border-radius: 8px; border: 1px solid var(--color-border-2); }
.detail-card:last-child { margin-bottom: 0; }
.detail-card :deep(.arco-card-header) { border-bottom: 1px solid var(--color-border-1); padding: 12px 16px; background-color: var(--color-fill-1); border-top-left-radius: 8px; border-top-right-radius: 8px; }
.detail-card :deep(.arco-card-header-title) { font-size: 15px; font-weight: 600; color: var(--color-text-1); }
.detail-card :deep(.arco-card-body) { padding: 20px 16px; }

/* 描述列表基础间距 */
:deep(.arco-descriptions-item-label-inline) { color: var(--color-text-3); font-weight: 400; }
:deep(.arco-descriptions-item-value-inline) { color: var(--color-text-1); }

/* 效果评估 */
.eval-filter-bar { display: flex; align-items: center; }
</style>
