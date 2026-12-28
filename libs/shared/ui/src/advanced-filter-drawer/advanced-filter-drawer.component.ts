// =============================================================================
// AdvancedFilterDrawerComponent - @nalunpos/shared/ui
// Drawer lateral flotante de filtros avanzados con secciones dinámicas.
// Dumb Component: recibe config vía inputs, emite acciones vía outputs.
// Template: Tailwind CSS únicamente - sin SCSS, sin styleUrls.
// =============================================================================

import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { ActiveFilterChipsComponent } from '../active-filter-chips/active-filter-chips.component';
import { buildActiveFilterChips, toFilterChipRemoval } from './advanced-filter-drawer-chips';
import type {
  ActiveFilterChip,
  FilterChipRemoval,
  FilterDrawerConfig,
  FilterOptionVariant,
  FilterSection,
} from './advanced-filter-drawer.model';

@Component({
  selector: 'lib-advanced-filter-drawer',
  standalone: true,
  imports: [ActiveFilterChipsComponent],
  templateUrl: './advanced-filter-drawer.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  // El drawer es absoluto en el layout, pero necesita block para no romper
  // el flujo del contenedor. Su posición la controla el parent con `relative`.
  host: { class: 'block' },
})
export class AdvancedFilterDrawerComponent {
  /** Controla si el drawer está visible */
  readonly isOpen = input.required<boolean>();

  /** Configuración de secciones de filtros */
  readonly config = input.required<FilterDrawerConfig>();

  /** Conteo de resultados para mostrar en el subtitle del header */
  readonly resultCount = input(0);

  /** Etiqueta de la unidad de resultados (ej: "Tenants", "Categorías") */
  readonly resultLabel = input('resultados');

  /** Día local (`YYYY-MM-DD`) del límite inferior del rango de fechas */
  readonly dateFrom = input('');

  /** Día local (`YYYY-MM-DD`) del límite superior del rango de fechas */
  readonly dateTo = input('');

  /**
   * Valores actuales de los selects, indexados por la etiqueta de su sección.
   * Permite que el Smart Component controle el valor seleccionado sin duplicar estado.
   */
  readonly selectValues = input<Readonly<Record<string, string>>>({});

  /** Emitido al cambiar un select: etiqueta de la sección y nuevo valor */
  readonly selectChange = output<{ section: string; value: string }>();

  /** Emitido al cambiar el límite inferior del rango de fechas */
  readonly dateFromChange = output<string>();

  /** Emitido al cambiar el límite superior del rango de fechas */
  readonly dateToChange = output<string>();

  /** Emitido al cambiar un checkbox: sección, valor de la opción y nuevo estado */
  readonly checkboxChange = output<{ section: string; value: string; checked: boolean }>();

  /** Emitido al mover un slider de rango: sección y nuevo valor numérico */
  readonly rangeChange = output<{ section: string; value: number }>();

  /** Emitido al cerrar el drawer (clic en backdrop o botón X) */
  readonly close = output<void>();

  /** Emitido al hacer clic en "Aplicar Filtros" */
  readonly apply = output<void>();

  /** Emitido al hacer clic en "Limpiar todo" */
  readonly clear = output<void>();

  /** Chips derivados directamente de las secciones activas de la configuración. */
  protected readonly activeChips = computed(() => buildActiveFilterChips(this.config()));

  /**
   * Retorna las clases CSS de un checkbox según su variante cromática.
   * Literales completos para garantizar inclusión en bundle de producción.
   */
  protected getCheckboxClass(variant: FilterOptionVariant = 'default'): string {
    const map: Record<FilterOptionVariant, string> = {
      default: 'accent-[#605596] border-[#ACA0E7] text-[#605596] focus:ring-[#ACA0E7]',
      blue: 'accent-[#283FA7] border-[#92AAE7] text-[#283FA7] focus:ring-[#92AAE7]',
      orchid: 'accent-[#9B2C67] border-[#E8A0BF] text-[#9B2C67] focus:ring-[#E8A0BF]',
    };
    return `rounded ${map[variant]}`;
  }

