import type { components, paths } from '../generated/openapi.types';

// Contratos derivados de OpenAPI v1 (ADR 0016): sin DTOs escritos a mano.
export type SupplierDto = components['schemas']['SupplierDto'];
export type Supplier = SupplierDto;
export type SupplierSummaryDto = components['schemas']['SupplierSummaryDto'];
export type CreateSupplierRequest = components['schemas']['CreateSupplierRequest'];
export type UpdateSupplierRequest = components['schemas']['UpdateSupplierRequest'];

// Query del listado derivada del contrato OpenAPI v1:
// SearchTerm, IsActive, PageNumber y PageSize.
export type SupplierListQuery = NonNullable<
  paths['/api/v1/suppliers']['get']['parameters']['query']
>;
