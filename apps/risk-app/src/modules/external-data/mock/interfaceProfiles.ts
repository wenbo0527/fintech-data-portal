/**
 * 接口编号档案 · Mock 数据源
 *
 * 口径：注册/编辑外数时只需填写接口编号，即可按编号带出接口地址、请求方式与入参出参定义。
 * 覆盖 externalDataCatalog.ts 中已登记的接口号；未登记的编号回落到通用模板，
 * 保证「填了编号就有接口信息」，同时允许用户在带出后手动微调。
 */
import type { InterfaceParam } from './archiveProducts'

export interface InterfaceProfile {
  interfaceNo: string
  /** 接口名称（带出后展示用，不改写数源名称） */
  interfaceName: string
  apiUrl: string
  requestMethod: 'GET' | 'POST'
  inputParams: InterfaceParam[]
  outputParams: InterfaceParam[]
}

/** 核验类接口的通用入参（与落库强制绑定列同口径） */
const verifyInputs = (): InterfaceParam[] => [
  { name: 'certNo', type: 'string', required: true, isElement: true, description: '身份证号' },
  { name: 'mobile', type: 'string', required: false, isElement: true, description: '手机号' },
  { name: 'name', type: 'string', required: false, isElement: true, description: '姓名' },
]

/** 评分类接口的通用出参 */
const scoreOutputs = (): InterfaceParam[] => [
  { name: 'score', type: 'number', required: true, description: '评分值' },
  { name: 'riskLevel', type: 'string', required: false, description: '风险等级' },
  { name: 'requestId', type: 'string', required: false, description: '请求流水号' },
]

/** 多头/记录类接口的通用出参 */
const recordOutputs = (): InterfaceParam[] => [
  { name: 'totalCount', type: 'number', required: true, description: '查询命中条数' },
  { name: 'detailList', type: 'string', required: false, description: '明细列表（JSON）' },
  { name: 'requestId', type: 'string', required: false, description: '请求流水号' },
]

export const INTERFACE_PROFILES: InterfaceProfile[] = [
  {
    interfaceNo: 'IF-0001', interfaceName: '百行-信贷记录多头版',
    apiUrl: 'https://api.provider.com/v1/query', requestMethod: 'POST',
    inputParams: verifyInputs(), outputParams: recordOutputs(),
  },
  {
    interfaceNo: 'IF-0002', interfaceName: '百行-信用评分标准版',
    apiUrl: 'https://api.provider.com/v1/score', requestMethod: 'POST',
    inputParams: verifyInputs(), outputParams: scoreOutputs(),
  },
  {
    interfaceNo: 'IF-0003', interfaceName: '朴道-反欺诈评分',
    apiUrl: 'https://api.provider.com/v2/auth', requestMethod: 'POST',
    inputParams: verifyInputs(), outputParams: scoreOutputs(),
  },
  {
    interfaceNo: 'IF-0005', interfaceName: '百行-个人基本信息核验',
    apiUrl: 'https://api.provider.com/v1/verify', requestMethod: 'POST',
    inputParams: verifyInputs(), outputParams: [
      { name: 'verifyResult', type: 'boolean', required: true, description: '核验是否通过' },
      { name: 'requestId', type: 'string', required: false, description: '请求流水号' },
    ],
  },
  {
    interfaceNo: 'IF-0006', interfaceName: '朴道-多头借贷指数',
    apiUrl: 'https://api.provider.com/v2/multi', requestMethod: 'POST',
    inputParams: verifyInputs(), outputParams: recordOutputs(),
  },
  {
    interfaceNo: 'IF-0007', interfaceName: '钱塘-企业征信画像',
    apiUrl: 'https://api.provider.com/v1/enterprise', requestMethod: 'POST',
    inputParams: [
      { name: 'entName', type: 'string', required: true, isElement: false, description: '企业名称' },
      { name: 'creditCode', type: 'string', required: true, isElement: true, description: '统一社会信用代码' },
    ],
    outputParams: scoreOutputs(),
  },
  {
    interfaceNo: 'IF-0008', interfaceName: '黑名单查询',
    apiUrl: 'https://api.provider.com/v1/batch', requestMethod: 'POST',
    inputParams: verifyInputs(), outputParams: recordOutputs(),
  },
]

/**
 * 按接口编号取接口档案：命中已登记编号取专属配置，
 * 未登记编号返回以编号为标识的通用模板（接口地址含编号，便于辨识）。
 */
export function getInterfaceProfile(interfaceNo?: string): InterfaceProfile {
  const no = String(interfaceNo || '').trim()
  const hit = INTERFACE_PROFILES.find((p) => p.interfaceNo.toUpperCase() === no.toUpperCase())
  if (hit) return hit
  return {
    interfaceNo: no,
    interfaceName: `接口 ${no}`,
    apiUrl: `https://api.provider.com/v1/query?interfaceNo=${no}`,
    requestMethod: 'POST',
    inputParams: verifyInputs(),
    outputParams: [
      { name: 'result', type: 'string', required: true, description: '接口返回结果' },
      { name: 'requestId', type: 'string', required: false, description: '请求流水号' },
    ],
  }
}
