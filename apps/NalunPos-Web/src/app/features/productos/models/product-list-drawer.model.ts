import type { CategoryDto } from '@nalunpos/shared/data-access';
import type { FilterDrawerConfig } from '@nalunpos/shared/ui';
import {
  ALL_FILTER_VALUE,
  PRODUCT_STATUSES,
  PRODUCT_STATUS_LABELS,
  type ProductStatusFilter,
} from './product-list.model';

/** Etiqueta de la sección del drawer que emite selecciones de estado. */
export const PRODUCT_DRAWER_STATUS_SECTION = 'Estado';
/** Etiqueta de la sección del drawer que emite selecciones de categoría. */
export const PRODUCT_DRAWER_CATEGORY_SECTION = 'Categoría';
/** Etiqueta de la sección del drawer para el rango de creación. */
export const PRODUCT_DRAWER_CREATED_SECTION = 'Fecha de alta';

export function buildProductListDrawerConfig(
  categories: readonly CategoryDto[],
  selectedStatusFilter: ProductStatusFilter,
  selectedCategoryId: string,
  createdFromLocal: string,
  createdToLocal: string,
): FilterDrawerConfig {
  return {
    title: 'Filtros Avanzados',
    sections: [
      {
        label: PRODUCT_DRAWER_STATUS_SECTION,
        type: 'select',
        selectOptions: [
          { label: 'Todos los estados', value: ALL_FILTER_VALUE },
          ...PRODUCT_STATUSES.map((status) => ({
            label: PRODUCT_STATUS_LABELS[status],
            value: status,
            ...(selectedStatusFilter === status ? { selected: true } : {}),
          })),
        ],
      },
      {
        label: PRODUCT_DRAWER_CATEGORY_SECTION,
        type: 'select',
        selectOptions: [
          { label: 'Todas', value: ALL_FILTER_VALUE },
          ...categories.map((category) => ({
            label: category.name,
            value: category.id,
            ...(selectedCategoryId === category.id ? { selected: true } : {}),
          })),
        ],
      },
      {
        label: PRODUCT_DRAWER_CREATED_SECTION,
        type: 'date-range',
        dateRangeConfig: {
          fromLabel: 'Desde',
          toLabel: 'Hasta',
          ...(createdFromLocal ? { from: createdFromLocal } : {}),
          ...(createdToLocal ? { to: createdToLocal } : {}),
        },
      },
    ],
  };
}

export function buildProductListDrawerSelectValues(
  selectedStatusFilter: ProductStatusFilter,
  selectedCategoryId: string,
): Readonly<Record<string, string>> {
  return {
    [PRODUCT_DRAWER_STATUS_SECTION]: selectedStatusFilter,
    [PRODUCT_DRAWER_CATEGORY_SECTION]: selectedCategoryId,
  };
}
