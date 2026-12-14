<template>
  <div class="credit-agency-page">
    <a-page-header title="合作机构管理" subtitle="维护合作机构主数据与 SFTP 目录配置，供外数落库、外数档案、费用核算统一引用">
      <template #extra>
        <a-button type="primary" @click="openCreate">
          <template #icon><icon-plus /></template>
          新增机构
        </a-button>
      </template>
    </a-page-header>

    <a-card class="list-card">
      <template #title>
        <a-space>
          <span>机构列表</span>
          <a-tag size="small">共 {{ filteredAgencies.length }} 家</a-tag>
        </a-space>
      </template>

      <!-- 筛选区 -->
      <a-form :model="filters" layout="inline" class="filter-bar">
        <a-form-item label="机构名称 / 编码">
          <a-input v-model="filters.keyword" placeholder="搜索机构名称或编码" allow-clear style="width: 220px" />
        </a-form-item>
        <a-form-item label="状态">
          <a-select v-model="filters.status" placeholder="全部状态" allow-clear style="width: 140px">
            <a-option value="启用">启用</a-option>
            <a-option value="停用">停用</a-option>
          </a-select>
        </a-form-item>
        <a-form-item>
          <a-space>
            <a-button type="primary" @click="loadAgencies">
              <template #icon><icon-search /></template>
              查询
            </a-button>
            <a-button @click="resetFilters">重置</a-button>
          </a-space>
        </a-form-item>
      </a-form>

      <a-table :data="pagedAgencies" :loading="loading" :pagination="pagination" row-key="id" @page-change="onPageChange">
        <template #columns>
          <a-table-column title="机构编码" data-index="agencyCode" :width="110">
            <template #cell="{ record }">
              <span class="mono">{{ record.agencyCode }}</span>
            </template>
          </a-table-column>
          <a-table-column title="机构名称" data-index="agencyName" ellipsis tooltip />
          <a-table-column title="社会统一征信编号" data-index="licenseNo" :width="200" ellipsis tooltip />
          <a-table-column title="SFTP 连接" :width="280">
            <template #cell="{ record }">
              <div class="mono sftp-cell">{{ record.sftp.host }}:{{ record.sftp.port }}</div>
              <div class="mono sftp-cell dim">
                <span class="sftp-dir-tag is-download">下载</span>{{ record.sftp.downloadDirectory || '—' }}
              </div>
              <div class="mono sftp-cell dim">
                <span class="sftp-dir-tag is-upload">上传</span>{{ record.sftp.uploadDirectory || '—' }}
              </div>
            </template>
          </a-table-column>
          <a-table-column title="路径管理策略" :width="150">
            <template #cell="{ record }">
              <a-tag size="small" :color="record.pathStrategy === 'auto_clean' ? 'orange' : 'green'">
                {{ record.pathStrategy === 'auto_clean' ? '自动清理' : '固定保留' }}
              </a-tag>
            </template>
          </a-table-column>
          <a-table-column title="状态" data-index="status" :width="90">
            <template #cell="{ record }">
              <a-tag size="small" :color="record.status === '启用' ? 'green' : 'gray'">{{ record.status }}</a-tag>
            </template>
          </a-table-column>
          <a-table-column title="更新时间" data-index="updatedAt" :width="170" />
          <a-table-column title="操作" :width="170" fixed="right">
            <template #cell="{ record }">
              <a-space>
                <a-button type="text" size="small" @click="openEdit(record)">编辑</a-button>
                <a-button type="text" size="small" @click="openView(record)">查看</a-button>
                <a-button
                  type="text"
                  size="small"
                  :status="record.status === '启用' ? 'warning' : 'normal'"
                  @click="toggleStatus(record)"
                >
                  {{ record.status === '启用' ? '停用' : '启用' }}
                </a-button>
              </a-space>
            </template>
          </a-table-column>
        </template>
      </a-table>
    </a-card>

    <!-- 新增 / 编辑抽屉 -->
    <a-drawer
      v-model:visible="drawerVisible"
      :width="720"
      :title="isEdit ? '编辑合作机构' : '新增合作机构'"
      :ok-loading="submitting"
      @before-ok="handleSubmit"
      @cancel="submitting = false"
    >
      <a-form ref="formRef" :model="form" :rules="rules" layout="vertical">
        <a-divider orientation="left">基础信息</a-divider>
        <a-row :gutter="16">
          <a-col :span="12">
            <a-form-item label="机构编码" field="agencyCode" required :help="isEdit ? '机构唯一标识，创建后不可修改' : '机构唯一标识，需全局唯一且创建后不可修改'">
              <a-input v-model="form.agencyCode" :disabled="isEdit" placeholder="如 BH、PD、QT" allow-clear />
            </a-form-item>
          </a-col>
          <a-col :span="12">
            <a-form-item label="机构名称" field="agencyName" required>
              <a-input v-model="form.agencyName" placeholder="请输入机构全称，如百行征信有限公司" allow-clear />
            </a-form-item>
          </a-col>
        </a-row>
        <a-row :gutter="16">
          <a-col :span="12">
            <a-form-item label="社会统一征信编号" field="licenseNo" required help="用于准入校验，请按许可证书面信息填写">
              <a-input v-model="form.licenseNo" placeholder="如 JC证-JXKP-2023-0001" allow-clear />
            </a-form-item>
          </a-col>
        </a-row>
        <a-form-item label="路径管理策略" field="pathStrategy" help="决定历史路径文件是否由系统定期清理；选择自动清理时，落库页面会提示及时下载处理">
          <a-radio-group v-model="form.pathStrategy">
            <a-radio value="fixed">固定保留（download 目录文件不自动清理）</a-radio>
            <a-radio value="auto_clean">自动清理（定期清理历史路径文件）</a-radio>
          </a-radio-group>
        </a-form-item>
        <a-form-item label="备注">
          <a-textarea v-model="form.remark" :auto-size="{ minRows: 2, maxRows: 4 }" placeholder="可填写对接人、文件命名约定等补充说明" />
        </a-form-item>

        <a-divider orientation="left">SFTP 连接配置</a-divider>
        <a-alert type="info" style="margin-bottom: 16px">
          保存前请完成连接测试；修改 IP、端口、账号或目录后需重新测试。
          下载目录用于接收机构回传文件，上传目录用于存放我方提交的样本文件，两者需在同一 SFTP 服务下分别配置。
        </a-alert>
        <a-row :gutter="16">
          <a-col :span="16">
            <a-form-item label="IP 地址" field="sftp.host" required help="机构提供的 SFTP 服务器地址">
              <a-input v-model="form.sftp.host" placeholder="如 10.21.8.31" allow-clear />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="端口" field="sftp.port" required>
              <a-input-number v-model="form.sftp.port" :min="1" :max="65535" style="width: 100%" placeholder="如 22" />
            </a-form-item>
          </a-col>
        </a-row>
        <a-row :gutter="16">
          <a-col :span="12">
            <a-form-item label="用户名" field="sftp.username" required>
              <a-input v-model="form.sftp.username" placeholder="机构分配的登录用户名" allow-clear />
            </a-form-item>
          </a-col>
          <a-col :span="12">
            <a-form-item label="密码 / 密钥" field="sftp.password" required>
              <a-input-password v-model="form.sftp.password" placeholder="按机构提供方式填写密码或私钥" allow-clear />
            </a-form-item>
          </a-col>
        </a-row>
        <!-- 目标路径分两个方向：机构往下载目录回传，我方往上传目录提交 -->
        <a-row :gutter="16">
          <a-col :span="12">
            <a-form-item
              label="下载目录（机构回传）"
              field="sftp.downloadDirectory"
              required
              help="回溯落库向导从该目录拉取机构回传文件；路径末尾的 / 可省略，保存时自动补齐"
            >
              <a-input
                v-model="form.sftp.downloadDirectory"
                placeholder="如 /sftp/external_retro/baihang/download/"
                allow-clear
                @change="onDownloadDirChange"
              />
            </a-form-item>
          </a-col>
          <a-col :span="12">
            <a-form-item
              label="上传目录（我方提交）"
              field="sftp.uploadDirectory"
              required
              help="我方将样本文件、申请清单上传至此目录供机构取数；未单独指定时通常与下载目录同级，命名为 upload"
            >
              <a-input v-model="form.sftp.uploadDirectory" placeholder="如 /sftp/external_retro/baihang/upload/" allow-clear />
            </a-form-item>
          </a-col>
        </a-row>
        <a-form-item>
          <a-space>
            <a-button :loading="testing" @click="handleTestConnection">
              <template #icon><icon-link /></template>
              测试连接
            </a-button>
            <a-tag v-if="testPassed" color="green">
              <template #icon><icon-check-circle-fill /></template>
              连接正常，可保存
            </a-tag>
            <a-tag v-else-if="testFailed" color="red">
              <template #icon><icon-close-circle-fill /></template>
              连接失败，请检查参数后重试
            </a-tag>
          </a-space>
        </a-form-item>
      </a-form>
    </a-drawer>

    <!-- 查看抽屉（只读） -->
    <a-drawer v-model:visible="viewVisible" :width="640" title="合作机构详情" :footer="false">
      <a-descriptions :column="1" bordered size="small">
        <a-descriptions-item label="机构编码">{{ current.agencyCode }}</a-descriptions-item>
        <a-descriptions-item label="机构名称">{{ current.agencyName }}</a-descriptions-item>
        <a-descriptions-item label="社会统一征信编号">{{ current.licenseNo }}</a-descriptions-item>
        <a-descriptions-item label="状态">
          <a-tag size="small" :color="current.status === '启用' ? 'green' : 'gray'">{{ current.status }}</a-tag>
        </a-descriptions-item>
        <a-descriptions-item label="路径管理策略">{{ pathStrategyText }}</a-descriptions-item>
        <a-descriptions-item label="SFTP 地址">
          <span class="mono">{{ current.sftp?.host }}:{{ current.sftp?.port }}</span>
        </a-descriptions-item>
        <a-descriptions-item label="SFTP 用户名">
          <span class="mono">{{ current.sftp?.username }}</span>
        </a-descriptions-item>
        <!-- 目标路径区分两个方向，避免把拉取目录当成提交目录用 -->
        <a-descriptions-item label="SFTP 目标路径">
          <div class="sftp-path">
            <a-tag size="small" color="green">下载</a-tag>
            <span class="mono">{{ current.sftp?.downloadDirectory || '—' }}</span>
            <span class="sftp-path-tip">机构回传文件，外数回溯落库从此目录拉取</span>
          </div>
          <div class="sftp-path">
            <a-tag size="small" color="orange">上传</a-tag>
            <span class="mono">{{ current.sftp?.uploadDirectory || '—' }}</span>
            <span class="sftp-path-tip">我方提交样本 / 申请清单，等机构取数</span>
          </div>
        </a-descriptions-item>
        <a-descriptions-item label="备注">{{ current.remark || '—' }}</a-descriptions-item>
        <a-descriptions-item label="创建信息">{{ current.createdBy }} · {{ current.createdAt }}</a-descriptions-item>
        <a-descriptions-item label="更新信息">{{ current.updatedBy }} · {{ current.updatedAt }}</a-descriptions-item>
      </a-descriptions>
      <a-alert v-if="current.pathStrategy === 'auto_clean'" type="warning" style="margin-top: 16px">
        {{ current.pathStrategyDesc }}
      </a-alert>
    </a-drawer>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted } from 'vue'
