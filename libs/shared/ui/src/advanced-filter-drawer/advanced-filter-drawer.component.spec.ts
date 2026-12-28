import '@angular/compiler';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { AdvancedFilterDrawerComponent } from './advanced-filter-drawer.component';
import type { FilterOptionVariant } from './advanced-filter-drawer.model';

interface AdvancedFilterDrawerHarness {
  getCheckboxClass(variant?: FilterOptionVariant): string;
  getOptionContainerClass(variant?: FilterOptionVariant): string;
  getOptionLabelClass(variant?: FilterOptionVariant): string;
  onDateFromChange(event: Event): void;
  onDateToChange(event: Event): void;
  onSelectChange(section: string, event: Event): void;
}

describe('AdvancedFilterDrawerComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [AdvancedFilterDrawerComponent] });
  });

  function createComponent(): AdvancedFilterDrawerComponent {
    const fixture = TestBed.createComponent(AdvancedFilterDrawerComponent);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  it('debe emitir close, apply y clear', () => {
    const component = createComponent();

    const closeSpy = vi.fn();
    const applySpy = vi.fn();
    const clearSpy = vi.fn();

    component.close.subscribe(closeSpy);
    component.apply.subscribe(applySpy);
    component.clear.subscribe(clearSpy);

    component.close.emit();
    component.apply.emit();
    component.clear.emit();

    expect(closeSpy).toHaveBeenCalledTimes(1);
    expect(applySpy).toHaveBeenCalledTimes(1);
    expect(clearSpy).toHaveBeenCalledTimes(1);
  });

  it('debe calcular clases de variantes para opciones y checkbox', () => {
    const component = createComponent();
    const harness = component as unknown as AdvancedFilterDrawerHarness;

    const cbClass = harness.getCheckboxClass('blue');
    const containerClass = harness.getOptionContainerClass('orchid');
    const labelClass = harness.getOptionLabelClass('default');

    expect(cbClass).toContain('accent-[#283FA7]');
    expect(containerClass).toContain('bg-[#FDF2F7]');
    expect(labelClass).toContain('font-medium');
  });

  it('debe emitir los cambios del rango de fechas local', () => {
    const component = createComponent();
    const harness = component as unknown as AdvancedFilterDrawerHarness;
    const fromSpy = vi.fn();
    const toSpy = vi.fn();

    component.dateFromChange.subscribe(fromSpy);
    component.dateToChange.subscribe(toSpy);

    harness.onDateFromChange({ target: { value: '2026-05-10' } } as unknown as Event);
    harness.onDateToChange({ target: { value: '2026-05-20' } } as unknown as Event);

    expect(fromSpy).toHaveBeenCalledWith('2026-05-10');
    expect(toSpy).toHaveBeenCalledWith('2026-05-20');
  });

  it('debe emitir la seccion y el valor al cambiar un select', () => {
    const component = createComponent();
    const harness = component as unknown as AdvancedFilterDrawerHarness;
    const selectSpy = vi.fn();

    component.selectChange.subscribe(selectSpy);
    harness.onSelectChange('Estado', { target: { value: 'Active' } } as unknown as Event);

    expect(selectSpy).toHaveBeenCalledWith({ section: 'Estado', value: 'Active' });
  });
});
