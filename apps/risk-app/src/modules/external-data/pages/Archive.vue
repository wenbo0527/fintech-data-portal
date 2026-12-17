<template>
  <div class="external-data-archive">
    <div class="page-header">
      <div class="header-content">
        <div class="header-info">
          <h2>外数档案管理</h2>
          <p class="page-description">外部数据的生命周期档案管理，统一管理数据产品、接口信息和供应商信息</p>
        </div>
      <div class="header-actions">
        <a-space>
          <a-button type="primary" @click="openCreate">注册外数</a-button>
        </a-space>
      </div>
      </div>
    </div>

    <a-card class="toolbar" :bordered="true" style="margin-top: 12px">
      <a-form :model="filters" layout="inline">
        <a-form-item label="快速档案状态">
          <a-radio-group v-model="filters.statusQuick">
            <a-radio value="">全部</a-radio>
            <a-radio v-for="s in archiveStatusOptions" :key="s.value" :value="s.value">{{ s.label }}</a-radio>
          </a-radio-group>
        </a-form-item>
        <a-form-item field="suppliers" label="供应商">
          <a-select v-model="filters.suppliers" multiple allow-clear placeholder="选择供应商" style="width: 260px">
            <a-option v-for="s in supplierOptions" :key="s" :value="s">{{ s }}</a-option>
          </a-select>
        </a-form-item>
        <a-form-item field="archiveStatus" label="档案状态">
          <a-select v-model="filters.archiveStatus" allow-clear placeholder="选择档案状态" style="width: 180px">
            <a-option v-for="s in archiveStatusOptions" :key="s.value" :value="s.value">{{ s.label }}</a-option>
          </a-select>
        </a-form-item>
        <a-form-item field="externalStatus" label="外数状态">
          <a-select v-model="filters.externalStatus" allow-clear placeholder="选择外数状态" style="width: 160px">
            <a-option v-for="s in externalStatusOptions" :key="s.value" :value="s.value">{{ s.label }}</a-option>
          </a-select>
        </a-form-item>
        <a-form-item field="dataType" label="数源种类">
          <a-select v-model="filters.dataType" allow-clear placeholder="全部" style="width: 130px" @change="onFilterDataTypeChange">
            <a-option v-for="t in DATA_SOURCE_TYPES" :key="t" :value="t">{{ t }}</a-option>
          </a-select>
        </a-form-item>
        <a-form-item field="dataCategory" label="数源分类">
          <a-select v-model="filters.dataCategory" allow-clear placeholder="全部" style="width: 150px" :disabled="!filters.dataType">
            <a-option v-for="c in dataSourceCategoriesOf(filters.dataType)" :key="c" :value="c">{{ c }}</a-option>
          </a-select>
        </a-form-item>
        <a-form-item field="keyword" label="关键词">
          <a-input v-model="filters.keyword" allow-clear placeholder="名称/编码" style="width: 200px" />
        </a-form-item>
        <a-form-item>
          <a-button type="primary" @click="applyFilter">查询</a-button>
          <a-button style="margin-left: 8px" @click="resetFilter">重置</a-button>
        </a-form-item>
        <a-form-item style="margin-left: auto">
          <a-space>
            <a-button @click="refreshProducts">刷新</a-button>
            <a-button type="outline" @click="exportList">导出列表</a-button>
          </a-space>
        </a-form-item>
      </a-form>
    </a-card>

    <a-card title="档案列表" :bordered="true" :loading="loading">
      <a-table :data="displayedList" row-key="id" :pagination="pagination" @page-change="onPageChange">
        <template #columns>
          <a-table-column title="产品名称" :width="220">
            <template #cell="{ record }">
              <a-button type="text" @click="goDetailPage(record)">{{ record.name }}</a-button>
            </template>
          </a-table-column>
          <a-table-column title="合作机构" :width="120">
            <!-- 2026-11-03 两轴口径：合作机构是闭集四档（百行 / 朴道 / 钱塘 / 其他），不再是十二家工商全称 -->
            <template #cell="{ record }">{{ record.cooperationOrg || '—' }}</template>
          </a-table-column>
          <a-table-column title="供应商" data-index="supplier" :width="160" />
          <a-table-column title="接口号" :width="140">
            <!-- R10：先签协议后引入的档案接口号为空，按文档口径显示「待补充」而非「—」 -->
            <template #cell="{ record }">{{ record.interfaceNo || '待补充' }}</template>
          </a-table-column>
          <a-table-column title="外数状态" :width="120">
            <template #cell="{ record }"><a-tag :color="externalStatusColor(record.externalStatus)">{{ externalStatusLabel(record.externalStatus) }}</a-tag></template>
          </a-table-column>
          <a-table-column title="档案状态" :width="150">
            <template #cell="{ record }"><a-tag :color="archiveStatusColor(record.archiveStatus)">{{ archiveStatusLabel(record.archiveStatus) }}</a-tag></template>
          </a-table-column>
          <a-table-column title="接入时间" :width="180">
            <template #cell="{ record }">{{ formatDate(record.createdAt) }}</template>
          </a-table-column>
          <a-table-column title="数源种类" :width="100">
            <template #cell="{ record }">{{ record.dataType || '—' }}</template>
          </a-table-column>
          <a-table-column title="数源分类" :width="120">
            <template #cell="{ record }">{{ record.dataCategory || '—' }}</template>
          </a-table-column>
          <a-table-column title="标签" :width="200">
            <template #cell="{ record }">
              <a-space wrap>
                <a-tag v-for="t in (record.tags||[])" :key="t">{{ t }}</a-tag>
              </a-space>
            </template>
          </a-table-column>
          <a-table-column title="评估得分" :width="120">
            <template #cell="{ record }">{{ record.evaluationScore ?? '—' }}</template>
          </a-table-column>
          <a-table-column title="监控状态" :width="120">
            <template #cell="{ record }">{{ record.monitorStatus ?? '—' }}</template>
          </a-table-column>
          <a-table-column title="操作" :width="200" fixed="right">
            <template #cell="{ record }">
              <a-space>
                <a-button size="small" type="text" @click="goDetailPage(record)">查看档案</a-button>
                <a-dropdown @select="(key: any) => openEdit(record, key as EditMode)">
                  <a-button size="small" type="text">编辑 <IconDown /></a-button>
                  <template #content>
                    <a-doption value="basic">编辑基本信息</a-doption>
                    <a-doption value="interface">编辑接口信息</a-doption>
                    <a-doption value="storage">编辑数据存储与血缘</a-doption>
                  </template>
                </a-dropdown>
              </a-space>
            </template>
          </a-table-column>
        </template>
        <template #empty><a-empty description="没有符合条件的外数档案" /></template>
      </a-table>
  </a-card>

    <!-- 注册外数抽屉：基本信息 + 可折叠的接口信息 / 数据存储与血缘 -->
    <a-drawer
      v-model:visible="editVisible"
      title="注册外数"
      :width="720"
      :footer="false"
      :mask-closable="false"
    >
      <a-form :model="editForm" layout="vertical">
        <a-row :gutter="16">
          <a-col :span="12">
            <a-form-item field="name" label="数源名称" required>
              <a-input v-model="editForm.name" placeholder="请输入数源名称" />
            </a-form-item>
          </a-col>
          <a-col :span="12">
            <a-form-item field="cooperationOrg" label="合作机构" required>
              <a-select v-model="editForm.cooperationOrg" allow-clear allow-search placeholder="请选择合作机构" :options="creditAgencyOptions" />
            </a-form-item>
          </a-col>
          <a-col :span="12">
            <a-form-item field="supplier" label="供应商" required>
              <a-select v-model="editForm.supplier" allow-clear allow-create allow-search placeholder="请选择或输入供应商">
                <a-option v-for="s in supplierDictOptions" :key="s" :value="s">{{ s }}</a-option>
              </a-select>
            </a-form-item>
          </a-col>
          <a-col :span="12">
            <a-form-item field="externalDataType" label="调用方式" required>
              <a-select v-model="editForm.externalDataType" placeholder="请选择调用方式">
                <a-option v-for="t in EXTERNAL_DATA_TYPES" :key="t" :value="t">{{ t }}</a-option>
              </a-select>
            </a-form-item>
          </a-col>
          <a-col :span="12">
            <a-form-item field="dataType" label="数源种类" required>
              <a-select v-model="editForm.dataType" placeholder="请选择数源种类" @change="onEditDataTypeChange">
                <a-option v-for="t in DATA_SOURCE_TYPES" :key="t" :value="t">{{ t }}</a-option>
              </a-select>
            </a-form-item>
          </a-col>
          <a-col :span="12">
            <a-form-item field="dataCategory" label="数源分类">
              <a-select v-model="editForm.dataCategory" placeholder="请选择数源分类" :disabled="!editForm.dataType">
                <a-option v-for="c in dataSourceCategoriesOf(editForm.dataType)" :key="c" :value="c">{{ c }}</a-option>
              </a-select>
            </a-form-item>
          </a-col>
          <a-col :span="24">
            <a-form-item field="tags" label="标签">
              <a-select v-model="editForm.tags" multiple allow-create placeholder="选择或输入标签（回车自定义）" :options="tagOptions" style="width: 100%" />
            </a-form-item>
          </a-col>
          <a-col :span="24">
            <a-form-item field="usageScene" label="描述">
              <a-textarea v-model="editForm.usageScene" placeholder="请补充该数源的描述与用途（选填）" :auto-size="{ minRows: 2, maxRows: 4 }" />
            </a-form-item>
          </a-col>
        </a-row>

        <a-collapse v-model:active-key="registerActiveKeys" style="margin-top: 8px">
          <a-collapse-item key="interface" header="接口信息（选填 · 选择接口编号自动带出）">
            <a-row :gutter="16">
              <a-col :span="8">
                <a-form-item field="interfaceNo" label="接口编号">
                  <a-select
                    v-model="editForm.interfaceNo"
                    placeholder="选择接口编号自动带出"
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
                  <a-select v-model="editForm.apiUrl" placeholder="随接口编号自动带出，带出后只读" allow-create allow-search :disabled="interfaceLocked">
                    <a-option value="https://api.provider.com/v1/query">https://api.provider.com/v1/query (默认查询)</a-option>
                    <a-option value="https://api.provider.com/v2/auth">https://api.provider.com/v2/auth (身份核验)</a-option>
                    <a-option value="https://api.provider.com/v1/batch">https://api.provider.com/v1/batch (批量接口)</a-option>
                  </a-select>
                </a-form-item>
              </a-col>
              <a-col :span="8">
                <a-form-item field="requestMethod" label="请求方式">
                  <a-select v-model="editForm.requestMethod" placeholder="随接口编号自动带出" :disabled="interfaceLocked">
                    <a-option value="GET">GET</a-option>
                    <a-option value="POST">POST</a-option>
                  </a-select>
                </a-form-item>
              </a-col>
            </a-row>

            <div style="margin-bottom: 16px;">
              <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                <span><strong>入参定义</strong><a-tag v-if="interfaceLocked" color="gray" size="small" style="margin-left: 8px;">接口带出 · 只读</a-tag></span>
                <a-button v-if="!interfaceLocked" type="outline" size="small" @click="addInputParam">添加参数</a-button>
              </div>
              <a-table :data="editForm.inputParams" :pagination="false" size="small">
                <template #columns>
                  <a-table-column title="参数名">
                    <template #cell="{ record }"><a-input v-if="!interfaceLocked" v-model="record.name" size="small" /><span v-else>{{ record.name }}</span></template>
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
                    <template #cell="{ record }"><a-switch v-if="!interfaceLocked" v-model="record.required" size="small" /><span v-else>{{ record.required ? '是' : '否' }}</span></template>
                  </a-table-column>
                  <a-table-column title="是否为要素">
                    <template #cell="{ record }"><a-switch v-if="!interfaceLocked" v-model="record.isElement" size="small" /><span v-else>{{ record.isElement ? '是' : '否' }}</span></template>
                  </a-table-column>
                  <a-table-column v-if="!interfaceLocked" title="操作" :width="80">
                    <template #cell="{ rowIndex }"><a-button type="text" status="danger" size="small" @click="removeInputParam(rowIndex)">删除</a-button></template>
                  </a-table-column>
                </template>
              </a-table>
            </div>

            <div style="margin-bottom: 8px;">
              <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                <span><strong>出参定义</strong><a-tag v-if="interfaceLocked" color="gray" size="small" style="margin-left: 8px;">接口带出 · 只读</a-tag></span>
                <a-button v-if="!interfaceLocked" type="outline" size="small" @click="addOutputParam">添加参数</a-button>
              </div>
              <a-table :data="editForm.outputParams" :pagination="false" size="small">
                <template #columns>
                  <a-table-column title="参数名">
                    <template #cell="{ record }"><a-input v-if="!interfaceLocked" v-model="record.name" size="small" /><span v-else>{{ record.name }}</span></template>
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
                    <template #cell="{ record }"><a-input v-if="!interfaceLocked" v-model="record.description" size="small" /><span v-else>{{ record.description || '—' }}</span></template>
                  </a-table-column>
                  <a-table-column v-if="!interfaceLocked" title="操作" :width="80">
                    <template #cell="{ rowIndex }"><a-button type="text" status="danger" size="small" @click="removeOutputParam(rowIndex)">删除</a-button></template>
                  </a-table-column>
                </template>
              </a-table>
            </div>
          </a-collapse-item>

          <a-collapse-item key="storage" header="数据存储与血缘（选填）">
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
                <a-form-item field="targetTable" label="数据表">
                  <a-select v-model="editForm.targetTable" allow-search allow-create placeholder="搜索或输入表名">
                    <a-option v-for="t in tableOptions" :key="t.value" :value="t.value">{{ t.label }}</a-option>
                  </a-select>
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
          </a-collapse-item>
        </a-collapse>

        <div style="text-align: right; margin-top: 24px; padding-top: 16px; border-top: 1px solid var(--color-neutral-3);">
          <a-space>
            <a-button @click="editVisible = false">取消</a-button>
            <a-button type="primary" :loading="saving" @click="saveCreate">确认注册</a-button>
          </a-space>
        </div>
      </a-form>
    </a-drawer>

    <!-- 编辑抽屉：基本信息 / 接口信息 / 数据存储与血缘 -->
    <a-drawer
      v-model:visible="editDrawerVisible"
      :title="editDrawerTitle"
      :width="820"
      :footer="false"
      :mask-closable="false"
    >
      <div class="register-status-bar">
        <span class="register-status-label">档案状态（按技术档案齐备度推导，不可手选）</span>
        <a-tag :color="derivedStatusMeta.color" class="register-status-tag">{{ derivedStatusMeta.label }}</a-tag>
        <span class="register-status-tip">{{ derivedStatusTip }}</span>
      </div>

      <a-form :model="editForm" layout="vertical">
        <!-- 编辑基本信息 -->
        <template v-if="editMode === 'basic'">
          <a-row :gutter="16">
            <a-col :span="12">
              <a-form-item field="name" label="数源名称" required>
                <a-input v-model="editForm.name" placeholder="请输入数源名称" />
              </a-form-item>
            </a-col>
            <a-col :span="12">
              <a-form-item field="cooperationOrg" label="合作机构" required>
                <a-select v-model="editForm.cooperationOrg" allow-clear allow-search placeholder="请选择合作机构" :options="creditAgencyOptions" />
              </a-form-item>
            </a-col>
            <a-col :span="12">
              <a-form-item field="supplier" label="供应商" required>
                <a-select v-model="editForm.supplier" allow-clear allow-create allow-search placeholder="请选择或输入供应商">
                  <a-option v-for="s in supplierDictOptions" :key="s" :value="s">{{ s }}</a-option>
                </a-select>
              </a-form-item>
            </a-col>
            <a-col :span="12">
              <a-form-item field="externalDataType" label="调用方式" required>
                <a-select v-model="editForm.externalDataType" placeholder="请选择调用方式">
                  <a-option v-for="t in EXTERNAL_DATA_TYPES" :key="t" :value="t">{{ t }}</a-option>
                </a-select>
              </a-form-item>
            </a-col>
            <a-col :span="12">
              <a-form-item field="externalStatus" label="外数状态">
                <a-select v-model="editForm.externalStatus" placeholder="请选择外数状态">
                  <a-option v-for="s in externalStatusOptions" :key="s.value" :value="s.value">{{ s.label }}</a-option>
                </a-select>
              </a-form-item>
            </a-col>
            <a-col :span="12">
              <a-form-item field="dataType" label="数源种类" required>
                <a-select v-model="editForm.dataType" placeholder="请选择数源种类" @change="onEditDataTypeChange">
                  <a-option v-for="t in DATA_SOURCE_TYPES" :key="t" :value="t">{{ t }}</a-option>
                </a-select>
              </a-form-item>
            </a-col>
            <a-col :span="12">
              <a-form-item field="dataCategory" label="数源分类">
                <a-select v-model="editForm.dataCategory" placeholder="请选择数源分类" :disabled="!editForm.dataType">
                  <a-option v-for="c in dataSourceCategoriesOf(editForm.dataType)" :key="c" :value="c">{{ c }}</a-option>
                </a-select>
              </a-form-item>
            </a-col>
            <a-col :span="24">
              <a-form-item field="tags" label="标签">
                <a-select v-model="editForm.tags" multiple allow-create placeholder="选择或输入标签（回车自定义）" :options="tagOptions" style="width: 100%" />
              </a-form-item>
            </a-col>
            <a-col :span="24">
              <a-form-item field="usageScene" label="描述">
                <a-textarea v-model="editForm.usageScene" placeholder="请补充该数源的描述与用途（选填）" :auto-size="{ minRows: 2, maxRows: 4 }" />
              </a-form-item>
            </a-col>
          </a-row>
        </template>

        <!-- 编辑接口信息 -->
        <template v-if="editMode === 'interface'">
          <a-row :gutter="16">
            <a-col :span="8">
              <a-form-item field="interfaceNo" label="接口号">
                <a-select
                  v-model="editForm.interfaceNo"
                  placeholder="选择接口号自动带出接口信息"
                  allow-clear
                  allow-create
                  allow-search
                  :options="interfaceNoOptions"
                  @change="applyInterfaceProfile"
                />
                <template #extra>
                  <div style="font-size: 12px; color: var(--color-text-3); margin-top: 4px;">
                    选择接口号后自动带出接口地址、请求方式与入出参，带出后只读不可修改；如需调整请先到接口档案变更
                  </div>
                </template>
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
                <a-select v-model="editForm.requestMethod" placeholder="请选择请求方式" :disabled="interfaceLocked">
                  <a-option value="GET">GET</a-option>
                  <a-option value="POST">POST</a-option>
                </a-select>
              </a-form-item>
            </a-col>
          </a-row>

          <div style="margin-bottom: 16px;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
              <span><strong>入参定义</strong><a-tag v-if="interfaceLocked" color="gray" size="small" style="margin-left: 8px;">接口带出 · 只读</a-tag></span>
              <a-button v-if="!interfaceLocked" type="outline" size="small" @click="addInputParam">添加参数</a-button>
            </div>
            <a-table :data="editForm.inputParams" :pagination="false" size="small">
              <template #columns>
                <a-table-column title="参数名">
                  <template #cell="{ record }"><a-input v-if="!interfaceLocked" v-model="record.name" size="small" /><span v-else>{{ record.name }}</span></template>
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
                  <template #cell="{ record }"><a-switch v-if="!interfaceLocked" v-model="record.required" size="small" /><span v-else>{{ record.required ? '是' : '否' }}</span></template>
                </a-table-column>
                <a-table-column title="是否为要素">
                  <template #cell="{ record }"><a-switch v-if="!interfaceLocked" v-model="record.isElement" size="small" /><span v-else>{{ record.isElement ? '是' : '否' }}</span></template>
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
                  <template #cell="{ record }"><a-input v-if="!interfaceLocked" v-model="record.name" size="small" /><span v-else>{{ record.name }}</span></template>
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
                  <template #cell="{ record }"><a-input v-if="!interfaceLocked" v-model="record.description" size="small" /><span v-else>{{ record.description || '—' }}</span></template>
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
              <a-form-item field="targetTable" label="数据表">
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
                <template #extra>
                  <div style="font-size: 12px; color: var(--color-text-3); margin-top: 4px;">
                    与数据标准表一致，按库名 + 表名登记，供下游取数与血缘追踪使用
                  </div>
                </template>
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
            <a-button @click="editDrawerVisible = false">取消</a-button>
            <a-button type="primary" :loading="saving" @click="saveEdit">保存</a-button>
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
  </div>
