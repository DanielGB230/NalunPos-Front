import type { components, paths } from '../generated/openapi.types';

// Contratos derivados de OpenAPI v1 (ADR 0016): sin DTOs escritos a mano.
export type CategoryDto = components['schemas']['CategoryDto'];
export type CategorySummaryDto = components['schemas']['CategorySummaryDto'];
export type CreateCategoryRequest = components['schemas']['CreateCategoryRequest'];
export type UpdateCategoryRequest = components['schemas']['UpdateCategoryRequest'];

// Query del listado derivada del contrato OpenAPI v1:
// SearchTerm, IsActive, CreatedFrom, CreatedTo, PageNumber y PageSize.
export type CategoryListQuery = NonNullable<
  paths['/api/v1/categories']['get']['parameters']['query']
>;
