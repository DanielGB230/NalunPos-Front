// =============================================================================
// tenant-error.mapper — Traducción de errores tipados del aprovisionamiento de
// tenants a mensajes accionables para el formulario. Usa el catálogo de códigos
// estable (sin strings de código sueltos) y conserva el mensaje del backend
// como fallback.
// =============================================================================

import { TENANT_ERROR_CODES, type AppError } from '@nalunpos/shared/util';

export const TENANT_BASE_CURRENCY_REQUIRED_MESSAGE =
  'Selecciona la moneda base del tenant. Este campo es obligatorio.';

export const TENANT_BASE_CURRENCY_INVALID_MESSAGE =
  'La moneda base seleccionada no es un código ISO 4217 válido. Elige una moneda de la lista.';

export const TENANT_ALREADY_EXISTS_MESSAGE =
  'Ya existe un tenant con ese nombre o identificación fiscal. Verifica los datos antes de reintentar.';

export function resolveTenantErrorMessage(error: AppError, fallback: string): string {
  if (error.code === TENANT_ERROR_CODES.BASE_CURRENCY_INVALID) {
    return TENANT_BASE_CURRENCY_INVALID_MESSAGE;
  }

  if (error.code === TENANT_ERROR_CODES.BASE_CURRENCY_REQUIRED) {
    return TENANT_BASE_CURRENCY_REQUIRED_MESSAGE;
  }

  if (error.code === TENANT_ERROR_CODES.ALREADY_EXISTS) {
    return TENANT_ALREADY_EXISTS_MESSAGE;
  }

  return error.message || fallback;
}
