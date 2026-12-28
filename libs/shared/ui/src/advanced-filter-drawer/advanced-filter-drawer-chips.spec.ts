import '@angular/compiler';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { ActiveFilterChipsComponent } from '../active-filter-chips/active-filter-chips.component';
import { AdvancedFilterDrawerComponent } from './advanced-filter-drawer.component';
import type { FilterDrawerConfig } from './advanced-filter-drawer.model';

const drawerTemplate = readFileSync(
  resolve(
    process.cwd(),
    'libs/shared/ui/src/advanced-filter-drawer/advanced-filter-drawer.component.html',
  ),
  'utf8',
);
const chipsTemplate = readFileSync(
  resolve(
    process.cwd(),
    'libs/shared/ui/src/active-filter-chips/active-filter-chips.component.html',
  ),
  'utf8',
);

const activeConfig: FilterDrawerConfig = {
  title: 'Filtros Avanzados',
  sections: [
    {
      label: 'Estado',
      type: 'select',
      selectOptions: [
        { label: 'Todos los estados', value: 'all' },
        { label: 'Activos', value: 'Active', selected: true },
        { label: 'Inactivos', value: 'Inactive' },
      ],
    },
    {
      label: 'Etiquetas',
      type: 'checkboxes',
      options: [
        { label: 'Destacado', value: 'featured', checked: true },
        { label: 'Nuevo', value: 'new', checked: false },
      ],
    },
    {
      label: 'Fecha de alta',
      type: 'date-range',
      dateRangeConfig: {
        fromLabel: 'Desde',
        toLabel: 'Hasta',
        from: '2026-12-01',
        to: '2026-12-28',
      },
    },
  ],
};

interface ComponentDefWithSignals {
  inputs: Record<string, [string, number, null]>;
  outputs: Record<string, string>;
}

/**
 * El runner de Vitest compila con esbuild/JIT y no ejecuta el transform de
 * `input()`/`output()`, por lo que Angular JIT no descubre esos canales.
 * Tras compilar las plantillas reales de TestBed, se registran sus metadatos.
 */
function registerSignalChannels(
  component: unknown,
  inputs: readonly string[],
  outputs: readonly string[] = [],
): void {
  const def = (component as { ɵcmp: ComponentDefWithSignals }).ɵcmp;
  def.inputs = {
    ...def.inputs,
    ...Object.fromEntries(inputs.map((name) => [name, [name, 1, null] as [string, number, null]])),
  };
  def.outputs = {
    ...def.outputs,
    ...Object.fromEntries(outputs.map((name) => [name, name])),
  };
}

