import type { SupplierListQuery, SupplierSummaryDto } from '@nalunpos/shared/data-access';

/** Valor de filtro sin restricción (sin filtro) usado por selects y pestañas. */
export const ALL_FILTER_VALUE = 'all' as const;

/** Estado seleccionado en los filtros rápidos del listado de proveedores. */
export type SupplierStatusFilter = 'all' | 'Active' | 'Inactive';

/** Estados canónicos soportados por el filtro `isActive` del API. */
export type SupplierStatus = Exclude<SupplierStatusFilter, 'all'>;

export const SUPPLIER_STATUSES: readonly SupplierStatus[] = ['Active', 'Inactive'];

export const SUPPLIER_STATUS_LABELS: Record<SupplierStatus, string> = {
  Active: 'Activos',
  Inactive: 'Inactivos',
};

/**
 * Contadores normalizados a `number` para operar en la UI.
 * El contrato serializa los enteros como `number | string`; esta vista elimina
 * la ambigüedad una sola vez, en el límite del feature.
 */
export interface SupplierSummaryCounters {
  total: number;
  active: number;
  inactive: number;
}

export function isSupplierStatusFilter(value: string): value is SupplierStatusFilter {
  return value === ALL_FILTER_VALUE || SUPPLIER_STATUSES.some((status) => status === value);
}

export function toSupplierIsActiveFilter(filter: SupplierStatusFilter): boolean | undefined {
  if (filter === 'Active') return true;
  if (filter === 'Inactive') return false;
  return undefined;
}

export function toSupplierSummaryCounters(summary: SupplierSummaryDto): SupplierSummaryCounters {
  return {
    total: Number(summary.total),
    active: Number(summary.active),
    inactive: Number(summary.inactive),
  };
}

/** Construye la query del listado: filtros y paginación viajan en un solo objeto. */
export function buildSupplierListQuery(
  pageIndex: number,
  pageSize: number,
  searchTerm: string,
  statusFilter: SupplierStatusFilter,
): SupplierListQuery {
  const trimmedSearchTerm = searchTerm.trim();
  const isActive = toSupplierIsActiveFilter(statusFilter);

  return {
    PageNumber: pageIndex + 1,
    PageSize: pageSize,
    ...(trimmedSearchTerm.length > 0 ? { SearchTerm: trimmedSearchTerm } : {}),
    ...(isActive !== undefined ? { IsActive: isActive } : {}),
  };
}
