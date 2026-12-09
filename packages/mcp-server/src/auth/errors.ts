export type AuthErrorCode =
  | 'MALFORMED_TOKEN'
  | 'UNSUPPORTED_ALG'
  | 'INVALID_SIGNATURE'
  | 'INVALID_ISSUER'
  | 'TOKEN_PASSTHROUGH_FORBIDDEN'
  | 'TOKEN_EXPIRED'
  | 'TOKEN_NOT_YET_VALID'
  | 'INVALID_CLAIMS'

export class AuthError extends Error {
  constructor(
    public readonly code: AuthErrorCode,
    message?: string
  ) {
    super(message ?? code)
    this.name = 'AuthError'
  }
}

export type AuthorizationErrorCode =
  | 'CAPABILITY_DEPRECATED'
  | 'INSUFFICIENT_SCOPE'
  | 'CONFIRMATION_REQUIRED'

export interface AuthorizationDenied {
  allowed: false
  code: AuthorizationErrorCode
  message: string
}

export interface AuthorizationAllowed {
  allowed: true
  effectiveDryRun: boolean
}

export type AuthorizationDecision = AuthorizationAllowed | AuthorizationDenied
