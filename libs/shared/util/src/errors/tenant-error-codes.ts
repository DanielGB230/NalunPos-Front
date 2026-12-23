// =============================================================================
// tenant-error-codes.ts — @nalunpos/shared/util
// Catálogo único de códigos de error estables de aprovisionamiento de tenants
// (ADR 0043 backend). Evita comparar códigos con strings literales sueltos.
// =============================================================================

export const TENANT_ERROR_CODES = {
  BASE_CURRENCY_REQUIRED: 'Tenant.BaseCurrencyRequired',
  BASE_CURRENCY_INVALID: 'Tenant.BaseCurrencyInvalid',
  ALREADY_EXISTS: 'Tenant.AlreadyExists',
  INVALID: 'Tenant.Invalid',
} as const;

export type TenantErrorCode = (typeof TENANT_ERROR_CODES)[keyof typeof TENANT_ERROR_CODES];
