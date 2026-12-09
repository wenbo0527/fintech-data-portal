/**
 * 自助能力注册门户（P2）
 *
 * 业务方自助提交能力定义 → 自动校验 → owner 审批 → 发布到注册中心。
 * 防止绕过治理：所有能力必须走同一个入口，校验不过不允许提交。
 */
import { safeParseCapability } from './schema.js'
import type { Capability, CapabilityInput } from './schema.js'
import type { CapabilityRegistry } from './registry.js'

export type RegistrationStatus = 'pending' | 'approved' | 'rejected' | 'published'

export interface RegistrationRequest {
  id: string
  capability: CapabilityInput
  applicant: string
  owner: string
  submittedAt: number
  status: RegistrationStatus
  reviewNote?: string
  reviewedBy?: string
  reviewedAt?: number
}

export interface ValidationResult {
  valid: boolean
  errors: string[]
}

/** 校验注册申请：schema + owner 一致性 + 人工审查要点 */
export function validateRegistration(input: CapabilityInput): ValidationResult {
  const parsed = safeParseCapability(input)
  const errors: string[] = []

  if (!parsed.success) {
    for (const issue of parsed.error.issues) errors.push(`${issue.path.join('.')}: ${issue.message}`)
  }
  if (input.owner && input.owner.trim().length === 0) errors.push('owner 不能为空')

  return { valid: errors.length === 0, errors }
}

/** 自助注册门户：流程状态机，审批通过后才允许发布到注册中心 */
export class CapabilityPortal {
  private readonly requests = new Map<string, RegistrationRequest>()

  constructor(private readonly registry: CapabilityRegistry) {}

  submit(input: CapabilityInput, applicant: string): RegistrationRequest {
    const validation = validateRegistration(input)
    if (!validation.valid) {
      throw new Error(`注册校验失败: ${validation.errors.join('; ')}`)
    }
    if (this.registry.find(input.id)) {
      throw new Error(`能力已存在: ${input.id}`)
    }
    if (this.requests.has(input.id)) {
      throw new Error(`已有待审申请: ${input.id}`)
    }

    const request: RegistrationRequest = {
      id: input.id,
      capability: input,
      applicant,
      owner: input.owner,
      submittedAt: Date.now(),
      status: 'pending'
    }
    this.requests.set(input.id, request)
    return request
  }

  review(id: string, decision: 'approve' | 'reject', reviewer: string, note: string): RegistrationRequest {
    const request = this.requests.get(id)
    if (!request) throw new Error(`申请不存在: ${id}`)
    if (request.status !== 'pending') throw new Error(`申请已处理: ${id}`)

    request.status = decision === 'approve' ? 'approved' : 'rejected'
    request.reviewedBy = reviewer
    request.reviewedAt = Date.now()
    request.reviewNote = note
    return request
  }

  /** 审批通过后发布，能力进入注册中心，对 MCP Server 可见 */
  publish(id: string): Capability {
    const request = this.requests.get(id)
    if (!request) throw new Error(`申请不存在: ${id}`)
    if (request.status !== 'approved') throw new Error(`申请未审批通过: ${id}`)

    const capability = this.registry.register(request.capability)
    request.status = 'published'
    return capability
  }

  list(status?: RegistrationStatus): readonly RegistrationRequest[] {
    const all = [...this.requests.values()]
    return status ? all.filter(r => r.status === status) : all
  }

  get(id: string): RegistrationRequest | undefined {
    return this.requests.get(id)
  }
}
