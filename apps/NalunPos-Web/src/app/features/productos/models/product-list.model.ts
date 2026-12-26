import type { ProductSummaryDto } from '@nalunpos/shared/data-access';

/** Estado seleccionado en los filtros rápidos del listado de productos. */
export type ProductStatusFilter = 'all' | 'Active' | 'Inactive';

/** Estados canónicos soportados por el filtro `isActive` del API. */
export type ProductStatus = Exclude<ProductStatusFilter, 'all'>;

export const PRODUCT_STATUSES: readonly ProductStatus[] = ['Active', 'Inactive'];

export const PRODUCT_STATUS_LABELS: Record<ProductStatus, string> = {
  Active: 'Activos',
  Inactive: 'Inactivos',
};

/**
 * Contadores normalizados a `number` para operar en la UI.
 * El contrato serializa los enteros como `number | string`; esta vista elimina
 * la ambigüedad una sola vez, en el límite del feature.
 */
export interface ProductSummaryCounters {
  total: number;
  active: number;
  inactive: number;
}

export function toProductSummaryCounters(summary: ProductSummaryDto): ProductSummaryCounters {
  return {
    total: Number(summary.total),
    active: Number(summary.active),
    inactive: Number(summary.inactive),
  };
}