import { Message, Modal, type FormInstance } from '@arco-design/web-vue'
import { IconPlus, IconSearch, IconLink, IconCheckCircleFill, IconCloseCircleFill } from '@arco-design/web-vue/es/icon'
import {
  fetchCreditAgencies,
  addCreditAgency,
  editCreditAgency,
  checkAgencySftpConnection,
} from '../api/creditAgency'
import type { CreditAgency } from '../mock/creditAgencies'

/** 表单模型（新增 / 编辑共用） */
const emptyForm = (): Partial<CreditAgency> & { sftp: CreditAgency['sftp'] } => ({
  agencyCode: '',
  agencyName: '',
  licenseNo: '',
  status: '启用',
  pathStrategy: 'fixed',
  sftp: { host: '', port: 22, username: '', password: '', downloadDirectory: '', uploadDirectory: '' },
  /** 联系人与电话业务上不涉及，已从表单与列表移除，仅保留字段以兼容存量数据 */
  contactPerson: '',
  contactPhone: '',
  remark: '',
})

const loading = ref(false)
const submitting = ref(false)
const testing = ref(false)
const agencies = ref<CreditAgency[]>([])

/** 筛选条件 */
const filters = reactive({ keyword: '', status: '' })

/** 分页配置 */
const pagination = reactive({ current: 1, pageSize: 10, total: 0 })

