import type { CategorySummaryDto } from '@nalunpos/shared/data-access';

/** Estado seleccionado en los filtros rápidos y avanzados del listado. */
export type CategoryStatusFilter = 'all' | 'Active' | 'Inactive';

/** Estados canónicos soportados por el filtro `isActive` del API. */
export type CategoryStatus = Exclude<CategoryStatusFilter, 'all'>;

export const CATEGORY_STATUSES: readonly CategoryStatus[] = ['Active', 'Inactive'];

export const CATEGORY_STATUS_LABELS: Record<CategoryStatus, string> = {
  Active: 'Activas',
  Inactive: 'Inactivas',
};

/**
 * Contadores normalizados a `number` para operar en la UI.
 * El contrato serializa los enteros como `number | string`; esta vista elimina la
 * ambigüedad una sola vez, en el límite del feature.
 */
export interface CategorySummaryCounters {
  total: number;
  active: number;
  inactive: number;
  createdThisMonth: number;
}

export function toCategorySummaryCounters(summary: CategorySummaryDto): CategorySummaryCounters {
  return {
    total: Number(summary.total),
    active: Number(summary.active),
    inactive: Number(summary.inactive),
    createdThisMonth: Number(summary.createdThisMonth),
  };
}
