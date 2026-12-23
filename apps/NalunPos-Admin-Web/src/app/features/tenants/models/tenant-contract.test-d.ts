// =============================================================================
// tenant-contract.test-d.ts
// Verificación estática y de contrato en tiempo de pruebas de tipos entre el
// modelo de Tenants del frontend y el schema generado desde OpenAPI v1.
// =============================================================================

import { describe, it, expectTypeOf } from 'vitest';
import type {
  CreateTenantRequest,
  TenantDto,
  TenantListQuery,
  TenantStatus,
  TenantSummary,
} from './tenant.model';
import type { components, paths } from '@nalunpos/shared/data-access';

describe('Contrato OpenAPI v1 ↔ TenantDto y TenantStatus', () => {
  type OpenApiTenantDto = components['schemas']['TenantDto'];
  type OpenApiTenantStatus = components['schemas']['TenantStatus'];
  type OpenApiCreateTenantRequest = components['schemas']['CreateTenantRequest'];

  it('debe coincidir el contrato de TenantDto con el schema OpenAPI v1', () => {
    expectTypeOf<TenantDto>().toEqualTypeOf<OpenApiTenantDto>();
    expectTypeOf<TenantDto>().toHaveProperty('id');
    expectTypeOf<TenantDto>().toHaveProperty('name');
    expectTypeOf<TenantDto>().toHaveProperty('documentNumber');
    expectTypeOf<TenantDto>().toHaveProperty('status');
    expectTypeOf<TenantDto>().toHaveProperty('createdAtUtc');
    expectTypeOf<TenantDto['status']>().toEqualTypeOf<OpenApiTenantStatus>();
  });

  it('debe coincidir el enum TenantStatus con los valores canónicos del backend', () => {
    expectTypeOf<TenantStatus>().toEqualTypeOf<'PendingProvisioning' | 'Active' | 'Suspended'>();
  });

  it('debe garantizar que GET /api/v1/platform/tenants retorne PagedResultOfTenantDto con items TenantDto', () => {
    type GetTenantsResponse =
      paths['/api/v1/platform/tenants']['get']['responses'][200]['content']['application/json'];
    expectTypeOf<GetTenantsResponse['items']>().toEqualTypeOf<OpenApiTenantDto[]>();
  });

  it('debe derivar CreateTenantRequest del schema OpenAPI v1 sin campos adicionales ni omitidos', () => {
    expectTypeOf<CreateTenantRequest>().toEqualTypeOf<OpenApiCreateTenantRequest>();
    expectTypeOf<keyof CreateTenantRequest>().toEqualTypeOf<
      'adminEmail' | 'adminPassword' | 'baseCurrency' | 'documentNumber' | 'name'
    >();
    expectTypeOf<CreateTenantRequest['name']>().toEqualTypeOf<string>();
    expectTypeOf<CreateTenantRequest['documentNumber']>().toEqualTypeOf<string>();
    expectTypeOf<CreateTenantRequest['baseCurrency']>().toEqualTypeOf<string>();
    expectTypeOf<CreateTenantRequest['adminEmail']>().toEqualTypeOf<string>();
    expectTypeOf<CreateTenantRequest['adminPassword']>().toEqualTypeOf<string>();
  });

  it('debe garantizar que POST /api/v1/platform/tenants acepte CreateTenantRequest', () => {
    type PostTenantsBody =
      paths['/api/v1/platform/tenants']['post']['requestBody']['content']['application/json'];
    expectTypeOf<PostTenantsBody>().toEqualTypeOf<OpenApiCreateTenantRequest>();
  });

  it('debe derivar la query del listado del contrato e incluir createdFrom/createdTo, status y sort', () => {
    type OpenApiGetTenantsQuery = paths['/api/v1/platform/tenants']['get']['parameters']['query'];
    expectTypeOf<TenantListQuery>().toEqualTypeOf<NonNullable<OpenApiGetTenantsQuery>>();
    expectTypeOf<TenantListQuery>().toHaveProperty('CreatedFrom');
    expectTypeOf<TenantListQuery>().toHaveProperty('CreatedTo');
    expectTypeOf<TenantListQuery>().toHaveProperty('Status');
    expectTypeOf<TenantListQuery>().toHaveProperty('Sort');
    expectTypeOf<TenantListQuery['CreatedFrom']>().toEqualTypeOf<string | undefined>();
    expectTypeOf<TenantListQuery['CreatedTo']>().toEqualTypeOf<string | undefined>();
  });

  it('debe derivar el resumen del contrato OpenAPI v1 sin campos inventados', () => {
    type OpenApiTenantSummary = components['schemas']['TenantSummaryDto'];
    expectTypeOf<TenantSummary>().toEqualTypeOf<OpenApiTenantSummary>();
    expectTypeOf<keyof TenantSummary>().toEqualTypeOf<
      'active' | 'createdThisMonth' | 'pendingProvisioning' | 'suspended' | 'total'
    >();
  });
});
