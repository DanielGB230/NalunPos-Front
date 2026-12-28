import type { CategoryDto, ProductDto, ProductSummaryDto } from '@nalunpos/shared/data-access';

/** Valor de filtro sin restricción (sin filtro) usado por selects y pestañas. */
export const ALL_FILTER_VALUE = 'all' as const;

/** Estado seleccionado en los filtros rápidos del listado de productos. */
export type ProductStatusFilter = 'all' | 'Active' | 'Inactive';

/** Estados canónicos soportados por el filtro `isActive` del API. */
export type ProductStatus = Exclude<ProductStatusFilter, 'all'>;

export const PRODUCT_STATUSES: readonly ProductStatus[] = ['Active', 'Inactive'];

export const PRODUCT_STATUS_LABELS: Record<ProductStatus, string> = {
  Active: 'Activos',
  Inactive: 'Inactivos',
};

/** Fila presentada en la tabla de productos, enriquecida con el nombre de su categoría. */
export interface ProductRow {
  product: ProductDto;
  categoryName: string;
}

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

export function isProductStatusFilter(value: string): value is ProductStatusFilter {
  return value === ALL_FILTER_VALUE || PRODUCT_STATUSES.some((status) => status === value);
}

export function toProductIsActiveFilter(filter: ProductStatusFilter): boolean | undefined {
  if (filter === 'Active') return true;
  if (filter === 'Inactive') return false;
  return undefined;
}

export function toProductCategoryIdFilter(categoryId: string): string | undefined {
  return categoryId === ALL_FILTER_VALUE ? undefined : categoryId;
}

/** Indica si ambos días locales están definidos y `Desde` es posterior a `Hasta`. */
export function hasInvertedProductCreatedRange(
  createdFromLocal: string,
  createdToLocal: string,
): boolean {
  return (
    createdFromLocal.length > 0 && createdToLocal.length > 0 && createdFromLocal > createdToLocal
  );
}

export function toProductRows(
  products: readonly ProductDto[],
  categories: readonly CategoryDto[],
): ProductRow[] {
  const categoryNames = new Map<string, string>();
  for (const category of categories) {
    categoryNames.set(category.id, category.name);
  }

  return products.map((product) => ({
    product,
    categoryName: categoryNames.get(product.categoryId) ?? 'Sin categoría',
  }));
}

export function toProductSummaryCounters(summary: ProductSummaryDto): ProductSummaryCounters {
  return {
    total: Number(summary.total),
    active: Number(summary.active),
    inactive: Number(summary.inactive),
  };
}
