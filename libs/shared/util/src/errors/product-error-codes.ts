// =============================================================================
// product-error-codes.ts — @nalunpos/shared/util
// Catálogo único de códigos de error estables del catálogo de productos (ADR 0042 API).
// Evita comparar códigos con strings literales sueltos en componentes y mappers.
// =============================================================================

export const PRODUCT_ERROR_CODES = {
  SKU_ALREADY_EXISTS: 'Product.SkuAlreadyExists',
  SKU_GENERATION_EXHAUSTED: 'Product.SkuGenerationExhausted',
} as const;

export type ProductErrorCode = (typeof PRODUCT_ERROR_CODES)[keyof typeof PRODUCT_ERROR_CODES];
