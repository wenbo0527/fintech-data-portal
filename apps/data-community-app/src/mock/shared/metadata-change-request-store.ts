/**
 * 在线表字段元数据变更申请（Mock 审批队列）
 * 在线表不允许绕过流程直接改元数据，先提交申请，由治理责任人通过后再应用。
 */
import { ref } from 'vue'

const STORAGE_KEY = 'dca-metadata-change-requests'

export interface MetadataChangeRequest {
  id: string
  tableName: string
  fieldName: string
  patch: Record<string, unknown>
  patchLabel: string
  status: 'pending' | 'approved' | 'rejected'
  createdAt: string
  applicant: string
}

function load (): MetadataChangeRequest[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) {return []}
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function persist () {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(changeRequests.value))
  } catch {
    // 无痕模式/配额不足时静默降级为仅内存
  }
}

export const changeRequests = ref<MetadataChangeRequest[]>(load())

export function submitChangeRequest (input: {
  tableName: string
  fieldName: string
  patch: Record<string, unknown>
  patchLabel: string
}): MetadataChangeRequest {
  const request: MetadataChangeRequest = {
    id: `CHG-${Date.now().toString(36)}`,
    ...input,
    status: 'pending',
    createdAt: new Date().toLocaleString('zh-CN', { hour12: false }),
    applicant: '数据工程师'
  }
  changeRequests.value = [...changeRequests.value, request]
  persist()
  return request
}

export function setRequestStatus (id: string, status: MetadataChangeRequest['status']) {
  changeRequests.value = changeRequests.value.map(r => (r.id === id ? { ...r, status } : r))
  persist()
}
