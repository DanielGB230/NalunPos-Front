import { describe, it, expect } from 'vitest';
import { MetricsBentoGridComponent } from './metrics-bento-grid.component';
import type { MetricCardConfig } from './metrics-bento-grid.model';

describe('MetricsBentoGridComponent', () => {
  const mockMetrics: MetricCardConfig[] = [
    {
      title: 'Total Almacenes',
      value: '12',
      trend: '+2 este mes',
      variant: 'purple',
    },
    {
      title: 'Capacidad Usada',
      value: '78%',
      trend: '+5%',
      variant: 'blue',
    },
  ];

  it('debe inicializarse con métricas y tener estilos de variantes definidos', () => {
    const component = new MetricsBentoGridComponent();
    component.metrics = mockMetrics;
    component.isLoading = false;

    expect(component.isLoading).toBe(false);
    expect(component.metrics).toEqual(mockMetrics);
    expect((component as any).cardStyles.purple).toBeDefined();
    expect((component as any).cardStyles.blue).toBeDefined();
    expect((component as any).cardStyles.orchid).toBeDefined();
    expect((component as any).cardStyles.cobalt).toBeDefined();
  });

  it('debe usar 4 columnas por defecto y 5 cuando la vista lo solicita', () => {
    const component = new MetricsBentoGridComponent();

    expect(component['gridClass']).toContain('lg:grid-cols-4');
    expect(component['gridClass']).not.toContain('lg:grid-cols-5');

    component.columns = 5;

    expect(component['gridClass']).toContain('lg:grid-cols-5');
    expect(component['gridClass']).not.toContain('lg:grid-cols-4');
    expect(component['gridClass']).toContain('grid-cols-1 sm:grid-cols-2');
  });
});
