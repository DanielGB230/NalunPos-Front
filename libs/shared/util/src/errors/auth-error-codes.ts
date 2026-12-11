// =============================================================================
// auth-error-codes.ts — @nalunpos/shared/util
// Catálogo único de códigos de error estables de autenticación y audiencia.
// =============================================================================

import type { AppError } from './app-error.interface';

export const AUTH_ERROR_CODES = {
  INVALID_SESSION: 'AUTH_INVALID_SESSION',
  INVALID_CREDENTIALS: 'Auth.InvalidCredentials',
  AUDIENCE_MISMATCH: 'Auth.AudienceMismatch',
  AUDIENCE_UNRESOLVED: 'Auth.AudienceUnresolved',
  TENANT_SUSPENDED: 'Tenant.Suspended',
  TENANT_NOT_ACTIVE: 'Tenant.NotActive',
} as const;

export type AuthErrorCode = (typeof AUTH_ERROR_CODES)[keyof typeof AUTH_ERROR_CODES];

export function isAppError(value: unknown): value is AppError {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const candidate = value as Partial<AppError>;
  return (
    typeof candidate.code === 'string' &&
    typeof candidate.message === 'string' &&
    typeof candidate.status === 'number' &&
    Number.isFinite(candidate.status)
  );
}
