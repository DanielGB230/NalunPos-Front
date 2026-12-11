import '@angular/compiler';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { StockListComponent } from './stock-list.component';
import { APP_CONFIG, StockLevelApiService } from '@nalunpos/shared/data-access';
import type { InventoryStockItemDto, PagedResult } from '@nalunpos/shared/data-access';

describe('StockListComponent', () => {
  let fixture: ComponentFixture<StockListComponent>;
  let component: StockListComponent;
  let httpTesting: HttpTestingController;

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

  const page = (items: InventoryStockItemDto[]): PagedResult<InventoryStockItemDto> => ({
    items,
    totalCount: items.length,
    pageNumber: 1,
    pageSize: 10,
    totalPages: 1,
    hasPreviousPage: false,
    hasNextPage: false,
  });

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [StockListComponent],
      providers: [
        StockLevelApiService,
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

    fixture = TestBed.createComponent(StockListComponent);
    component = fixture.componentInstance;
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpTesting.verify());

  function expectStockRequest() {
    return httpTesting.expectOne(
      (request) => request.url === 'https://api.nalunpos.com/api/v1/inventory/stock',
    );
  }

  it('expone loading antes de completar la consulta', () => {
    fixture.detectChanges();
    fixture.detectChanges();

    expect(component['isLoading']()).toBe(true);
    expectStockRequest().flush(page([stock]));
    expect(component['isLoading']()).toBe(false);
  });

  it('renderiza empty cuando el servidor no devuelve existencias', async () => {
    fixture.detectChanges();
    expectStockRequest().flush(page([]));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component['stockLevels']()).toEqual([]);
    expect(component['isLoading']()).toBe(false);
    expect(component['totalCount']()).toBe(0);
  });

  it('expone error y contador indeterminado cuando falla la carga', async () => {
    fixture.detectChanges();
    expectStockRequest().flush(
      { title: 'Error', detail: 'Fallo de prueba' },
      { status: 500, statusText: 'Server Error' },
    );
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component['errorMessage']()).not.toBeNull();
    expect(component['totalCount']()).toBeNull();
    expect(component['stockLevels']()).toEqual([]);
  });

  it('renderiza success con producto, almacén y badge de stock bajo', async () => {
    fixture.detectChanges();
    expectStockRequest().flush(page([stock]));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component['totalCount']()).toBe(1);
    expect(component['stockLevels']()[0]?.productName).toBe('Producto A');
    expect(component['stockLevels']()[0]?.warehouseName).toBe('Principal');
    expect(component['stockLevels']()[0]?.isBelowMinThreshold).toBe(true);
  });

  it('cancela la petición anterior al cambiar el filtro de búsqueda', () => {
    fixture.detectChanges();
    const first = expectStockRequest();

    component['onSearchChange']('SKU-A');
    const second = httpTesting.expectOne(
      (request) =>
        request.url === 'https://api.nalunpos.com/api/v1/inventory/stock' &&
        request.params.get('SearchTerm') === 'SKU-A',
    );

    expect(first.cancelled).toBe(true);
    second.flush(page([stock]));
  });
});
