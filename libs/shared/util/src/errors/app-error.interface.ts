// =============================================================================
// app-error.interface.ts — @nalunpos/shared/util
// Modelos unificados de error HTTP (RFC 9457 ProblemDetails y AppError)
// compartidos entre data-access, auth y UI sin romper fronteras Nx.
// =============================================================================

export interface ProblemDetails {
  readonly type?: string;
  readonly title: string;
  readonly status: number;
  readonly detail?: string;
  readonly instance?: string;
  readonly errors?: Record<string, string[]>;
  /** Código de error de dominio RFC 9457 expuesto por el backend (ADR 0023). */
  readonly code?: string;
}

export interface AppError {
  readonly code: string;
  readonly message: string;
  readonly status: number;
  readonly details?: Record<string, string[]>;
  /** Segundos indicados por el servidor en `Retry-After` (429) para reintentar. */
  readonly retryAfterSeconds?: number;
}
