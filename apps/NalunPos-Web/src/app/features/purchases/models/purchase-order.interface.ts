import type { components } from '@nalunpos/shared/data-access';

export enum PurchaseOrderStatus {
  Draft = 0,
  Sent = 1,
  PartiallyReceived = 2,
  FullyReceived = 3,
  Cancelled = 4,
}

export interface PurchaseOrderLine {
  id: string;
  productId: string;
  quantityOrdered: number;
  quantityReceived: number;
  quantityPending: number;
  isFullyReceived: boolean;
  unitCostAmount: number;
  currency: string;
}

export interface PurchaseOrder {
  id: string;
  supplierId: string;
  warehouseId: string;
  orderNumber: string;
  notes?: string | null;
  status: PurchaseOrderStatus;
  statusName: string;
  totalOrderedCostAmount: number;
  currency: string;
  lines: PurchaseOrderLine[];
  createdAtUtc: string;
  updatedAtUtc?: string | null;
}

export type PurchaseOrderDto = PurchaseOrder;

// Requests derivados del contrato OpenAPI v1 (ADR 0016).
export type CreatePurchaseOrderItemRequest =
  components['schemas']['CreatePurchaseOrderItemRequest'];
export type CreatePurchaseOrderRequest = components['schemas']['CreatePurchaseOrderRequest'];
export type ReceivePurchaseOrderItemRequest =
  components['schemas']['ReceivePurchaseOrderItemRequest'];
export type ReceivePurchaseOrderRequest = components['schemas']['ReceivePurchaseOrderRequest'];
