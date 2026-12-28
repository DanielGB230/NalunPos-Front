import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import type { ActiveFilterChip } from '../advanced-filter-drawer/advanced-filter-drawer.model';

@Component({
  selector: 'ui-active-filter-chips',
  standalone: true,
  imports: [],
  templateUrl: './active-filter-chips.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block shrink-0' },
})
export class ActiveFilterChipsComponent {
  readonly chips = input.required<readonly ActiveFilterChip[]>();
  readonly heading = input('Filtros seleccionados');
  readonly removed = output<ActiveFilterChip>();

  protected removeChip(chip: ActiveFilterChip): void {
    this.removed.emit(chip);
  }
}
