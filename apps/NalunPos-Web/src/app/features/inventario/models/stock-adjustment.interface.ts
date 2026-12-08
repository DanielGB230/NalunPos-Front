import type { components } from '@nalunpos/shared/data-access';

// Contratos derivados de OpenAPI v1 (ADR 0016): sin enums ni DTOs manuales.
export type StockAdjustmentReason = components['schemas']['StockAdjustmentReason'];
export type StockAdjustmentLine = components['schemas']['StockAdjustmentLineDto'];
export type StockAdjustment = components['schemas']['StockAdjustmentDto'];
export type CreateStockAdjustmentRequest = components['schemas']['CreateStockAdjustmentRequest'];
