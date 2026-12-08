import type { components } from '../generated/openapi.types';

export interface Supplier {
  id: string;
  name: string;
  contactName: string;
  email: string;
  phone: string;
  taxId: string;
  taxCountryCode: string;
  street: string;
  city: string;
  zipCode: string;
  country: string;
  isActive: boolean;
  createdAtUtc: string;
  updatedAtUtc?: string | null;
}

export type SupplierDto = Supplier;

// Requests derivados del contrato OpenAPI v1 (ADR 0016).
export type CreateSupplierRequest = components['schemas']['CreateSupplierRequest'];
export type UpdateSupplierRequest = components['schemas']['UpdateSupplierRequest'];
