import type { MetricCardConfig, QuickFilterTab } from '@nalunpos/shared/ui';
import { PRODUCT_STATUS_LABELS, type ProductSummaryCounters } from './product-list.model';

/** Métricas del listado: solo datos reales del summary; "—" si la consulta falla. */
export function buildProductMetricsCards(
  summary: ProductSummaryCounters | null,
  categoriesSummary: number | null,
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
      label: 'Total Productos',
      value: total ?? '—',
      badge: 'En catálogo',
      badgeHasArrow: true,
      topIndicator: total ?? '—',
      progressPercent: summary ? 100 : 0,
      colorVariant: 'purple',
    },
    {
      label: 'Productos Activos',
      value: summary?.active ?? '—',
      badge: 'En POS',
      topIndicator: summary ? `${share(summary.active)}%` : '—',
      progressPercent: share(summary?.active),
      colorVariant: 'blue',
    },
    {
      label: 'Inactivos / Borrador',
      value: summary?.inactive ?? '—',
      badge: 'Sin publicar',
      badgeHasPing: (summary?.inactive ?? 0) > 0,
      topIndicator: summary ? `${share(summary.inactive)}%` : '—',
      progressPercent: share(summary?.inactive),
      colorVariant: 'orchid',
    },
    {
      label: 'Categorías Disponibles',
      value: categoriesSummary ?? '—',
      badge: 'Clasificación',
      topIndicator: categoriesSummary === null ? '—' : 'CAT',
      progressPercent: categoriesSummary === null ? 0 : 100,
      colorVariant: 'cobalt',
    },
  ];
}

/** Pestañas de filtro rápido con contadores reales del summary. */
export function buildProductFilterTabs(summary: ProductSummaryCounters | null): QuickFilterTab[] {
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
      label: `${PRODUCT_STATUS_LABELS.Active} (${count(summary?.active)})`,
      colorVariant: 'blue',
    },
    {
      key: 'Inactive',
      label: `${PRODUCT_STATUS_LABELS.Inactive} (${count(summary?.inactive)})`,
      colorVariant: 'orchid',
      hasPing: (summary?.inactive ?? 0) > 0,
    },
  ];
}
