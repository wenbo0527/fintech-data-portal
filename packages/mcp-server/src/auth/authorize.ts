import { isWriteScope } from '@app/capability-registry'
import type { Capability } from '@app/capability-registry'
import type { AuthorizationDecision } from './errors.js'
import type { AuthContext } from './types.js'

export interface AuthorizeRequest {
  capability: Capability
  context: AuthContext
  /** 调用方显式指定的 dry_run；未指定时沿用能力定义 */
  dryRun?: boolean
  /** 真实写操作必须携带的二次确认标记（human-in-the-loop） */
  confirmed?: boolean
}

/**
 * per-tool scope 授权 + 写操作门禁
 *
 * 1. 废弃能力一律拒绝，引导使用替代能力
 * 2. token 必须具备能力声明的全部 scope（最小权限）
 * 3. 写类能力默认 dry_run；关闭 dry_run 必须 confirmed=true
 */
export function authorize(req: AuthorizeRequest): AuthorizationDecision {
  const { capability, context } = req

  if (capability.deprecated) {
    return {
      allowed: false,
      code: 'CAPABILITY_DEPRECATED',
      message: `能力 ${capability.id} 已废弃，请改用 ${capability.replacement ?? '替代能力'}`
    }
  }

  const missing = capability.requiredScopes.filter(
    scope => !context.scopes.includes(scope)
  )
  if (missing.length > 0) {
    return {
      allowed: false,
      code: 'INSUFFICIENT_SCOPE',
      message: `权限不足：缺少 scope ${missing.join(', ')}`
    }
  }

  const effectiveDryRun = req.dryRun ?? capability.dryRun
  const needsWriteScope = capability.requiredScopes.some(isWriteScope)
  const isWriteCapability = needsWriteScope || capability.layer === 'L4'

  if (isWriteCapability && !effectiveDryRun && req.confirmed !== true) {
    return {
      allowed: false,
      code: 'CONFIRMATION_REQUIRED',
      message: '写操作必须显式确认（confirmed=true），或保持 dry_run=true 仅预览'
    }
  }

  return { allowed: true, effectiveDryRun }
}
