import type {
  components,
  paths,
  TenantDto,
  TenantListSort,
  TenantStatus,
  TenantSummaryDto,
} from '@nalunpos/shared/data-access';

export type { TenantDto, TenantListSort, TenantStatus, TenantSummaryDto };

// Query del listado derivada del contrato OpenAPI v1 (ADR 0016).
// Incluye SearchTerm, Status, Sort, CreatedFrom, CreatedTo, PageNumber y PageSize.
export type TenantListQuery = NonNullable<
  paths['/api/v1/platform/tenants']['get']['parameters']['query']
>;

// Resumen agregado del listado de Tenants derivado del contrato OpenAPI v1 (ADR 0016).
export type TenantSummary = components['schemas']['TenantSummaryDto'];

/**
 * Contadores normalizados a `number` para operar en la UI.
 * El contrato serializa los enteros como `number | string`; esta vista elimina la
 * ambigüedad una sola vez, en el límite del feature.
 */
export interface TenantSummaryCounters {
  total: number;
  active: number;
  pendingProvisioning: number;
  suspended: number;
  createdThisMonth: number;
}

export function toTenantSummaryCounters(summary: TenantSummary): TenantSummaryCounters {
  return {
    total: Number(summary.total),
    active: Number(summary.active),
    pendingProvisioning: Number(summary.pendingProvisioning),
    suspended: Number(summary.suspended),
    createdThisMonth: Number(summary.createdThisMonth),
  };
}

// Request de creación derivado del contrato OpenAPI v1 (ADR 0016).
// No se declara a mano: cualquier cambio del backend se refleja al regenerar tipos.
export type CreateTenantRequest = components['schemas']['CreateTenantRequest'];

// Request de edición y de cambio de estado derivados del contrato OpenAPI v1 (ADR 0016).
export type UpdateTenantRequest = components['schemas']['UpdateTenantRequest'];
export type ChangeTenantStatusRequest = components['schemas']['ChangeStatusRequest'];

// Mapa tipado de etiquetas legibles en español (separadas del valor técnico)
export const TENANT_STATUS_LABELS: Record<TenantStatus, string> = {
  Active: 'Activo',
  PendingProvisioning: 'Aprovisionando',
  Suspended: 'Suspendido',
};

// Etiquetas de orden servido por el backend (orden determinista con desempate por Id).
export const TENANT_LIST_SORT_LABELS: Record<TenantListSort, string> = {
  CreatedDesc: 'Más recientes',
  CreatedAsc: 'Más antiguos',
  NameAsc: 'Nombre (A-Z)',
};

// Configuración tipada de insignias de estado para la UI (elimina comparaciones con strings sueltos)
export interface TenantStatusBadgeConfig {
  label: string;
  badgeClass: string;
  dotClass: string;
  avatarClass: string;
}

export const TENANT_STATUS_BADGE_CONFIG: Record<TenantStatus, TenantStatusBadgeConfig> = {
  Active: {
    label: 'Activo / En Línea',
    badgeClass: 'bg-[#EEF5FE] text-[#2A5BC7] border-[#92AAE7]',
    dotClass: 'bg-[#2A5BC7]',
    avatarClass:
      'bg-linear-to-tr from-[#687FE5] to-[#C5D2F8] text-white border border-white shrink-0',
  },
  PendingProvisioning: {
    label: 'Aprovisionando',
    badgeClass: 'bg-[#FDF2F7] text-[#9B2C67] border-[#E8A0BF]',
    dotClass: 'bg-[#9B2C67]',
    avatarClass:
      'bg-linear-to-tr from-[#E8A0BF] to-[#FCE7F0] text-[#9B2C67] border border-white/80 shrink-0',
  },
  Suspended: {
    label: 'Suspendido',
    badgeClass: 'bg-[#F3F4F6] text-[#4B5563] border-[#D1D5DB]',
    dotClass: 'bg-[#6B7280]',
    avatarClass:
      'bg-linear-to-tr from-[#9CA3AF] to-[#E5E7EB] text-[#374151] border border-white/80 shrink-0',
  },
};
