/**
 * 外数离线回溯任务 · 审批流 Mock 数据源
 * 服务任务列表中由档案产品派生的离线回溯任务使用本文件补齐审批数据，
 * 与 stores/external-data.ts 中 demoServiceApplicationsMock 的手工种子同一口径：
 * 工单信息 / 费用确认 → 团队审批（费用审核） → 邮件外发，
 * 同时带齐申请样本、费用快参考、邮件正文与落库校验结果，供详情抽屉「审批流」页签直接渲染。
 *
 * 全部字段由入参确定性派生，不依赖随机数与当前时间，刷新服务任务列表不跳变。
 */

export interface OfflineApprovalSeedParams {
  /** 批次号：BACK + yyyyMMdd + 3 位序号 */
  backid: string
  /** 服务名称，用作邮件标题兜底 */
  serviceName: string
  /** 关联外数产品名 */
  productName: string
  /** 档案产品编码，用于派生样本库表名 */
  productCode: string
  /** 接口编号，缺失时显示「待补充」 */
  interfaceNo: string
  /** 合作机构：百行 / 朴道 / 钱塘 / 其他 */
  cooperationOrg: string
  /** 实际供数厂商，作为费用快参考的数源 */
  supplier: string
  /** 产品单价，缺失时按 0.01 元/条兜底 */
  unitPrice: number
  /** 申请样本行数 */
  sampleRows: number
  /** 审批状态：审批中 / 已完成 */
  status: 'approving' | 'completed'
  /** 提交人 */
  creator: string
  /** 申请时间（ISO） */
  createdAt: string
  /** 完成时间（ISO），审批中传空串 */
  completedAt: string
}

/** 合作机构 → 机构快照（与 mock/creditAgencies.ts 的持牌机构口径一致） */
const AGENCY_SNAPSHOTS: Record<string, { id: string; name: string; code: string; licenseNo: string }> = {
  百行: { id: 'AG-001', name: '百行征信有限公司', code: 'BH', licenseNo: 'JC证-JXKP-2023-0001' },
  朴道: { id: 'AG-002', name: '朴道征信有限公司', code: 'PD', licenseNo: 'JC证-JXKP-2022-0037' },
  钱塘: { id: 'AG-003', name: '钱塘征信有限公司', code: 'QT', licenseNo: 'JC证-JXKP-2021-0089' },
  学信网: { id: 'AG-008', name: '中国高等教育学生信息网（学信网）', code: 'XUEXIN', licenseNo: '教服中心-2016-0001' },
}

const resolveAgency = (cooperationOrg: string, supplier: string) =>
  AGENCY_SNAPSHOTS[cooperationOrg] || AGENCY_SNAPSHOTS[supplier] || {
    id: 'AG-OTHER',
    name: supplier || cooperationOrg || '外部数据机构',
    code: 'OTHER',
    licenseNo: '待补充',
  }

/** ISO 时间截取为页面统一的 yyyy-MM-dd HH:mm:ss，不受浏览器时区影响 */
const dateTime = (value?: string) => {
  if (!value) {
    return ''
  }
  const [date, time = ''] = String(value).split('T')
  return `${date} ${time.slice(0, 8)}`
}

/** 审批节点：审批中停在费用审核，已完成则三步全部通过 */
const buildApprovalNodes = (approved: boolean, creator: string, submitTime: string, approveTime: string, comment: string) => [
  { title: '工单信息与费用确认', role: '提交人', assignee: creator || '当前用户', status: '完成', time: submitTime, comment: '' },
  { title: '团队审批（费用审核）', role: '费用审核人', assignee: '王莉', status: approved ? '完成' : '进行中', time: approved ? approveTime : '', comment },
  { title: '邮件外发', role: '系统', assignee: '系统自动处理', status: approved ? '完成' : '待审批', time: approved ? approveTime : '', comment: '' },
]

/** 外发邮件设置：正文按样本、外数与有效样本量套模板生成 */
const buildApprovalEmail = (workOrderNo: string, serviceName: string, extName: string, path: string, sampleName: string, validRows: number) => ({
  contacts: ['risk-data@pd.com'],
  cc: 'pd-risk@pd.com',
  path,
  subject: `【外数离线回溯】${workOrderNo} ${serviceName || extName} 样本外发确认`,
  body: [
    '您好，',
    `本次外数离线回溯外发文件已保存至整体路径：${path}`,
    '',
    `关联外数：${extName}`,
    `样本数：1 个；外发有效样本量合计：${validRows.toLocaleString()} 条`,
    '',
    `样本数据 ${sampleName}：外发有效样本量 ${validRows.toLocaleString()} 条，关联外数 ${extName}。`,
    '',
    '请按上述外数与有效样本量进行回溯处理。',
  ].join('\n'),
})

