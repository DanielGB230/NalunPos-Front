// =============================================================================
// errorInterceptor — NalunPos Data Access
// Captura respuestas de error HTTP (400, 401, 403, 404, 500) y traduce el formato
// RFC 9457 (ProblemDetails de .NET) a objetos AppError fuertemente tipados.
// El código de dominio se toma de la extensión `code`; `type` nunca se usa como código.
// =============================================================================

import type { HttpInterceptorFn, HttpErrorResponse } from '@angular/common/http';
import { catchError, throwError } from 'rxjs';
import type { AppError, ProblemDetails } from '../models/app-error.model';

export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  return next(req).pipe(
    catchError((error: HttpErrorResponse) => {
      const appError: AppError = parseHttpError(error);
      return throwError(() => appError);
    }),
  );
};

function parseHttpError(error: HttpErrorResponse): AppError {
  const retryAfterSeconds = parseRetryAfterSeconds(error.headers.get('Retry-After'));

  if (error.error && typeof error.error === 'object') {
    const problem = error.error as ProblemDetails;
    return {
      code: problem.code ?? `HTTP_${error.status}`,
      message: getSafeMessage(error.status, problem),
      status: error.status,
      details: problem.errors,
      retryAfterSeconds,
    };
  }

  return {
    code: `HTTP_${error.status}`,
    message: getFallbackMessage(error.status),
    status: error.status,
    retryAfterSeconds,
  };
}

/**
 * 403 y 409 son errores de autorización/estado: el `detail` del backend puede
 * exponer información interna del dominio y nunca se presenta al usuario.
 * Los 5xx tampoco reenvían `detail`/`title`: un fallo del servidor no debe
 * filtrar stack traces, SQL ni nombres de recursos internos.
 * El `code` estable de ProblemDetails se conserva para la lógica de la app.
 */
function getSafeMessage(status: number, problem: ProblemDetails): string {
  if (status >= 500 || status === 403 || status === 409) {
    return getFallbackMessage(status);
  }
  return problem.detail || problem.title || getFallbackMessage(status);
}

function parseRetryAfterSeconds(header: string | null): number | undefined {
  if (header === null || header.trim() === '') {
    return undefined;
  }

  const seconds = Number(header);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.ceil(seconds);
  }

  const retryAt = Date.parse(header);
  if (Number.isNaN(retryAt)) {
    return undefined;
  }

  return Math.max(0, Math.ceil((retryAt - Date.now()) / 1000));
}

function getFallbackMessage(status: number): string {
  switch (status) {
    case 400:
      return 'La solicitud contiene datos inválidos.';
    case 401:
      return 'Credenciales inválidas o sesión expirada.';
    case 403:
      return 'No tienes permisos para realizar esta acción.';
    case 404:
      return 'El recurso solicitado no fue encontrado.';
    case 409:
      return 'La operación entra en conflicto con el estado actual del recurso.';
    case 429:
      return 'Demasiadas solicitudes. Inténtalo de nuevo más tarde.';
    case 500:
      return 'Error interno del servidor. Por favor intenta más tarde.';
    case 0:
      return 'No fue posible conectar con el servidor. Verifica tu conexión.';
    default:
      return 'Ocurrió un error inesperado al procesar la solicitud.';
  }
}