</template>

<script setup lang="ts">
import { reactive, onMounted, computed, ref, watch } from 'vue'
import { Message } from '@arco-design/web-vue'
import { useRouter } from 'vue-router'
import { useExternalDataStore } from '@/modules/external-data/stores'
import { IconDown, IconDownload } from '@arco-design/web-vue/es/icon'
import DateUtils from '@/utils/dateUtils'
import { buildDataCommunityUrl } from '@/utils/appLinks'
import { COOPERATION_ORG_OPTIONS, SUPPLIER_OPTIONS } from '../mock/orgDictionaries'
import {
  ARCHIVE_STATUS_META, ARCHIVE_STATUS_OPTIONS,
  EXTERNAL_STATUS_META, EXTERNAL_STATUS_OPTIONS,
  EXTERNAL_DATA_TYPES,
  DATA_SOURCE_TYPES, dataSourceCategoriesOf,
  type ArchiveStatus, type ExternalStatus, type ExternalDataType, type InterfaceParam,
} from '../mock/archiveProducts'
import { getStdTableColumns } from '../mock/stdTableSchema'
import { INTERFACE_PROFILES, getInterfaceProfile } from '../mock/interfaceProfiles'
import { hiveTablesMock } from '../mock/hiveTables'

const router = useRouter()
const store = useExternalDataStore()
const archiveId = ref(sessionStorage.getItem('archiveId') || 'ARCH-001')
const loading = ref(false)
const saving = ref(false)
/** 列表直接读 Store 的产品主数据（唯一事实源 mock/archiveProducts），不再在本页二次加工造值 */
const productsView = computed(() => store.products as any[])
/** 合作机构候选：闭集四档，按「朴道 / 百行 / 钱塘 / 其他」展示，取值与字典同源 */
const creditAgencyOptions = ['朴道', ...COOPERATION_ORG_OPTIONS.filter((n) => n !== '朴道')].map((n) => ({ label: n, value: n }))
/** 标签候选：推荐 / 汰换 / 观察等业务口径，允许回车自定义 */
const tagOptions = ['推荐', '汰换', '观察', '外数', '风控', '批量', '特殊'].map((t) => ({ label: t, value: t }))
/** 注册表单的供应商候选：走字典全集，不按存量数据反推（否则刚下线的厂商就选不到了） */
const supplierDictOptions = SUPPLIER_OPTIONS
/** 落库库候选：取自 Hive 表字典去重，默认 dw_dwd（用户口径） */
const databaseOptions = Array.from(new Set(hiveTablesMock.map((t) => t.database)))
/** 列表筛选用供应商：只取存量里真出现过的值，避免选了空结果 */
const supplierOptions = computed(() => Array.from(new Set(productsView.value.map((p: any) => p.supplier).filter(Boolean))))
/** 接口号候选：接口档案登记的编号 + 存量档案出现过的编号，选中后带出接口地址/请求方式/入出参 */
const interfaceNoOptions = computed(() => {
  const map = new Map<string, string>()
  INTERFACE_PROFILES.forEach((p) => map.set(p.interfaceNo, p.interfaceName))
  productsView.value.forEach((p: any) => {
    const no = String(p.interfaceNo || '').trim()
    if (no && !map.has(no)) map.set(no, '')
  })
  return Array.from(map.entries()).map(([value, name]) => ({ value, label: name ? `${value} · ${name}` : value }))
})
/** 档案状态选项：快速过滤条、档案状态下拉共用同一份枚举 */
const archiveStatusOptions = ARCHIVE_STATUS_OPTIONS.filter(o => o.value !== 'all').map(o => ({ value: o.value as string, label: o.label }))
/** 外数状态选项：外数状态下拉共用 */
const externalStatusOptions = EXTERNAL_STATUS_OPTIONS.filter(o => o.value !== 'all').map(o => ({ value: o.value as string, label: o.label }))
const filters = reactive<{ suppliers: string[]; archiveStatus?: string; externalStatus?: string; statusQuick?: string; dataType?: string; dataCategory?: string; keyword?: string }>({ suppliers: [], statusQuick: '' })
/** 数源种类切换后，原分类若不在新种类的级联候选中则清空，避免筛出空列表 */
const onFilterDataTypeChange = (type: string | number | undefined) => {
  const t = String(type || '')
  const category = String(filters.dataCategory || '')
  if (category && !dataSourceCategoriesOf(t).includes(category)) filters.dataCategory = undefined
}
/** R07：默认每页 20 条 */
const pagination = reactive({ total: 0, pageSize: 20, current: 1, showTotal: true })

