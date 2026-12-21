// =============================================================================
// product-error.mapper — Traducción de errores tipados del catálogo de productos
// a mensajes accionables para el formulario. Usa el catálogo de códigos estable
// (sin strings de código sueltos) y conserva el mensaje del backend como fallback.
// =============================================================================

import { PRODUCT_ERROR_CODES, type AppError } from '@nalunpos/shared/util';

export const PRODUCT_SKU_DUPLICATE_MESSAGE =
  'Ya existe un producto con ese SKU. Usa un código distinto o deja el campo vacío para que se genere automáticamente.';

export const PRODUCT_SKU_GENERATION_EXHAUSTED_MESSAGE =
  'No se pudo generar el SKU automáticamente porque se agotó la secuencia del catálogo. Escribe un SKU manual para continuar.';

export function resolveProductErrorMessage(error: AppError, fallback: string): string {
  if (error.code === PRODUCT_ERROR_CODES.SKU_ALREADY_EXISTS) {
    return PRODUCT_SKU_DUPLICATE_MESSAGE;
  }

  if (error.code === PRODUCT_ERROR_CODES.SKU_GENERATION_EXHAUSTED) {
    return PRODUCT_SKU_GENERATION_EXHAUSTED_MESSAGE;
  }

  return error.message || fallback;
}
