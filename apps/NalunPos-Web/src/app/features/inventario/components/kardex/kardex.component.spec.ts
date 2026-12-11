import '@angular/compiler';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { KardexComponent } from './kardex.component';
import {
  APP_CONFIG,
  ProductApiService,
  StockLevelApiService,
  WarehouseApiService,
} from '@nalunpos/shared/data-access';
import type { InventoryMovementItemDto, PagedResult } from '@nalunpos/shared/data-access';

describe('KardexComponent', () => {
  let fixture: ComponentFixture<KardexComponent>;
  let component: KardexComponent;
  let httpTesting: HttpTestingController;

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

  const page = (items: InventoryMovementItemDto[]): PagedResult<InventoryMovementItemDto> => ({
    items,
    totalCount: items.length,
    pageNumber: 1,
    pageSize: 20,
    totalPages: 1,
    hasPreviousPage: false,
    hasNextPage: false,
  });

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [KardexComponent],
      providers: [
        StockLevelApiService,
        ProductApiService,
        WarehouseApiService,
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: APP_CONFIG,
          useValue: {
            apiUrl: 'https://api.nalunpos.com',
            appName: 'NalunPos Test',
            production: false,
          },
        },
      ],
    });

    fixture = TestBed.createComponent(KardexComponent);
    component = fixture.componentInstance;
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpTesting.verify());

  function expectMovementsRequest() {
    return httpTesting.expectOne(
      (request) => request.url === 'https://api.nalunpos.com/api/v1/inventory/movements',
    );
  }

  function flushFilterOptions(): void {
    httpTesting
      .expectOne((request) => request.url === 'https://api.nalunpos.com/api/v1/products')
      .flush({ items: [], totalCount: 0 });
    httpTesting
      .expectOne((request) => request.url === 'https://api.nalunpos.com/api/v1/warehouses')
      .flush([]);
  }

  it('expone loading mientras consulta movimientos y opciones', () => {
    fixture.detectChanges();
    flushFilterOptions();
    fixture.detectChanges();

    expect(component['isLoading']()).toBe(true);
    expectMovementsRequest().flush(page([movement]));
    expect(component['isLoading']()).toBe(false);
  });

  it('renderiza empty cuando el servidor no devuelve movimientos', async () => {
    fixture.detectChanges();
    flushFilterOptions();
    expectMovementsRequest().flush(page([]));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component['movements']()).toEqual([]);
    expect(component['isLoading']()).toBe(false);
    expect(component['totalCount']()).toBe(0);
  });

  it('expone error y contador indeterminado cuando falla el Kardex', async () => {
    fixture.detectChanges();
    flushFilterOptions();
    expectMovementsRequest().flush(
      { title: 'Error', detail: 'Fallo de prueba' },
      { status: 500, statusText: 'Server Error' },
    );
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component['errorMessage']()).not.toBeNull();
    expect(component['totalCount']()).toBeNull();
    expect(component['movements']()).toEqual([]);
  });

  it('renderiza success con producto, almacén, tipo y cantidad real', async () => {
    fixture.detectChanges();
    flushFilterOptions();
    expectMovementsRequest().flush(page([movement]));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component['totalCount']()).toBe(1);
    expect(component['movements']()[0]?.productName).toBe('Producto A');
    expect(component['movements']()[0]?.warehouseName).toBe('Principal');
    expect(component['getMovementLabel']('Adjustment')).toBe('Ajuste');
    expect(component['getQuantityPrefix'](movement)).toBe('+');
  });

  it('cancela la petición anterior al cambiar el producto', () => {
    fixture.detectChanges();
    flushFilterOptions();
    const first = expectMovementsRequest();

    component['onProductChange']({ target: { value: 'product-1' } } as unknown as Event);
    const second = httpTesting.expectOne(
      (request) =>
        request.url === 'https://api.nalunpos.com/api/v1/inventory/movements' &&
        request.params.get('ProductId') === 'product-1',
    );

    expect(first.cancelled).toBe(true);
    second.flush(page([movement]));
  });
});