/** 过滤后的机构列表 */
const filteredAgencies = computed(() => {
  const kw = filters.keyword.trim()
  return agencies.value.filter((a) => {
    if (kw && !a.agencyName.includes(kw) && !a.agencyCode.includes(kw)) return false
    if (filters.status && a.status !== filters.status) return false
    return true
  })
})

/** 前端分页数据 */
const pagedAgencies = computed(() => {
  const start = (pagination.current - 1) * pagination.pageSize
  return filteredAgencies.value.slice(start, start + pagination.pageSize)
})

/** 加载机构列表 */
const loadAgencies = async () => {
  loading.value = true
  try {
    agencies.value = await fetchCreditAgencies()
    pagination.total = agencies.value.length
  } catch (e: any) {
    Message.error(e?.message ?? '获取合作机构列表失败')
  } finally {
    loading.value = false
  }
}

/** 重置筛选条件 */
const resetFilters = () => {
  filters.keyword = ''
  filters.status = ''
  pagination.current = 1
}

/** 翻页 */
const onPageChange = (page: number) => {
  pagination.current = page
}

/* ---------- 新增 / 编辑抽屉 ---------- */
const drawerVisible = ref(false)
const isEdit = ref(false)
const formRef = ref<FormInstance>()
const form = reactive(emptyForm())