/**
 * 过滤逻辑
 * 档案状态（快速状态 + 下拉）与外数状态作为独立条件参与过滤，互不覆盖。
 */
const displayedList = computed(() => productsView.value.filter((p: any) => {
  if (filters.statusQuick && p.archiveStatus !== filters.statusQuick) return false
  if (filters.archiveStatus && p.archiveStatus !== filters.archiveStatus) return false
  if (filters.externalStatus && p.externalStatus !== filters.externalStatus) return false
  if (filters.suppliers.length && !filters.suppliers.includes(p.supplier)) return false
  if (filters.dataType && p.dataType !== filters.dataType) return false
  if (filters.dataCategory && p.dataCategory !== filters.dataCategory) return false
  if (filters.keyword) {
    const k = filters.keyword.toLowerCase()
    const hit = [p.name, p.code, p.interfaceNo].some((v) => String(v || '').toLowerCase().includes(k))
    if (!hit) return false
  }
  return true
}))
/** 分页总数与过滤后的列表保持同一口径（R03/R07） */
watch(displayedList, (list) => { pagination.total = list.length }, { immediate: true })
const applyFilter = () => { pagination.current = 1 }
/** 重置需同时清掉快速状态与两个状态下拉，否则“已重置”但列表仍被过滤 */
const resetFilter = () => { filters.suppliers = []; filters.archiveStatus = undefined; filters.externalStatus = undefined; filters.statusQuick = ''; filters.dataType = undefined; filters.dataCategory = undefined; filters.keyword = undefined; pagination.current = 1 }
const onPageChange = (page: number) => { pagination.current = page }
const refreshProducts = async () => { loading.value = true; try { await store.fetchProducts() } catch { Message.error('刷新失败') } finally { loading.value = false } }

