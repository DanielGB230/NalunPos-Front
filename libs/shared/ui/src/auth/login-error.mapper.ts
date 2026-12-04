// =============================================================================
// login-error.mapper — Traduccion de fallos de autenticacion a mensajes de UI
// Responsabilidad unica: convertir errores tecnicos en mensajes accionables para
// la persona usuaria, sin filtrar detalles internos del backend ni estado de la
// cuenta. Contrato 401: un unico codigo generico para credenciales invalidas,
// inexistentes, inactivas o bloqueadas (ADR 0023 / anti-enumeracion).
// =============================================================================

export type LoginErrorKind =
  | 'invalid-credentials'
  | 'invalid-session'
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

interface LoginErrorLike {
  readonly status?: unknown;
  readonly code?: unknown;
  readonly retryAfterSeconds?: unknown;
}

export function mapLoginError(error: unknown): LoginErrorView {
  const status = readOptionalNumber(error, 'status');
  const code = readOptionalString(error, 'code');

  if (code === 'AUTH_INVALID_SESSION') {
    return { kind: 'invalid-session', message: LOGIN_INVALID_SESSION_MESSAGE };
  }

  if (status === 401) {
    return { kind: 'invalid-credentials', message: LOGIN_INVALID_CREDENTIALS_MESSAGE };
  }

  if (status === 403 || code === 'Tenant.Suspended' || code === 'Tenant.NotActive') {
    return { kind: 'tenant-access', message: LOGIN_TENANT_ACCESS_MESSAGE };
  }

  if (status === 429) {
    const retryAfterSeconds = normalizeRetryAfter(readOptionalNumber(error, 'retryAfterSeconds'));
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

function readOptionalNumber(error: unknown, key: keyof LoginErrorLike): number | undefined {
  if (typeof error !== 'object' || error === null) {
    return undefined;
  }

  const value = (error as LoginErrorLike)[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function readOptionalString(error: unknown, key: keyof LoginErrorLike): string | undefined {
  if (typeof error !== 'object' || error === null) {
    return undefined;
  }

  const value = (error as LoginErrorLike)[key];
  return typeof value === 'string' ? value : undefined;
}