interface StorageMockParams {
  approved: boolean
  backid: string
  approveTime: string
  sampleName: string
  rows: number
  columns: number
  validRows: number
  extName: string
  source: string
  interfaceNo: string
  price: number
}

/** 审批流附带的落库结果与校验结论，供详情抽屉展示 */
const buildStorageMock = (params: StorageMockParams) => {
  const { approved, backid, approveTime, sampleName, rows, columns, validRows, extName, source, interfaceNo, price } = params
  return {
    samples: [{ name: sampleName, kind: '样本库表', rows, columns, status: approved ? '已落库' : '待外发' }],
    externalData: [{ name: extName, source, interfaceId: interfaceNo || '待补充', unitPrice: price }],
    checks: [
      { item: '必填字段命中率', result: '通过', detail: `手机号 100% / 身份证号 ${(validRows / rows * 100).toFixed(2)}%` },
      { item: '样本外发行数', result: approved ? '通过' : '待检查', detail: approved ? `外发 ${validRows.toLocaleString()} 行` : '等待审批通过后外发' },
      { item: '外数回落行数', result: approved ? '通过' : '待检查', detail: approved ? `回落 ${validRows.toLocaleString()} 行，无差异` : '等待审批通过后校验' },
    ],
    files: approved
      ? [{ name: `${backid}_外发回溯文件.zip`, rows: validRows, time: approveTime, status: '已生成' }]
      : [],
  }
}

/**
 * 生成一条离线回溯任务的完整 applyData，其中 approval 为审批流 mock。
 */
export function buildOfflineApprovalSeed(params: OfflineApprovalSeedParams) {
  const {
    backid, serviceName, productName, productCode, interfaceNo, cooperationOrg,
    supplier, unitPrice, sampleRows, status, creator, createdAt, completedAt,
  } = params
  const agency = resolveAgency(cooperationOrg, supplier)
  const extName = productName || '外部数据产品'
  const source = supplier || cooperationOrg || '—'
  const price = Number(unitPrice) > 0 ? Number(unitPrice) : 0.01
  const rows = Number(sampleRows) > 0 ? Number(sampleRows) : 1000
  const validRows = Math.max(1, Math.round(rows * (status === 'completed' ? 0.998 : 0.995)))
  const tableName = `ods_ext_retro_${(productCode || 'sample').toLowerCase()}`
  const sampleName = `database.${tableName}`
  const columns = 12 + (Number(backid.slice(-1)) % 5)
  const workOrderNo = `WO-OFF-${backid.slice(4, 12)}-${backid.slice(-3)}`
  const submitTime = dateTime(createdAt)
  const approveTime = dateTime(completedAt)
  const approved = status === 'completed'
  const comment = approved ? '费用与样本量核对一致，同意外发' : '请核对本次回溯费用与有效样本量'
  const path = `/data/external_backtrack/${backid}/`

  return {
    agency,
    samples: [{
      kind: 'library',
      name: sampleName,
      database: 'dw_ods',
      table: tableName,
      rows,
      columns,
      skipped: 0,
      externalData: [extName],
      bindings: { mobile: 'mobile', certNo: 'cert_no' },
      checks: [
        { field: '手机号', column: 'mobile', hitCount: rows, total: rows },
        { field: '身份证号', column: 'cert_no', hitCount: validRows, total: rows },
      ],
    }],
    sampleSummary: { count: 1, rows },
    externalData: [{
      name: extName,
      interfaceId: interfaceNo || '待补充',
      agency: agency.name,
      source,
      unitPrice: price,
      requiredParams: ['mobile', 'certNo'],
    }],
    approval: {
      workOrderNo,
      status: approved ? '已通过' : '审批中',
      nodes: buildApprovalNodes(approved, creator, submitTime, approveTime, comment),
      email: buildApprovalEmail(workOrderNo, serviceName, extName, path, sampleName, validRows),
      samples: [{
        name: sampleName,
        externalData: extName,
        agency: agency.name,
        validRows,
        totalRows: rows,
      }],
      fees: [{ sampleName, externalData: extName, source, unitPrice: price }],
      storage: buildStorageMock({
        approved, backid, approveTime, sampleName, rows, columns, validRows,
        extName, source, interfaceNo, price,
      }),
    },
  }
}
