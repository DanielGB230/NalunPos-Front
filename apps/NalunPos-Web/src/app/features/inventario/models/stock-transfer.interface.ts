import type { components } from '@nalunpos/shared/data-access';

export interface StockTransferLine {
  productId: string;
  quantity: number;
}

export interface StockTransfer {
  id: string;
  sourceWarehouseId: string;
  destinationWarehouseId: string;
  notes?: string | null;
  lines: StockTransferLine[];
  createdAtUtc: string;
}

// Request derivado del contrato OpenAPI v1 (ADR 0016).
export type CreateStockTransferRequest = components['schemas']['CreateStockTransferRequest'];
