import type { components } from '../generated/openapi.types';

// Contratos derivados de OpenAPI v1 (ADR 0016): sin DTOs escritos a mano.
export type InventoryMovementType = components['schemas']['InventoryMovementType'];
export type InventoryMovementDto = components['schemas']['InventoryMovementDto'];
export type ProductStockDto = components['schemas']['ProductStockDto'];
export type RecordInventoryMovementRequest =
  components['schemas']['RecordInventoryMovementRequest'];
