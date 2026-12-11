// =============================================================================
// login-error.mapper — Traducción de fallos de autenticación a mensajes de UI
// Responsabilidad única: convertir errores tipados (AppError) en mensajes
// accionables para la persona usuaria, sin filtrar detalles internos del backend
// ni estado de la cuenta (ADR 0023 / anti-enumeración).
// =============================================================================

import { AUTH_ERROR_CODES, isAppError, type AppError } from '@nalunpos/shared/util';

export type LoginErrorKind =
  | 'invalid-credentials'
  | 'invalid-session'
  | 'audience-mismatch'
  | 'audience-unresolved'
  | 'tenant-access'
  | 'rate-limited'
  | 'network'
  | 'unknown';

export interface LoginErrorView {
  readonly kind: LoginErrorKind;
  readonly message: string;
  readonly retryAfterSeconds?: number;
}

export const LOGIN_INVALID_CREDENTIALS_MESSAGE =
  'El correo o la contraseña no son correctos. Verifica tus datos e inténtalo de nuevo.';

export const LOGIN_AUDIENCE_MISMATCH_MESSAGE = 'Esta cuenta no pertenece a este panel';

export const LOGIN_AUDIENCE_UNRESOLVED_MESSAGE =
  'No se pudo validar el origen de esta aplicación para iniciar sesión. Verifica el acceso o recarga la página.';

export const LOGIN_TENANT_ACCESS_MESSAGE =
  'El acceso de tu empresa está suspendido o pendiente de activación. Contacta al administrador de tu organización.';

export const LOGIN_INVALID_SESSION_MESSAGE =
  'No fue posible iniciar sesión. Verifica tus credenciales e intenta de nuevo.';

export const LOGIN_NETWORK_MESSAGE =
  'No fue posible conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.';

export const LOGIN_RATE_LIMIT_MESSAGE =
  'Demasiados intentos de acceso. Espera unos segundos antes de volver a intentarlo.';

export const LOGIN_UNKNOWN_MESSAGE =
  'No fue posible iniciar sesión. Inténtalo de nuevo en unos instantes.';

export const DEFAULT_RETRY_AFTER_SECONDS = 60;

const MAX_RETRY_AFTER_SECONDS = 3600;

export function mapLoginError(error: unknown): LoginErrorView {
  const normalized = toPartialAppError(error);
  const status = normalized?.status;
  const code = normalized?.code;

  if (code === AUTH_ERROR_CODES.INVALID_SESSION) {
    return { kind: 'invalid-session', message: LOGIN_INVALID_SESSION_MESSAGE };
  }

  if (code === AUTH_ERROR_CODES.AUDIENCE_MISMATCH) {
    return { kind: 'audience-mismatch', message: LOGIN_AUDIENCE_MISMATCH_MESSAGE };
  }

  if (code === AUTH_ERROR_CODES.AUDIENCE_UNRESOLVED) {
    return { kind: 'audience-unresolved', message: LOGIN_AUDIENCE_UNRESOLVED_MESSAGE };
  }

  if (status === 401) {
    return { kind: 'invalid-credentials', message: LOGIN_INVALID_CREDENTIALS_MESSAGE };
  }

  if (
    code === AUTH_ERROR_CODES.TENANT_SUSPENDED ||
    code === AUTH_ERROR_CODES.TENANT_NOT_ACTIVE ||
    status === 403
  ) {
    return { kind: 'tenant-access', message: LOGIN_TENANT_ACCESS_MESSAGE };
  }

  if (status === 429) {
    const retryAfterSeconds = normalizeRetryAfter(normalized?.retryAfterSeconds);
    return {
      kind: 'rate-limited',
      message: LOGIN_RATE_LIMIT_MESSAGE,
      retryAfterSeconds,
    };
  }

  if (status === 0) {
    return { kind: 'network', message: LOGIN_NETWORK_MESSAGE };
  }

  return { kind: 'unknown', message: LOGIN_UNKNOWN_MESSAGE };
}

function toPartialAppError(error: unknown): Partial<AppError> | null {
  if (isAppError(error)) {
    return error;
  }

  if (typeof error !== 'object' || error === null) {
    return null;
  }

  const candidate = error as Partial<Record<keyof AppError, unknown>>;
  return {
    code: typeof candidate.code === 'string' ? candidate.code : undefined,
    status:
      typeof candidate.status === 'number' && Number.isFinite(candidate.status)
        ? candidate.status
        : undefined,
    retryAfterSeconds:
      typeof candidate.retryAfterSeconds === 'number' &&
      Number.isFinite(candidate.retryAfterSeconds)
        ? candidate.retryAfterSeconds
        : undefined,
  };
}

function normalizeRetryAfter(value: number | undefined): number {
  if (value === undefined || !Number.isFinite(value)) {
    return DEFAULT_RETRY_AFTER_SECONDS;
  }

  const seconds = Math.ceil(value);
  if (seconds <= 0) {
    return 1;
  }

  return Math.min(seconds, MAX_RETRY_AFTER_SECONDS);
}