/** 校验规则（R01 编码唯一 / R03 资质必填 / R04 SFTP 参数完整性） */
const rules = {
  agencyCode: [{ required: true, message: '请输入机构编码' }],
  agencyName: [{ required: true, message: '请输入机构名称' }],
  licenseNo: [{ required: true, message: '请输入社会统一征信编号' }],
  'sftp.host': [{ required: true, message: '请输入 SFTP IP 地址' }],
  'sftp.port': [{ required: true, message: '请输入 SFTP 端口' }],
  'sftp.username': [{ required: true, message: '请输入 SFTP 用户名' }],
  'sftp.password': [{ required: true, message: '请输入 SFTP 密码 / 密钥' }],
  'sftp.downloadDirectory': [{ required: true, message: '请输入 SFTP 下载目录（机构回传）' }],
  'sftp.uploadDirectory': [{ required: true, message: '请输入 SFTP 上传目录（我方提交）' }],
}

/** 连接测试结果标记 */
const testPassed = ref(false)
const testFailed = ref(false)

/** 打开新增抽屉 */
const openCreate = () => {
  isEdit.value = false
  Object.assign(form, emptyForm())
  testPassed.value = false
  testFailed.value = false
  drawerVisible.value = true
}

/** 打开编辑抽屉（R08 机构编码锁定） */
const openEdit = (record: CreditAgency) => {
  isEdit.value = true
  Object.assign(form, JSON.parse(JSON.stringify(record)))
  testPassed.value = false
  testFailed.value = false
  drawerVisible.value = true
}

/**
 * 下载目录变化时顺手推一个上传目录候选
 * 机构实际普遍按同一根目录下的 download / upload 成对配置，已填过上传目录则不覆盖
 */
const onDownloadDirChange = () => {
  const download = String(form.sftp.downloadDirectory || '')
  if (form.sftp.uploadDirectory || !download.includes('download')) {return}
  form.sftp.uploadDirectory = download.replace('download', 'upload')
}

