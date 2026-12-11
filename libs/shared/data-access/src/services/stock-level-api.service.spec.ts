import '@angular/compiler';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { StockLevelApiService } from './stock-level-api.service';
import { APP_CONFIG } from '../config/app-config.token';
import type { AppConfig } from '../config/app-config.interface';
import type { InventoryMovementItemDto, InventoryStockItemDto } from '../models/stock-level.model';
import type { PagedResult } from '../interfaces/paged-result.interface';

describe('StockLevelApiService', () => {
  let service: StockLevelApiService;
  let httpTesting: HttpTestingController;

  const config: AppConfig = {
    apiUrl: 'https://api.nalunpos.com',
    appName: 'NalunPos Test',
    production: false,
  };

  const stock: InventoryStockItemDto = {
    id: 'stock-1',
    productId: 'product-1',
    productName: 'Producto A',
    sku: 'SKU-A',
    barcode: 'BAR-A',
    warehouseId: 'warehouse-1',
    warehouseName: 'Principal',
    containerId: null,
    quantityAvailable: 5,
    quantityReserved: 0,
    totalPhysical: 5,
    minStockThreshold: 5,
    isBelowMinThreshold: true,
  };

  const movement: InventoryMovementItemDto = {
    id: 'movement-1',
    productId: 'product-1',
    productName: 'Producto A',
    sku: 'SKU-A',
    barcode: 'BAR-A',
    warehouseId: 'warehouse-1',
    warehouseName: 'Principal',
    quantity: 5,
    movementType: 'Adjustment',
    movementTypeName: 'Adjustment',
    referenceId: null,
    notes: null,
    occurredAtUtc: '2026-12-01T00:00:00Z',
    createdAtUtc: '2026-12-01T00:00:00Z',
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        StockLevelApiService,
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: APP_CONFIG, useValue: config },
      ],
    });
    service = TestBed.inject(StockLevelApiService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpTesting.verify());

  it('consulta existencias globales con todos los filtros', () => {
    const expected: PagedResult<InventoryStockItemDto> = {
      items: [stock],
      totalCount: 1,
      pageNumber: 2,
      pageSize: 25,
      totalPages: 1,
      hasPreviousPage: true,
      hasNextPage: false,
    };
    let result: PagedResult<InventoryStockItemDto> | undefined;

    service
      .getStock({
        WarehouseId: 'warehouse-1',
        SearchTerm: '  SKU-A  ',
        LowStockOnly: true,
        PageNumber: 2,
        PageSize: 25,
      })
      .subscribe((value) => (result = value));

    const req = httpTesting.expectOne(
      (request) =>
        request.url === 'https://api.nalunpos.com/api/v1/inventory/stock' &&
        request.params.get('WarehouseId') === 'warehouse-1' &&
        request.params.get('SearchTerm') === 'SKU-A' &&
        request.params.get('LowStockOnly') === 'true' &&
        request.params.get('PageNumber') === '2' &&
        request.params.get('PageSize') === '25',
    );
    expect(req.request.method).toBe('GET');
    req.flush(expected);
    expect(result).toEqual(expected);
  });

  it('consulta movimientos con producto, tipo y rango UTC', () => {
    const expected: PagedResult<InventoryMovementItemDto> = {
      items: [movement],
      totalCount: 1,
      pageNumber: 1,
      pageSize: 20,
      totalPages: 1,
      hasPreviousPage: false,
      hasNextPage: false,
    };
    let result: PagedResult<InventoryMovementItemDto> | undefined;

    service
      .getMovements({
        ProductId: 'product-1',
        WarehouseId: 'warehouse-1',
        MovementType: 'Adjustment',
        CreatedFrom: '2026-12-01T00:00:00.000Z',
        CreatedTo: '2026-12-02T00:00:00.000Z',
        PageNumber: 1,
        PageSize: 20,
      })
      .subscribe((value) => (result = value));

    const req = httpTesting.expectOne(
      (request) =>
        request.url === 'https://api.nalunpos.com/api/v1/inventory/movements' &&
        request.params.get('ProductId') === 'product-1' &&
        request.params.get('WarehouseId') === 'warehouse-1' &&
        request.params.get('MovementType') === 'Adjustment' &&
        request.params.get('CreatedFrom') === '2026-12-01T00:00:00.000Z' &&
        request.params.get('CreatedTo') === '2026-12-02T00:00:00.000Z',
    );
    expect(req.request.method).toBe('GET');
    req.flush(expected);
    expect(result).toEqual(expected);
  });

  it('actualiza el umbral mediante PATCH sin crear movimientos', () => {
    let completed = false;
    service.updateMinThreshold('stock-1', 8).subscribe(() => (completed = true));

    const req = httpTesting.expectOne(
      'https://api.nalunpos.com/api/v1/inventory/stock/stock-1/min-threshold',
    );
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ minStockThreshold: 8 });
    req.flush(null);
    expect(completed).toBe(true);
  });
});
