import '@angular/compiler';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient, type HttpParams } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { MatDialog } from '@angular/material/dialog';
import { of } from 'rxjs';
import type {
  CategoryDto,
  CategorySummaryDto,
  PagedResult,
  ProductDto,
} from '@nalunpos/shared/data-access';
import { APP_CONFIG, CategoryApiService, ProductApiService } from '@nalunpos/shared/data-access';
import { ConfirmationDialogService, NotificationService } from '@nalunpos/shared/ui';
import { ProductListComponent } from './product-list.component';

describe('ProductListComponent', () => {
  let httpTesting: HttpTestingController;
  const openDialog = vi.fn();
  const confirm = vi.fn();
  const notifications = {
    success: vi.fn(),
    error: vi.fn(),
    warning: vi.fn(),
  };

  const apiUrl = 'https://api.nalunpos.com';
  const productsUrl = `${apiUrl}/api/v1/products`;
  const productsSummaryUrl = `${productsUrl}/summary`;
  const categoriesUrl = `${apiUrl}/api/v1/categories`;
  const categoriesSummaryUrl = `${categoriesUrl}/summary`;

  const category: CategoryDto = {
    id: 'cat-1',
    name: 'Bebidas',
    description: 'Bebidas frías',
    isActive: true,
    createdAtUtc: '2026-12-12T00:00:00Z',
    updatedAtUtc: null,
  };

  const activeProduct: ProductDto = {
    id: 'prd-1',
    name: 'Café molido',
    sku: 'PRD-000001',
    categoryId: category.id,
    priceAmount: 10,
    currency: 'MXN',
    description: null,
    barcode: null,
    costAmount: null,
    brand: 'Café Andino',
    unitOfMeasure: 'Kg',
    isActive: true,
    createdAtUtc: '2026-12-14T00:00:00Z',
    updatedAtUtc: null,
  };

  const inactiveProduct: ProductDto = {
    ...activeProduct,
    id: 'prd-2',
    name: 'Té verde',
    sku: 'PRD-000002',
    brand: null,
    isActive: false,
  };

  const products: ProductDto[] = [activeProduct, inactiveProduct];
  const categories: CategoryDto[] = [category];

  const pagedResult: PagedResult<ProductDto> = {
    items: products,
    pageNumber: 1,
    pageSize: 10,
    totalCount: 2,
    totalPages: 1,
    hasPreviousPage: false,
    hasNextPage: false,
  };

  const productsSummary = {
    total: 17,
    active: 16,
    inactive: 1,
  };

  const categorySummary: CategorySummaryDto = {
    total: 9,
    active: 7,
    inactive: 2,
    createdThisMonth: 3,
  };

  beforeEach(() => {
    openDialog.mockReset();
    confirm.mockReset();
    notifications.success.mockReset();
    notifications.error.mockReset();
    notifications.warning.mockReset();

    TestBed.configureTestingModule({
      imports: [ProductListComponent],
      providers: [
        ProductApiService,
        CategoryApiService,
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: APP_CONFIG,
          useFactory: () => ({ apiUrl, appName: 'NalunPos Test', production: false }),
        },
      ],
    });

    TestBed.overrideProvider(MatDialog, { useValue: { open: openDialog } });
    TestBed.overrideProvider(ConfirmationDialogService, { useValue: { confirm } });
    TestBed.overrideProvider(NotificationService, { useValue: notifications });

    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpTesting.verify());

  function expectProductsSummaryRequest() {
    return httpTesting.expectOne(
      (request) => request.method === 'GET' && request.url === productsSummaryUrl,
    );
  }

  function expectCategoriesSummaryRequest() {
    return httpTesting.expectOne(
      (request) => request.method === 'GET' && request.url === categoriesSummaryUrl,
    );
  }

  function expectProductsRequest(matcher?: (params: HttpParams) => boolean) {
    return httpTesting.expectOne(
      (request) =>
        request.method === 'GET' &&
        request.url === productsUrl &&
        (matcher === undefined || matcher(request.params)),
    );
  }

  function expectCategoriesListRequest() {
    return httpTesting.expectOne(
      (request) =>
        request.method === 'GET' &&
        request.url === categoriesUrl &&
        request.params.get('pageNumber') === '1' &&
        request.params.get('pageSize') === '100',
    );
  }

  function flushInitialLoad(): void {
    expectProductsSummaryRequest().flush(productsSummary);
    expectCategoriesSummaryRequest().flush(categorySummary);
    expectProductsRequest().flush(pagedResult);
    expectCategoriesListRequest().flush({
      items: categories,
      pageNumber: 1,
      pageSize: 100,
      totalCount: categories.length,
      totalPages: 1,
      hasPreviousPage: false,
      hasNextPage: false,
    });
  }

  it('toma tarjetas y tabs del summary, no de la página, y mantiene la paginación con totalCount del listado', () => {
    const fixture = TestBed.createComponent(ProductListComponent);
    fixture.detectChanges();
    flushInitialLoad();
    fixture.detectChanges();

    const component = fixture.componentInstance;
    expect(component['products']()).toEqual(products);
    expect(component['totalCount']()).toBe(pagedResult.totalCount);

    const cards = component['metricsCards']();
    // Categorías Disponibles usa summary.active (7), no summary.total (9).
    expect(categorySummary.total).not.toBe(categorySummary.active);
    expect(cards.map((card) => card.value)).toEqual([17, 16, 1, 7]);
    expect(cards.map((card) => card.label)).toEqual([
      'Total Productos',
      'Productos Activos',
      'Inactivos / Borrador',
      'Categorías Disponibles',
    ]);

    const tabs = component['filterTabs']();
    expect(tabs.map((tab) => tab.label)).toEqual(['Todos (17)', 'Activos (16)', 'Inactivos (1)']);
  });

  it('si los summaries fallan muestra "—" y nunca calcula contadores con la página', () => {
    const fixture = TestBed.createComponent(ProductListComponent);
    fixture.detectChanges();

    expectProductsSummaryRequest().flush(
      { title: 'Error', detail: 'Fallo de prueba', status: 500 },
      { status: 500, statusText: 'Server Error' },
    );
    expectCategoriesSummaryRequest().flush(
      { title: 'Error', detail: 'Fallo de prueba', status: 500 },
      { status: 500, statusText: 'Server Error' },
    );
    expectProductsRequest().flush(pagedResult);
    expectCategoriesListRequest().flush({
      items: categories,
      pageNumber: 1,
      pageSize: 100,
      totalCount: categories.length,
      totalPages: 1,
      hasPreviousPage: false,
      hasNextPage: false,
    });
    fixture.detectChanges();

    const component = fixture.componentInstance;
    expect(component['totalCount']()).toBe(2);

    const cards = component['metricsCards']();
    expect(cards).toHaveLength(4);
    expect(cards.every((card) => card.value === '—')).toBe(true);
    expect(cards.every((card) => card.topIndicator === '—')).toBe(true);

    const tabs = component['filterTabs']();
    expect(tabs.map((tab) => tab.label)).toEqual(['Todos (—)', 'Activos (—)', 'Inactivos (—)']);
    expect(tabs.every((tab) => tab.label.endsWith('(—)'))).toBe(true);
  });

  it('recarga el summary al crear o editar un producto y al cambiar su estado', () => {
    const fixture = TestBed.createComponent(ProductListComponent);
    fixture.detectChanges();
    flushInitialLoad();
    const component = fixture.componentInstance;

    // Crear o editar: el diálogo se cierra con true y se recargan listado y summary.
    openDialog.mockReturnValue({ afterClosed: () => of(true) });
    component['openProductDialog']();

    expectProductsSummaryRequest().flush({
      total: 18,
      active: 17,
      inactive: 1,
    });
    expectProductsRequest().flush(pagedResult);

    expect(component['metricsCards']().map((card) => card.value)).toEqual([18, 17, 1, 7]);

    // Cambiar estado: confirmación + PATCH exitoso recargan listado y summary.
    confirm.mockReturnValue(of(true));
    component['onToggleStatus'](activeProduct);

    const statusRequest = httpTesting.expectOne(
      (request) =>
        request.method === 'PATCH' && request.url === `${productsUrl}/${activeProduct.id}/status`,
    );
    statusRequest.flush(true);

    expectProductsSummaryRequest().flush({
      total: 18,
      active: 16,
      inactive: 2,
    });
    expectProductsRequest().flush(pagedResult);

    expect(component['metricsCards']().map((card) => card.value)).toEqual([18, 16, 2, 7]);
    expect(component['filterTabs']().map((tab) => tab.label)).toEqual([
      'Todos (18)',
      'Activos (16)',
      'Inactivos (2)',
    ]);
  });
});
