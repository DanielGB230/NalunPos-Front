import type { components, paths } from '../generated/openapi.types';

export type StockLevelDto = components['schemas']['StockLevelDto'];
export type InventoryStockItemDto = components['schemas']['InventoryStockItemDto'];
export type InventoryMovementItemDto = components['schemas']['InventoryMovementItemDto'];
export type UpdateStockMinThresholdRequest =
  components['schemas']['UpdateStockMinThresholdRequest'];
export type InventoryStockQuery = NonNullable<
  paths['/api/v1/inventory/stock']['get']['parameters']['query']
>;
export type InventoryMovementsQuery = NonNullable<
  paths['/api/v1/inventory/movements']['get']['parameters']['query']
>;