/**
 * R25 导出列表：导出当前过滤结果（而非全量），避开“导出的东西和看到的不一样”
 */
const exportList = () => {
  const rows = displayedList.value
  if (!rows.length) { Message.warning('当前没有可导出的档案'); return }
  const header = ['产品名称', '档案编号', '接口编号', '合作机构', '供应商', '外数状态', '档案状态', '接入时间', '数源种类', '数源分类', '评估得分']
  const cell = (v: unknown) => { const s = v === undefined || v === null ? '' : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s }
  const csv = [header.join(','), ...rows.map((p: any) => [p.name, p.code, p.interfaceNo || '待补充', p.cooperationOrg, p.supplier, externalStatusLabel(p.externalStatus), archiveStatusLabel(p.archiveStatus), formatDate(p.createdAt), p.dataType || '', p.dataCategory || '', p.evaluationScore ?? ''].map(cell).join(','))].join('\n')
  const url = URL.createObjectURL(new Blob([`\ufeff${csv}`], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = `外数档案_${new Date().toISOString().slice(0, 10)}.csv`
  a.click()
  URL.revokeObjectURL(url)
  Message.success(`已导出 ${rows.length} 条档案`)
}
onMounted(async () => { await store.fetchProducts(); sessionStorage.setItem('archiveId', archiveId.value); const q = router.currentRoute.value.query as any; const status = q?.status; const externalStatus = q?.externalStatus; const supplier = q?.supplier; if (status) { filters.archiveStatus = String(status); filters.statusQuick = String(status) } if (externalStatus) { filters.externalStatus = String(externalStatus) } if (supplier) { filters.suppliers = [String(supplier)] } if (status || externalStatus || supplier) applyFilter() })
const editVisible = ref(false)
/** 注册抽屉折叠面板：默认两项都收起 */
const registerActiveKeys = ref<string[]>([])
/** 编辑抽屉：三种独立编辑模式 */
type EditMode = 'basic' | 'interface' | 'storage'
const editDrawerVisible = ref(false)
const editMode = ref<EditMode>('basic')
const editingId = ref('')
const editDrawerTitle = computed(() => ({ basic: '编辑基本信息', interface: '编辑接口信息', storage: '编辑数据存储与血缘' })[editMode.value])

const editForm = reactive({ 
  name: '', cooperationOrg: '', supplier: '', archiveStatus: 'importing' as ArchiveStatus, externalStatus: 'importing' as ExternalStatus, apiUrl: '', requestMethod: 'POST', interfaceNo: '', externalDataType: '' as ExternalDataType | '',
  dataType: '', dataCategory: '',
  inputParams: [{ name: '', type: 'string', required: true, isElement: false }] as InterfaceParam[],
  outputParams: [{ name: '', type: 'string', description: '' }] as InterfaceParam[],
  targetDatabase: 'dw_dwd', targetTable: '',
  wideTableDatabase: 'dw_dwd', wideTableName: '', wideTableUrl: '',
  businessGoal: '', expectedBenefit: '', usageScene: '', billingMode: 'per_call', unitPrice: 0, billingCycle: 'month', currency: 'CNY', effectiveDate: '', expireDate: '', tags: [] as string[], businessImpact: '', alternativeSolution: '', businessRisk: '', remark: '' 
})
/** 数源种类切换后清空不属于新种类的数源分类（注册与编辑抽屉共用同一份 editForm） */
const onEditDataTypeChange = (type: string | number | undefined) => {
  const t = String(type || '')
  const category = String(editForm.dataCategory || '')
  if (category && !dataSourceCategoriesOf(t).includes(category)) editForm.dataCategory = ''
}

/** 按所选库联动表候选，均支持搜索；allow-create 保留手工录入新表的能力 */
const tableOptions = computed(() => hiveTablesMock.filter((t) => t.database === editForm.targetDatabase).map((t) => ({ label: `${t.table} · ${t.description}`, value: t.table })))
/** 完整落库表名（库.表），数据层仍以完整名作为「标准化外数底表」事实源 */
const fullTargetTable = computed(() => {
  const db = String(editForm.targetDatabase || '').trim()
  const table = String(editForm.targetTable || '').trim()
  return db && table ? `${db}.${table}` : ''
})

/** 外数宽表与数据标准表同口径：库名 + 表名两段录入，保存时拼回完整地址兼容旧字段 */
const wideTableOptions = computed(() => hiveTablesMock.filter((t) => t.database === editForm.wideTableDatabase).map((t) => ({ label: `${t.table} · ${t.description}`, value: t.table })))
const fullWideTable = computed(() => {
  const db = String(editForm.wideTableDatabase || '').trim()
  const table = String(editForm.wideTableName || '').trim()
  return db && table ? `${db}.${table}` : ''
})

/** 接口信息是否已填：接口地址或接口号任一有值 */
const hasInterfaceInfo = computed(() => Boolean(editForm.apiUrl.trim() || editForm.interfaceNo.trim()))
/** 标准化外数底表是否已填（库 + 表齐全） */
const hasStandardTable = computed(() => Boolean(fullTargetTable.value))
/** 状态推导：两项齐备→已上线，仅一项→待完善技术档案，均未填→引入中 */
const derivedStatus = computed<ArchiveStatus>(() => {
  if (hasInterfaceInfo.value && hasStandardTable.value) return 'online'
  if (hasInterfaceInfo.value || hasStandardTable.value) return 'pending_tech_profile'
  return 'importing'
})
const derivedStatusMeta = computed(() => ARCHIVE_STATUS_META[derivedStatus.value])
const derivedStatusTip = computed(() => {
  if (derivedStatus.value === 'online') return '接口信息与标准化外数底表均已配置'
  if (derivedStatus.value === 'pending_tech_profile') return `仅配置${hasInterfaceInfo.value ? '接口信息' : '标准化外数底表'}，补齐另一项即为已上线`
  return '注册后按技术档案填写情况自动流转状态'
})

/** 接口号带出的接口信息只读，避免与接口档案不一致；未选接口号时仍可手工填写 */
const interfaceLocked = computed(() => !!editForm.interfaceNo)
/** 选择接口号即带出接口地址、请求方式与入参出参（未登记编号走通用模板）；注册与编辑抽屉共用 */
const applyInterfaceProfile = (no: string | number | undefined) => {
  const value = String(no || '').trim()
  if (!value) return
  const profile = getInterfaceProfile(value)
  editForm.apiUrl = profile.apiUrl
  editForm.requestMethod = profile.requestMethod
  editForm.inputParams = profile.inputParams.map((x) => ({ ...x }))
  editForm.outputParams = profile.outputParams.map((x) => ({ ...x }))
}

const tableFieldsVisible = ref(false)
const tableFieldsTitle = ref('表字段详情')
/** 表结构取自落库标准底表列级元数据（与详情页抽屉、映射面板右列同一事实源） */
const tableFields = ref<{ name: string; type: string; comment: string }[]>([])

const viewTableFields = (tableName?: string) => {
  if (!tableName) { Message.warning('请先填写落库表名'); return }
  tableFields.value = getStdTableColumns().map((c) => ({ name: c.column, type: c.type, comment: c.comment }))
  tableFieldsTitle.value = `表字段详情 · ${tableName}`
  tableFieldsVisible.value = true
}

const viewDataLineage = (tableName?: string) => {
  if (!tableName) { Message.warning('请先填写落库表名'); return }
  window.open(buildDataCommunityUrl(`/discovery/lineage?tableName=${encodeURIComponent(tableName)}`), '_blank')
}

const openCreate = () => { 
  editForm.name = ''; editForm.cooperationOrg = ''; editForm.supplier = ''; editForm.archiveStatus = 'importing'; editForm.externalStatus = 'importing'; editForm.apiUrl = ''; editForm.requestMethod = 'POST'; editForm.interfaceNo = '';
  editForm.externalDataType = ''; editForm.dataType = ''; editForm.dataCategory = '';
  editForm.inputParams = [{ name: '', type: 'string', required: true, isElement: false }];
  editForm.outputParams = [{ name: '', type: 'string', description: '' }];
  editForm.targetDatabase = 'dw_dwd'; editForm.targetTable = '';
  editForm.wideTableDatabase = 'dw_dwd'; editForm.wideTableName = ''; editForm.wideTableUrl = '';
  editForm.businessGoal = ''; editForm.expectedBenefit = ''; editForm.usageScene = ''; editForm.billingMode = 'per_call'; editForm.unitPrice = 0; editForm.billingCycle = 'month'; editForm.currency = 'CNY'; editForm.effectiveDate = ''; editForm.expireDate = ''; editForm.tags = []; editForm.businessImpact = ''; editForm.alternativeSolution = ''; editForm.businessRisk = ''; editForm.remark = ''; editVisible.value = true 
}

/** 打开独立编辑抽屉：全量带入产品数据，顶部状态条可实时反映接口/底表齐备度 */
const openEdit = (record: any, mode: EditMode) => {
  const p: any = store.productById(record.id) || record
  editingId.value = String(record.id)
  editMode.value = mode
  editForm.name = p.name || ''
  editForm.cooperationOrg = p.cooperationOrg || ''
  editForm.supplier = p.supplier || ''
  editForm.externalDataType = p.externalDataType || ''
  editForm.externalStatus = p.externalStatus || 'importing'
  editForm.dataType = p.dataType || ''
  editForm.dataCategory = p.dataCategory || ''
  editForm.tags = Array.isArray(p.tags) ? [...p.tags] : []
  editForm.usageScene = p.usageScene || p.description || ''
  editForm.interfaceNo = p.interfaceNo || ''
  editForm.apiUrl = p.apiUrl || p.interfaceName || ''
  editForm.requestMethod = p.requestMethod || 'POST'
  editForm.inputParams = Array.isArray(p.inputParams) && p.inputParams.length ? p.inputParams.map((x: any) => ({ ...x })) : [{ name: '', type: 'string', required: true, isElement: false }]
  editForm.outputParams = Array.isArray(p.outputParams) && p.outputParams.length ? p.outputParams.map((x: any) => ({ ...x })) : [{ name: '', type: 'string', description: '' }]
  // 存量 targetTable 为「库.表」完整名，拆到库/表两个下拉；无库前缀时按默认 dw_dwd 处理
  const fullName = String(p.targetTable || '')
  const dot = fullName.indexOf('.')
  editForm.targetDatabase = dot > 0 ? fullName.slice(0, dot) : 'dw_dwd'
  editForm.targetTable = dot > 0 ? fullName.slice(dot + 1) : fullName
  // 旧版 wideTableUrl 是「库.表」自由文本，读取时拆成两段；新数据优先读独立字段
  const wideUrl = String(p.wideTableUrl || '')
  const wideDot = wideUrl.indexOf('.')
  editForm.wideTableDatabase = p.wideTableDatabase || (wideDot > 0 ? wideUrl.slice(0, wideDot) : 'dw_dwd')
  editForm.wideTableName = p.wideTableName || (wideDot > 0 ? wideUrl.slice(wideDot + 1) : wideUrl)
  editForm.wideTableUrl = wideUrl
  editDrawerVisible.value = true
}

// 添加/删除入参
const addInputParam = () => {
  editForm.inputParams.push({ name: '', type: 'string', required: true, isElement: false })
}
const removeInputParam = (index: number) => {
  editForm.inputParams.splice(index, 1)
}

// 添加/删除出参
const addOutputParam = () => {
  editForm.outputParams.push({ name: '', type: 'string', description: '' })
}
const removeOutputParam = (index: number) => {
  editForm.outputParams.splice(index, 1)
}

const goDetailPage = (record: any) => { router.push({ path: `/variable-hub/external-data/archive/${String(record.id)}`, query: { from: 'archive', archiveId: archiveId.value } }) }
/** 注册：基本信息必填，折叠面板里的接口信息与技术档案选填，状态按齐备度推导 */
const saveCreate = async () => {
  if (!editForm.name.trim()) { Message.warning('请填写数源名称'); return }
  if (!editForm.cooperationOrg) { Message.warning('请选择合作机构'); return }
  if (!editForm.supplier) { Message.warning('请选择或输入供应商'); return }
  if (!editForm.externalDataType) { Message.warning('请选择调用方式'); return }
  if (!editForm.dataType) { Message.warning('请选择数源种类'); return }
  saving.value = true
  try {
    const pick = (arr: InterfaceParam[]) => arr
      .map((x) => ({ name: String(x.name || '').trim(), type: x.type, required: x.required, description: x.description, isElement: x.isElement }))
      .filter((x) => x.name)
    const id = editForm.interfaceNo.trim() || `CUSTOM-${Date.now()}`
    await store.saveProduct({
      id,
      productCode: id,
      name: editForm.name.trim(),
      cooperationOrg: editForm.cooperationOrg,
      supplier: editForm.supplier,
      interfaceNo: editForm.interfaceNo.trim(),
      interfaceName: editForm.apiUrl.trim() || undefined,
      usageScene: editForm.usageScene.trim(),
      description: editForm.usageScene.trim(),
      tags: Array.isArray(editForm.tags) && editForm.tags.length ? [...editForm.tags] : ['外数', '风控'],
      externalDataType: editForm.externalDataType || undefined,
      dataType: editForm.dataType || undefined,
      dataCategory: editForm.dataCategory || undefined,
      targetTable: fullTargetTable.value,
      wideTableDatabase: editForm.wideTableDatabase.trim(),
      wideTableName: editForm.wideTableName.trim(),
      wideTableUrl: fullWideTable.value || undefined,
      inputParams: pick(editForm.inputParams),
      outputParams: pick(editForm.outputParams),
    }, '列表页注册外数')
    if (derivedStatus.value !== 'importing') {
      await store.transitionProductStatus(id, derivedStatus.value, '注册外数时按技术档案齐备度推导')
    }
    Message.success('外数注册成功')
    editVisible.value = false
  } catch (e: any) {
    Message.error(e?.message || '外数注册失败')
  } finally {
    saving.value = false
  }
}

/** 独立编辑：按模式只写对应字段，避免一次编辑覆盖其他分区的数据 */
const saveEdit = async () => {
  if (editMode.value === 'basic') {
    if (!editForm.name.trim()) { Message.warning('请填写数源名称'); return }
    if (!editForm.cooperationOrg) { Message.warning('请选择合作机构'); return }
    if (!editForm.supplier) { Message.warning('请选择或输入供应商'); return }
    if (!editForm.externalDataType) { Message.warning('请选择调用方式'); return }
    if (!editForm.dataType) { Message.warning('请选择数源种类'); return }
  }
  saving.value = true
  try {
    const id = editingId.value
    if (editMode.value === 'basic') {
      const original = store.productById(id)
      await store.saveProduct({
        id,
        name: editForm.name.trim(),
        cooperationOrg: editForm.cooperationOrg,
        supplier: editForm.supplier,
        externalDataType: editForm.externalDataType || undefined,
        dataType: editForm.dataType || undefined,
        dataCategory: editForm.dataCategory || undefined,
        usageScene: editForm.usageScene.trim(),
        description: editForm.usageScene.trim(),
        tags: [...editForm.tags],
      }, '编辑基本信息')
      if (original && original.externalStatus !== editForm.externalStatus) {
        await store.transitionExternalStatus(id, editForm.externalStatus, '编辑基本信息时变更外数状态')
      }
    } else if (editMode.value === 'interface') {
      const pick = (arr: InterfaceParam[]) => arr
        .map((x) => ({ name: String(x.name || '').trim(), type: x.type, required: x.required, description: x.description, isElement: x.isElement }))
        .filter((x) => x.name)
      await store.saveProduct({
        id,
        interfaceNo: editForm.interfaceNo.trim(),
        // apiUrl 供详情页展示，interfaceName 作为「接口信息已配置」的持久标记供状态推导读取
        apiUrl: editForm.apiUrl.trim() || undefined,
        interfaceName: editForm.apiUrl.trim() || undefined,
        requestMethod: editForm.requestMethod,
        inputParams: pick(editForm.inputParams),
        outputParams: pick(editForm.outputParams),
      }, '编辑接口信息')
      await store.syncTechProfileStatus(id, '编辑接口信息后校正技术档案齐备度')
    } else {
      await store.saveProduct({
        id,
        targetTable: fullTargetTable.value,
        wideTableDatabase: editForm.wideTableDatabase.trim(),
      wideTableName: editForm.wideTableName.trim(),
      wideTableUrl: fullWideTable.value || undefined,
      }, '编辑数据存储与血缘')
      await store.syncTechProfileStatus(id, '编辑数据存储与血缘后校正技术档案齐备度')
    }
    Message.success('保存成功')
    editDrawerVisible.value = false
  } catch (e: any) {
    Message.error(e?.message || '保存失败')
  } finally {
    saving.value = false
  }
}
const formatDate = (d?: string | Date) => { try { return DateUtils.formatDateTime(d || '') } catch { return '—' } }
const formatCurrency = (n?: number) => { try { if (n === undefined || n === null) return '—'; return Number(n).toLocaleString('zh-CN', { style: 'currency', currency: 'CNY' }) } catch { return '—' } }
const billingModeLabel = (m?: string) => m === 'per_call' ? '按次' : m === 'monthly' ? '按月' : m === 'tier' ? '阶梯' : '—'
/** 展示名与标签色统一取自各状态字典，避免列表/详情各写一份漏分支 */
const archiveStatusMeta = (s?: string) => ARCHIVE_STATUS_META[s as ArchiveStatus]
const archiveStatusLabel = (s?: string) => archiveStatusMeta(s)?.label || s || '—'
const archiveStatusColor = (s?: string) => archiveStatusMeta(s)?.color || 'gray'
const externalStatusMeta = (s?: string) => EXTERNAL_STATUS_META[s as ExternalStatus]
const externalStatusLabel = (s?: string) => externalStatusMeta(s)?.label || s || '—'
const externalStatusColor = (s?: string) => externalStatusMeta(s)?.color || 'gray'


</script>

<style scoped>
.page-header { margin-bottom: 16px; }
.header-content { display: flex; align-items: center; justify-content: space-between; }
.header-info h2 { margin: 0 0 8px; }
.page-description { color: var(--color-text-2); }
.toolbar { margin-top: 12px; }
.register-status-bar {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  margin-bottom: 16px;
  border: 1px solid var(--color-neutral-3);
  border-radius: 4px;
  background: var(--color-fill-1);
}
.register-status-label { font-weight: 600; color: var(--color-text-1); }
.register-status-tag { margin: 0; }
.register-status-tip { font-size: 12px; color: var(--color-text-3); }
</style>
