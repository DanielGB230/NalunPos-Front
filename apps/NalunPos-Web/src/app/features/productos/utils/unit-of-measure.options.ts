import type { UnitOfMeasure } from '@nalunpos/shared/data-access';

/** Etiquetas en español para cada unidad de medida del contrato OpenAPI v1. */
export const UNIT_OF_MEASURE_LABELS: Readonly<Record<UnitOfMeasure, string>> = {
  Unit: 'Unidad',
  Kg: 'Kilogramo',
  Liter: 'Litro',
  Box: 'Caja',
  Gram: 'Gramo',
  Meter: 'Metro',
  Pack: 'Paquete',
};

export interface UnitOfMeasureOption {
  readonly value: UnitOfMeasure;
  readonly label: string;
}

/** Opciones ordenadas del select de unidad de medida (las 7 del enum). */
export const UNIT_OF_MEASURE_OPTIONS: readonly UnitOfMeasureOption[] = [
  { value: 'Unit', label: UNIT_OF_MEASURE_LABELS.Unit },
  { value: 'Kg', label: UNIT_OF_MEASURE_LABELS.Kg },
  { value: 'Liter', label: UNIT_OF_MEASURE_LABELS.Liter },
  { value: 'Box', label: UNIT_OF_MEASURE_LABELS.Box },
  { value: 'Gram', label: UNIT_OF_MEASURE_LABELS.Gram },
  { value: 'Meter', label: UNIT_OF_MEASURE_LABELS.Meter },
  { value: 'Pack', label: UNIT_OF_MEASURE_LABELS.Pack },
];
