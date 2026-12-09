import type { components } from '../generated/openapi.types';

// Contratos derivados de OpenAPI v1 (ADR 0016): sin DTOs escritos a mano.
export type CategoryDto = components['schemas']['CategoryDto'];
export type CreateCategoryRequest = components['schemas']['CreateCategoryRequest'];
export type UpdateCategoryRequest = components['schemas']['UpdateCategoryRequest'];