describe('AdvancedFilterDrawerComponent chips de filtros activos', () => {
  beforeEach(async () => {
    TestBed.configureTestingModule({ imports: [AdvancedFilterDrawerComponent] });
    TestBed.overrideComponent(AdvancedFilterDrawerComponent, {
      set: { template: drawerTemplate },
    });
    TestBed.overrideComponent(ActiveFilterChipsComponent, {
      set: { template: chipsTemplate },
    });
    await TestBed.compileComponents();
    registerSignalChannels(
      AdvancedFilterDrawerComponent,
      ['isOpen', 'config', 'resultCount', 'resultLabel', 'dateFrom', 'dateTo', 'selectValues'],
      [
        'selectChange',
        'dateFromChange',
        'dateToChange',
        'checkboxChange',
        'rangeChange',
        'close',
        'apply',
        'clear',
      ],
    );
    registerSignalChannels(ActiveFilterChipsComponent, ['chips', 'heading'], ['removed']);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  function createFixture() {
    const fixture = TestBed.createComponent(AdvancedFilterDrawerComponent);
    fixture.componentRef.setInput('config', activeConfig);
    fixture.componentRef.setInput('isOpen', true);
    fixture.detectChanges();
    return fixture;
  }

  it('renderiza los chips de filtros activos fuera del contenedor desplazable', () => {
    const fixture = createFixture();
    const host = fixture.nativeElement as HTMLElement;
    const chipsHost = host.querySelector('ui-active-filter-chips');
    const scrollableBody = host.querySelector('.overflow-y-auto');

    expect(chipsHost).not.toBeNull();
    expect(scrollableBody).not.toBeNull();
    expect(scrollableBody?.contains(chipsHost)).toBe(false);
    expect(chipsHost?.nextElementSibling).toBe(scrollableBody);

    const buttons = Array.from(host.querySelectorAll('ui-active-filter-chips button'));
    expect(buttons.map((button) => button.getAttribute('aria-label'))).toEqual([
      'Quitar filtro Estado: Activos',
      'Quitar filtro Etiquetas: Destacado',
      'Quitar filtro Desde: 01/12/2026',
      'Quitar filtro Hasta: 28/12/2026',
    ]);
    expect(buttons.map((button) => button.textContent?.replace('×', '').trim())).toEqual([
      'Activos',
      'Destacado',
      '01/12/2026',
      '28/12/2026',
    ]);
  });

  it('al pulsar un chip emite solo la limpieza exacta de ese filtro sin afectar a los demás', () => {
    const fixture = createFixture();
    const component = fixture.componentInstance;
    const host = fixture.nativeElement as HTMLElement;
    const selectSpy = vi.fn();
    const dateFromSpy = vi.fn();
    const dateToSpy = vi.fn();
    const checkboxSpy = vi.fn();
    const rangeSpy = vi.fn();
    const clearSpy = vi.fn();

    component.selectChange.subscribe(selectSpy);
    component.dateFromChange.subscribe(dateFromSpy);
    component.dateToChange.subscribe(dateToSpy);
    component.checkboxChange.subscribe(checkboxSpy);
    component.rangeChange.subscribe(rangeSpy);
    component.clear.subscribe(clearSpy);

    const statusButton = host.querySelector<HTMLButtonElement>(
      'button[aria-label="Quitar filtro Estado: Activos"]',
    );
    expect(statusButton).not.toBeNull();
    statusButton?.click();

    expect(selectSpy).toHaveBeenCalledTimes(1);
    expect(selectSpy).toHaveBeenCalledWith({ section: 'Estado', value: 'all' });
    expect(checkboxSpy).not.toHaveBeenCalled();
    expect(dateFromSpy).not.toHaveBeenCalled();
    expect(dateToSpy).not.toHaveBeenCalled();
    expect(rangeSpy).not.toHaveBeenCalled();
    expect(clearSpy).not.toHaveBeenCalled();

    const toButton = host.querySelector<HTMLButtonElement>(
      'button[aria-label="Quitar filtro Hasta: 28/12/2026"]',
    );
    expect(toButton).not.toBeNull();
    toButton?.click();

    expect(dateToSpy).toHaveBeenCalledTimes(1);
    expect(dateToSpy).toHaveBeenCalledWith('');
    expect(dateFromSpy).not.toHaveBeenCalled();
    expect(selectSpy).toHaveBeenCalledTimes(1);

    const checkboxButton = host.querySelector<HTMLButtonElement>(
      'button[aria-label="Quitar filtro Etiquetas: Destacado"]',
    );
    expect(checkboxButton).not.toBeNull();
    checkboxButton?.click();

    expect(checkboxSpy).toHaveBeenCalledTimes(1);
    expect(checkboxSpy).toHaveBeenCalledWith({
      section: 'Etiquetas',
      value: 'featured',
      checked: false,
    });
  });

  it('oculta la sección de chips cuando no hay filtros activos', () => {
    const emptyConfig: FilterDrawerConfig = {
      title: 'Filtros Avanzados',
      sections: [
        {
          label: 'Estado',
          type: 'select',
          selectOptions: [
            { label: 'Todos los estados', value: 'all', selected: true },
            { label: 'Activos', value: 'Active' },
          ],
        },
        {
          label: 'Fecha de alta',
          type: 'date-range',
          dateRangeConfig: { fromLabel: 'Desde', toLabel: 'Hasta' },
        },
      ],
    };

    const fixture = TestBed.createComponent(AdvancedFilterDrawerComponent);
    fixture.componentRef.setInput('config', emptyConfig);
    fixture.componentRef.setInput('isOpen', true);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const chipsHost = host.querySelector('ui-active-filter-chips');
    expect(chipsHost?.querySelector('button')).toBeNull();
    expect(chipsHost?.textContent?.trim()).toBe('');
  });
});
