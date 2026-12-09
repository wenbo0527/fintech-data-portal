/**
 * Scope 权限模型
 *
 * 每个 MCP 工具声明所需 scope，token 必须携带全部 scope 才可调用。
 * 角色与 scope 的映射在此集中维护，避免散落在各工具实现中。
 */

export const SCOPES = [
  'asset:read',
  'metric:read',
  'lineage:read',
  'search:read',
  'customer:read',
  'query:execute',
  'report:execute',
  'permission:write',
  'quality:write',
  'alert:ack'
] as const

export type Scope = (typeof SCOPES)[number]

/** 写入类 scope —— 需要 human-in-the-loop 与审计 */
export const WRITE_SCOPES: ReadonlySet<Scope> = new Set<Scope>([
  'permission:write',
  'quality:write',
  'alert:ack',
  'query:execute',
  'report:execute'
])

export type UserRole =
  | 'data_engineer'
  | 'data_admin'
  | 'risk_analyst'
  | 'risk_manager'
  | 'loan_manager'
  | 'operation_lead'
  | 'marketing_lead'
  | 'product_manager'
  | 'finance_lead'
  | 'admin'

const READ_SCOPES: Scope[] = [
  'asset:read',
  'metric:read',
  'lineage:read',
  'search:read'
]

/** 角色 → scope 映射（对应 roles.ts 的 10 个角色） */
export const ROLE_SCOPES: Record<UserRole, readonly Scope[]> = {
  data_engineer: [...READ_SCOPES, 'quality:write'],
  data_admin: [...READ_SCOPES, 'customer:read', 'permission:write', 'quality:write', 'alert:ack'],
  risk_analyst: [...READ_SCOPES, 'customer:read', 'query:execute'],
  risk_manager: [...READ_SCOPES, 'customer:read', 'query:execute', 'report:execute'],
  loan_manager: [...READ_SCOPES, 'customer:read', 'query:execute'],
  operation_lead: [...READ_SCOPES, 'customer:read', 'query:execute'],
  marketing_lead: [...READ_SCOPES, 'customer:read', 'query:execute'],
  product_manager: [...READ_SCOPES, 'customer:read', 'query:execute'],
  finance_lead: [...READ_SCOPES, 'customer:read', 'query:execute', 'report:execute'],
  admin: [...SCOPES]
}

export function scopesForRoles(roles: readonly UserRole[]): Scope[] {
  const result = new Set<Scope>()
  for (const role of roles) {
    for (const scope of ROLE_SCOPES[role] ?? []) {
      result.add(scope)
    }
  }
  return [...result]
}

export function isScope(value: string): value is Scope {
  return (SCOPES as readonly string[]).includes(value)
}

export function isWriteScope(scope: Scope): boolean {
  return WRITE_SCOPES.has(scope)
}