/** 查看详情 */
const viewVisible = ref(false)
const current = ref<CreditAgency>(emptyForm() as CreditAgency)
const pathStrategyText = computed(() => (current.value.pathStrategy === 'auto_clean' ? '自动清理（定期清理历史路径文件）' : '固定保留（download 目录）'))

/** 打开查看抽屉 */
const openView = (record: CreditAgency) => {
  current.value = JSON.parse(JSON.stringify(record))
  viewVisible.value = true
}

/** SFTP 连接测试（R05 / R09） */
const handleTestConnection = async () => {
  testing.value = true
  testPassed.value = false
  testFailed.value = false
  try {
    const res = await checkAgencySftpConnection(form.sftp)
    testPassed.value = true
    Message.success(res?.message ?? 'SFTP 连接测试通过')
  } catch (e: any) {
    testFailed.value = true
    Message.error(e?.message ?? 'SFTP 连接测试失败')
  } finally {
    testing.value = false
  }
}

/**
 * 提交保存（E2 编码重复 / E3 必填缺失由表单与 mock 层校验）
 * 走 before-ok 而不是 ok：抽屉默认页脚点「确定」后无条件收起，校验没过或保存
 * 报错时整张表单直接丢失、只能重头再填；返回 false 才能把抽屉留在原地。
 */
const handleSubmit = async (): Promise<boolean> => {
  // Arco validate() 校验通过时 resolve undefined、失败时 resolve errors 对象，不能按布尔语义反着判
  const errors = await formRef.value?.validate()
  if (errors) return false
  submitting.value = true
  try {
    if (isEdit.value) {
      await editCreditAgency(form.id as string, form)
      Message.success('机构信息已保存')
    } else {
      await addCreditAgency(form)
      Message.success('机构新增成功，状态为「启用」')
    }
    await loadAgencies()
    return true
  } catch (e: any) {
    Message.error(e?.message ?? '保存失败')
    return false
  } finally {
    submitting.value = false
  }
}

/** 启用 / 停用机构（R06：停用后业务场景不可选，关联配置保留） */
const toggleStatus = (record: CreditAgency) => {
  const nextStatus = record.status === '启用' ? '停用' : '启用'
  Modal.warning({
    title: nextStatus === '停用' ? '确认停用该机构？' : '确认启用该机构？',
    content:
      nextStatus === '停用'
        ? '停用后外数落库等业务场景不可选择该机构；已有关联配置不删除，仅置灰不可选。'
        : '启用后该机构可在外数落库等业务场景中被选择。',
    okText: '确认',
    hideCancel: false,
    onOk: async () => {
      try {
        await editCreditAgency(record.id, { status: nextStatus })
        Message.success(`机构「${record.agencyName}」已${nextStatus}`)
        await loadAgencies()
      } catch (e: any) {
        Message.error(e?.message ?? '操作失败')
      }
    },
  })
}

onMounted(loadAgencies)
</script>

<style scoped>
.credit-agency-page {
  padding: 0 16px;
}

.list-card {
  margin-top: 16px;
}

.filter-bar {
  margin-bottom: 16px;
}

.mono {
  font-family: 'JetBrains Mono', ui-monospace, 'SF Mono', Menlo, Consolas, monospace;
  font-size: 12px;
}

.sftp-cell {
  line-height: 18px;
}

.dim {
  color: var(--color-text-3);
}

/* 列表里的目录方向标签（下载 / 上传） */
.sftp-dir-tag {
  display: inline-block;
  min-width: 32px;
  margin-right: 4px;
  padding: 0 4px;
  font-size: 11px;
  text-align: center;
  border-radius: 2px;
}

.sftp-dir-tag.is-download {
  color: var(--green-6);
  background: var(--color-success-light-1);
}

.sftp-dir-tag.is-upload {
  color: var(--orange-6);
  background: var(--color-warning-light-1);
}

/* 详情里的目标路径行：方向标签 + 路径 + 用途说明 */
.sftp-path {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  line-height: 22px;
}

.sftp-path-tip {
  font-size: 12px;
  color: var(--color-text-3);
}
</style>
