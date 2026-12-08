import type { components } from '../generated/openapi.types';

export interface Warehouse {
  id: string;
  tenantId: string;
  branchId: string;
  name: string;
  description?: string | null;
  isDefault: boolean;
  isActive: boolean;
  createdAtUtc: string;
  updatedAtUtc?: string | null;
}

// Request derivado del contrato OpenAPI v1 (ADR 0016): isDefault es obligatorio.
export type CreateWarehouseRequest = components['schemas']['CreateWarehouseRequest'];

export interface UpdateWarehouseRequest {
  id: string;
  name: string;
  description?: string | null;
}
