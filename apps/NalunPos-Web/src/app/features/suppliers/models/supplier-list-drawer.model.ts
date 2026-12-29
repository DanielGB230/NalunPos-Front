import type { FilterDrawerConfig } from '@nalunpos/shared/ui';
import {
  ALL_FILTER_VALUE,
  SUPPLIER_STATUSES,
  SUPPLIER_STATUS_LABELS,
  type SupplierStatusFilter,
} from './supplier-list.model';

/** Etiqueta de la sección del drawer que emite selecciones de estado. */
export const SUPPLIER_DRAWER_STATUS_SECTION = 'Estado';

export function buildSupplierListDrawerConfig(
  selectedStatusFilter: SupplierStatusFilter,
): FilterDrawerConfig {
  return {
    title: 'Filtros Avanzados',
    sections: [
      {
        label: SUPPLIER_DRAWER_STATUS_SECTION,
        type: 'select',
        selectOptions: [
          { label: 'Todos los estados', value: ALL_FILTER_VALUE },
          ...SUPPLIER_STATUSES.map((status) => ({
            label: SUPPLIER_STATUS_LABELS[status],
            value: status,
            ...(selectedStatusFilter === status ? { selected: true } : {}),
          })),
        ],
      },
    ],
  };
}

export function buildSupplierListDrawerSelectValues(
  selectedStatusFilter: SupplierStatusFilter,
): Readonly<Record<string, string>> {
  return {
    [SUPPLIER_DRAWER_STATUS_SECTION]: selectedStatusFilter,
  };
}
