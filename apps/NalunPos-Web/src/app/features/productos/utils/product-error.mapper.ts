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

export const PRODUCT_INITIAL_STOCK_INVALID_MESSAGE =
  'El stock inicial debe ser mayor a 0. Corrige la cantidad o deja el campo vacío.';

export const PRODUCT_INITIAL_STOCK_WAREHOUSE_NOT_FOUND_MESSAGE =
  'No hay un almacén activo por defecto en el tenant. Configura uno en Inventario antes de registrar stock inicial.';

export const PRODUCT_INITIAL_STOCK_FORBIDDEN_MESSAGE =
  'No tienes permiso para registrar stock inicial. Crea el producto sin stock inicial o solicita el permiso de ajuste de inventario.';

export const PRODUCT_INVALID_TENANT_MESSAGE =
  'No se pudo determinar el tenant activo para registrar el stock inicial. Vuelve a iniciar sesión.';

export function resolveProductErrorMessage(error: AppError, fallback: string): string {
  if (error.code === PRODUCT_ERROR_CODES.SKU_ALREADY_EXISTS) {
    return PRODUCT_SKU_DUPLICATE_MESSAGE;
  }

  if (error.code === PRODUCT_ERROR_CODES.SKU_GENERATION_EXHAUSTED) {
    return PRODUCT_SKU_GENERATION_EXHAUSTED_MESSAGE;
  }

  if (error.code === PRODUCT_ERROR_CODES.INITIAL_STOCK_INVALID) {
    return PRODUCT_INITIAL_STOCK_INVALID_MESSAGE;
  }

  if (error.code === PRODUCT_ERROR_CODES.INITIAL_STOCK_WAREHOUSE_NOT_FOUND) {
    return PRODUCT_INITIAL_STOCK_WAREHOUSE_NOT_FOUND_MESSAGE;
  }

  if (error.code === PRODUCT_ERROR_CODES.INITIAL_STOCK_FORBIDDEN) {
    return PRODUCT_INITIAL_STOCK_FORBIDDEN_MESSAGE;
  }

  if (error.code === PRODUCT_ERROR_CODES.INVALID_TENANT) {
    return PRODUCT_INVALID_TENANT_MESSAGE;
  }

  return error.message || fallback;
}
