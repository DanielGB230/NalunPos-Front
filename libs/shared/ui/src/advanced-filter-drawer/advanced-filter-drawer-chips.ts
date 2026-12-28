import type {
  ActiveFilterChip,
  FilterChipRemoval,
  FilterDrawerConfig,
  FilterSection,
} from './advanced-filter-drawer.model';

const DEFAULT_FILTER_VALUES: ReadonlySet<string> = new Set(['', 'all']);

function isDefaultFilterValue(value: string): boolean {
  return DEFAULT_FILTER_VALUES.has(value);
}

function formatLocalDate(value: string): string {
  const parts = value.split('-');
  if (parts.length !== 3) {
    return value;
  }

  const [year, month, day] = parts;
  if (!year || !month || !day) {
    return value;
  }

  return `${day}/${month}/${year}`;
}

function buildSectionChips(section: FilterSection): ActiveFilterChip[] {
  switch (section.type) {
    case 'select': {
      const option = section.selectOptions?.find(
        (candidate) => candidate.selected === true && !isDefaultFilterValue(candidate.value),
      );
      if (!option) {
        return [];
      }

      return [
        {
          key: `${section.label}:select:${option.value}`,
          sectionId: section.label,
          label: section.label,
          value: option.label,
        },
      ];
    }

    case 'checkboxes': {
      return (section.options ?? [])
        .filter((option) => option.checked === true && !isDefaultFilterValue(option.value))
        .map((option) => ({
          key: `${section.label}:checkboxes:${option.value}`,
          sectionId: section.label,
          label: section.label,
          value: option.label,
          itemValue: option.value,
        }));
    }

    case 'range': {
      const rangeConfig = section.rangeConfig;
      const defaultValue = rangeConfig?.defaultValue ?? rangeConfig?.min;
      if (
        !rangeConfig ||
        rangeConfig.value === undefined ||
        (defaultValue !== undefined && rangeConfig.value === defaultValue)
      ) {
        return [];
      }

      return [
        {
          key: `${section.label}:range`,
          sectionId: section.label,
          label: section.label,
          value: `${rangeConfig.value} ${rangeConfig.unit}`,
        },
      ];
    }

    case 'date-range': {
      const dateRangeConfig = section.dateRangeConfig;
      if (!dateRangeConfig) {
        return [];
      }

      const chips: ActiveFilterChip[] = [];
      if (dateRangeConfig.from) {
        chips.push({
          key: `${section.label}:date-range:from`,
          sectionId: section.label,
          label: dateRangeConfig.fromLabel,
          value: formatLocalDate(dateRangeConfig.from),
          itemValue: 'from',
        });
      }
      if (dateRangeConfig.to) {
        chips.push({
          key: `${section.label}:date-range:to`,
          sectionId: section.label,
          label: dateRangeConfig.toLabel,
          value: formatLocalDate(dateRangeConfig.to),
          itemValue: 'to',
        });
      }
      return chips;
    }
  }
}

/** Deriva los chips legibles de los filtros activos definidos en la configuración. */
export function buildActiveFilterChips(config: FilterDrawerConfig): readonly ActiveFilterChip[] {
  return config.sections.flatMap((section) => buildSectionChips(section));
}

/** Traduce un chip removido a la acción de limpieza de su sección. */
export function toFilterChipRemoval(
  section: FilterSection,
  chip: ActiveFilterChip,
): FilterChipRemoval {
  return chip.itemValue === undefined
    ? { sectionId: chip.sectionId, kind: section.type }
    : { sectionId: chip.sectionId, kind: section.type, itemValue: chip.itemValue };
}
