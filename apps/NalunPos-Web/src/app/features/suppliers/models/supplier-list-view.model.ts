import type { MetricCardConfig, QuickFilterTab } from '@nalunpos/shared/ui';
import { SUPPLIER_STATUS_LABELS, type SupplierSummaryCounters } from './supplier-list.model';

/** Métricas del listado: solo datos reales del summary; "—" si la consulta falla. */
export function buildSupplierMetricsCards(
  summary: SupplierSummaryCounters | null,
): MetricCardConfig[] {
  const total = summary?.total;
  const share = (part: number | undefined): number => {
    if (summary === null || total === undefined || total === 0 || part === undefined) {
      return 0;
    }
    return Math.round((part / total) * 100);
  };

  return [
    {
      label: 'Total Proveedores',
      value: total ?? '—',
      badge: 'En catálogo',
      badgeHasArrow: true,
      topIndicator: total ?? '—',
      progressPercent: summary ? 100 : 0,
      colorVariant: 'purple',
    },
    {
      label: 'Proveedores Activos',
      value: summary?.active ?? '—',
      badge: 'Operativos',
      topIndicator: summary ? `${share(summary.active)}%` : '—',
      progressPercent: share(summary?.active),
      colorVariant: 'blue',
    },
    {
      label: 'Inactivos / Suspendidos',
      value: summary?.inactive ?? '—',
      badge: 'Sin actividad',
      badgeHasPing: (summary?.inactive ?? 0) > 0,
      topIndicator: summary ? `${share(summary.inactive)}%` : '—',
      progressPercent: share(summary?.inactive),
      colorVariant: 'orchid',
    },
  ];
}

/** Pestañas de filtro rápido con contadores reales del summary. */
export function buildSupplierFilterTabs(summary: SupplierSummaryCounters | null): QuickFilterTab[] {
  const count = (value: number | undefined): string =>
    summary === null || value === undefined ? '—' : String(value);

  return [
    {
      key: 'all',
      label: `Todos (${count(summary?.total)})`,
      colorVariant: 'default',
    },
    {
      key: 'Active',
      label: `${SUPPLIER_STATUS_LABELS.Active} (${count(summary?.active)})`,
      colorVariant: 'blue',
    },
    {
      key: 'Inactive',
      label: `${SUPPLIER_STATUS_LABELS.Inactive} (${count(summary?.inactive)})`,
      colorVariant: 'orchid',
      hasPing: (summary?.inactive ?? 0) > 0,
    },
  ];
}