  /**
   * Retorna las clases del contenedor de un checkbox según su variante.
   * Literales completos para garantizar inclusión en bundle de producción.
   */
  protected getOptionContainerClass(variant: FilterOptionVariant = 'default'): string {
    const map: Record<FilterOptionVariant, string> = {
      default: 'bg-white/70 border-[#DEDAF4] hover:bg-white',
      blue: 'bg-white/70 border-[#DEDAF4] hover:bg-white',
      orchid: 'bg-[#FDF2F7] border-[#E8A0BF]/50 hover:bg-[#FCE7F0]',
    };
    return `flex items-center space-x-2 p-2 rounded-xl border cursor-pointer transition ${map[variant]}`;
  }

  /**
   * Retorna las clases del label de texto de un checkbox según su variante.
   */
  protected getOptionLabelClass(variant: FilterOptionVariant = 'default'): string {
    const map: Record<FilterOptionVariant, string> = {
      default: 'font-medium text-[#161B2D]',
      blue: 'font-medium text-[#161B2D]',
      orchid: 'font-semibold text-[#9B2C67]',
    };
    return `text-xs ${map[variant]}`;
  }

  /** Emite el día local seleccionado en el límite inferior del rango de fechas. */
  protected onDateFromChange(event: Event): void {
    this.dateFromChange.emit((event.target as HTMLInputElement).value);
  }

  /** Emite el día local seleccionado en el límite superior del rango de fechas. */
  protected onDateToChange(event: Event): void {
    this.dateToChange.emit((event.target as HTMLInputElement).value);
  }

  /** Emite la nueva selección de un select junto con la etiqueta de su sección. */
  protected onSelectChange(section: string, event: Event): void {
    this.selectChange.emit({ section, value: (event.target as HTMLSelectElement).value });
  }

  /** Emite el cambio de estado de un checkbox con el valor de su opción. */
  protected onCheckboxChange(section: string, value: string, event: Event): void {
    this.checkboxChange.emit({
      section,
      value,
      checked: (event.target as HTMLInputElement).checked,
    });
  }

  /** Emite el nuevo valor numérico de un slider de rango. */
  protected onRangeChange(section: string, event: Event): void {
    const value = Number((event.target as HTMLInputElement).value);
    if (Number.isNaN(value)) {
      return;
    }
    this.rangeChange.emit({ section, value });
  }

  /**
   * Despacha la limpieza inmediata del filtro asociado al chip removido,
   * reutilizando los mismos outputs que los controles del drawer.
   */
  protected onChipRemoved(chip: ActiveFilterChip): void {
    const section = this.config().sections.find((item) => item.label === chip.sectionId);
    if (!section) {
      return;
    }

    const removal: FilterChipRemoval = toFilterChipRemoval(section, chip);
    switch (removal.kind) {
      case 'select': {
        this.selectChange.emit({
          section: removal.sectionId,
          value: this.resolveSelectResetValue(section),
        });
        break;
      }
      case 'date-range': {
        if (removal.itemValue === 'to') {
          this.dateToChange.emit('');
        } else {
          this.dateFromChange.emit('');
        }
        break;
      }
      case 'checkboxes': {
        if (removal.itemValue !== undefined) {
          this.checkboxChange.emit({
            section: removal.sectionId,
            value: removal.itemValue,
            checked: false,
          });
        }
        break;
      }
      case 'range': {
        const resetValue = section.rangeConfig?.defaultValue ?? section.rangeConfig?.min;
        if (resetValue !== undefined) {
          this.rangeChange.emit({ section: removal.sectionId, value: resetValue });
        }
        break;
      }
    }
  }

  private resolveSelectResetValue(section: FilterSection): string {
    const options = section.selectOptions ?? [];
    const defaultOption = options.find((option) => option.value === 'all' || option.value === '');
    return defaultOption?.value ?? options[0]?.value ?? '';
  }
}
