import type { components } from '../generated/openapi.types';

// Contratos derivados de OpenAPI v1 (ADR 0016): sin DTOs escritos a mano.
export type ProductDto = components['schemas']['ProductDto'];
export type ProductSummaryDto = components['schemas']['ProductSummaryDto'];
export type CreateProductRequest = components['schemas']['CreateProductRequest'];
export type UpdateProductRequest = components['schemas']['UpdateProductRequest'];
export type UpdateProductPriceRequest = components['schemas']['UpdateProductPriceRequest'];
export type UnitOfMeasure = components['schemas']['UnitOfMeasure'];
