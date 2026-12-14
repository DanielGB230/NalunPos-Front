// =============================================================================
// product-error.mapper — Traducción de errores tipados del catálogo de productos
// a mensajes accionables para el formulario. Usa el catálogo de códigos estable
// (sin strings de código sueltos) y conserva el mensaje del backend como fallback.
// =============================================================================

import { PRODUCT_ERROR_CODES, type AppError } from '@nalunpos/shared/util';

export const PRODUCT_SKU_DUPLICATE_MESSAGE =
  'Ya existe un producto con ese SKU. Usa un código distinto o deja el campo vacío para que se genere automáticamente.';

export const PRODUCT_SKU_IMMUTABLE_MESSAGE =
  'El SKU no se puede modificar una vez creado el producto.';

export function resolveProductErrorMessage(error: AppError, fallback: string): string {
  if (error.code === PRODUCT_ERROR_CODES.SKU_ALREADY_EXISTS) {
    return PRODUCT_SKU_DUPLICATE_MESSAGE;
  }

  if (error.code === PRODUCT_ERROR_CODES.SKU_IMMUTABLE) {
    return PRODUCT_SKU_IMMUTABLE_MESSAGE;
  }

  return error.message || fallback;
}
