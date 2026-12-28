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

  const secondCategory: CategoryDto = {
    ...category,
    id: 'cat-2',
    name: 'Insumos',
    isActive: false,
  };

  const rejectedProduct: ProductDto = {
    ...inactiveProduct,
    id: 'prd-3',
    name: 'Producto descartado',
  };

  const products: ProductDto[] = [activeProduct, inactiveProduct];
  const categories: CategoryDto[] = [category];
  const searchDebounceMs = 300;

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

  afterEach(() => {
    vi.useRealTimers();
    httpTesting.verify();
  });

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

  function expectCategoriesListRequest(pageNumber = 1) {
    return httpTesting.expectOne(
      (request) =>
        request.method === 'GET' &&
        request.url === categoriesUrl &&
        request.params.get('pageNumber') === String(pageNumber) &&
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

  it('el panel usa selects de Estado y Categoría sincronizados con las pestañas y envía isActive=false', () => {
    const fixture = TestBed.createComponent(ProductListComponent);
    fixture.detectChanges();
    flushInitialLoad();
    const component = fixture.componentInstance;

    expect(component['drawerConfig']).toBeTypeOf('function');
    const config = component['drawerConfig']();
    expect(config.sections.map((section) => section.label)).toEqual([
      'Estado',
      'Categoría',
      'Fecha de alta',
    ]);
    expect(config.sections.map((section) => section.type)).toEqual([
      'select',
      'select',
      'date-range',
    ]);
    expect(config.sections[2]?.dateRangeConfig).toEqual({
      fromLabel: 'Desde',
      toLabel: 'Hasta',
    });

    const [statusSection, categorySection] = config.sections;
    expect(statusSection?.selectOptions?.map(({ label, value }) => ({ label, value }))).toEqual([
      { label: 'Todos los estados', value: 'all' },
      { label: 'Activos', value: 'Active' },
      { label: 'Inactivos', value: 'Inactive' },
    ]);
    expect(categorySection?.selectOptions?.map(({ label, value }) => ({ label, value }))).toEqual([
      { label: 'Todas', value: 'all' },
      { label: 'Bebidas', value: 'cat-1' },
    ]);
    expect(config.sections.some((section) => section.label === 'Ordenar Por')).toBe(false);
    expect(component['drawerSelectValues']()).toEqual({ Estado: 'all', Categoría: 'all' });

    expect(component['onDrawerSelectChange']).toBeTypeOf('function');
    component['onDrawerSelectChange']({ section: 'Estado', value: 'Inactive' });

    expect(component['selectedStatusFilter']()).toBe('Inactive');
    expect(component['drawerSelectValues']()).toEqual({ Estado: 'Inactive', Categoría: 'all' });
    expect(component['activeFilterCount']()).toBe(1);

    const inactiveRequest = expectProductsRequest(
      (params) => params.get('isActive') === 'false' && params.get('pageNumber') === '1',
    );
    expect(inactiveRequest.request.params.has('categoryId')).toBe(false);
    expect(inactiveRequest.request.params.has('searchTerm')).toBe(false);
    inactiveRequest.flush(pagedResult);

    // Desde las pestañas (quick-filter-bar) se refleja en el select del panel.
    component['setStatusFilter']('Active');
    expect(component['selectedStatusFilter']()).toBe('Active');
    expect(component['drawerSelectValues']()).toEqual({ Estado: 'Active', Categoría: 'all' });
    expect(component['activeFilterCount']()).toBe(1);

    const activeRequest = expectProductsRequest((params) => params.get('isActive') === 'true');
    activeRequest.flush(pagedResult);
  });

  it('combina búsqueda, categoría y estado en el mismo GET, carga todas las categorías y Limpiar todo vuelve a Todos', () => {
    const fixture = TestBed.createComponent(ProductListComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;

    expect(component['clearFilters']).toBeTypeOf('function');

    expectProductsSummaryRequest().flush(productsSummary);
    expectCategoriesSummaryRequest().flush(categorySummary);
    expectProductsRequest().flush(pagedResult);
    expectCategoriesListRequest(1).flush({
      items: [category],
      pageNumber: 1,
      pageSize: 100,
      totalCount: 2,
      totalPages: 2,
      hasPreviousPage: false,
      hasNextPage: true,
    });
    expectCategoriesListRequest(2).flush({
      items: [secondCategory],
      pageNumber: 2,
      pageSize: 100,
      totalCount: 2,
      totalPages: 2,
      hasPreviousPage: true,
      hasNextPage: false,
    });
    expect(component['categories']()).toEqual([category, secondCategory]);
    expect(component['drawerConfig']().sections[1]?.selectOptions).toEqual([
      { label: 'Todas', value: 'all' },
      { label: 'Bebidas', value: 'cat-1' },
      { label: 'Insumos', value: 'cat-2' },
    ]);

    component['onDrawerSelectChange']({ section: 'Estado', value: 'Inactive' });
    expectProductsRequest((params) => params.get('isActive') === 'false').flush(pagedResult);

    component['onDrawerSelectChange']({ section: 'Categoría', value: secondCategory.id });
    expectProductsRequest(
      (params) =>
        params.get('categoryId') === secondCategory.id && params.get('isActive') === 'false',
    ).flush(pagedResult);

    vi.useFakeTimers();
    component['onSearchChange']('café');
    vi.advanceTimersByTime(searchDebounceMs);
    const combinedRequest = expectProductsRequest(
      (params) =>
        params.get('searchTerm') === 'café' &&
        params.get('categoryId') === secondCategory.id &&
        params.get('isActive') === 'false' &&
        params.get('pageNumber') === '1',
    );
    combinedRequest.flush(pagedResult);
    expect(component['activeFilterCount']()).toBe(3);

    // Cambiar cualquier filtro vuelve a la página 1.
    component['pageIndex'].set(2);
    component['setCategoryFilter']('cat-1');
    expect(component['pageIndex']()).toBe(0);
    expectProductsRequest(
      (params) => params.get('categoryId') === 'cat-1' && params.get('pageNumber') === '1',
    ).flush(pagedResult);

    component['pageIndex'].set(3);
    component['clearFilters']();
    expect(component['searchTerm']()).toBe('');
    expect(component['selectedStatusFilter']()).toBe('all');
    expect(component['selectedCategoryId']()).toBe('all');
    expect(component['drawerSelectValues']()).toEqual({ Estado: 'all', Categoría: 'all' });
    expect(component['activeFilterCount']()).toBe(0);
    expect(component['pageIndex']()).toBe(0);

    const clearedRequest = expectProductsRequest(
      (params) =>
        params.get('pageNumber') === '1' &&
        !params.has('searchTerm') &&
        !params.has('categoryId') &&
        !params.has('isActive'),
    );
    clearedRequest.flush(pagedResult);
  });

  it('al cambiar la búsqueda dos veces cancela la petición anterior y muestra solo el último resultado', () => {
    const fixture = TestBed.createComponent(ProductListComponent);
    fixture.detectChanges();
    flushInitialLoad();
    const component = fixture.componentInstance;

    vi.useFakeTimers();

    component['onSearchChange']('ca');
    vi.advanceTimersByTime(searchDebounceMs);
    const firstSearchRequest = expectProductsRequest((params) => params.get('searchTerm') === 'ca');

    // La segunda búsqueda se dispara antes de que responda la primera.
    component['onSearchChange']('café');
    vi.advanceTimersByTime(searchDebounceMs);
    const lastSearchRequest = expectProductsRequest(
      (params) => params.get('searchTerm') === 'café',
    );

    expect(firstSearchRequest.cancelled).toBe(true);
    expect(notifications.error).not.toHaveBeenCalled();

    const lastResult: PagedResult<ProductDto> = {
      items: [inactiveProduct],
      pageNumber: 1,
      pageSize: 10,
      totalCount: 1,
      totalPages: 1,
      hasPreviousPage: false,
      hasNextPage: false,
    };
    lastSearchRequest.flush(lastResult);

    expect(component['products']()).toEqual(lastResult.items);
    expect(component['totalCount']()).toBe(lastResult.totalCount);
    expect(component['products']()).not.toContain(activeProduct);
    expect(component['products']()).not.toContain(rejectedProduct);
    expect(component['isLoading']()).toBe(false);
  });

  it('envía el rango de creación en UTC, bloquea un rango invertido y Limpiar todo quita las fechas', () => {
    const fixture = TestBed.createComponent(ProductListComponent);
    fixture.detectChanges();
    flushInitialLoad();
    const component = fixture.componentInstance;

    const sameDay = '2026-05-10';
    const expectedCreatedFrom = new Date(2026, 4, 10, 0, 0, 0, 0).toISOString();
    const expectedCreatedTo = new Date(2026, 4, 11, 0, 0, 0, 0).toISOString();

    component['onCreatedFromChange'](sameDay);
    const fromOnlyRequest = expectProductsRequest(
      (params) => params.get('createdFrom') === expectedCreatedFrom && !params.has('createdTo'),
    );
    expect(component['pageIndex']()).toBe(0);
    fromOnlyRequest.flush(pagedResult);

    component['onCreatedToChange'](sameDay);
    const sameDayRequest = expectProductsRequest(
      (params) =>
        params.get('createdFrom') === expectedCreatedFrom &&
        params.get('createdTo') === expectedCreatedTo &&
        params.get('pageNumber') === '1',
    );
    expect(component['createdFromLocal']()).toBe(sameDay);
    expect(component['createdToLocal']()).toBe(sameDay);
    expect(component['activeFilterCount']()).toBe(2);
    sameDayRequest.flush(pagedResult);

    component['onCreatedFromChange']('2026-05-20');
    httpTesting.expectNone((request) => request.method === 'GET' && request.url === productsUrl);
    expect(notifications.warning).toHaveBeenCalledTimes(1);

    component['clearFilters']();
    expect(component['createdFromLocal']()).toBe('');
    expect(component['createdToLocal']()).toBe('');
    expect(component['activeFilterCount']()).toBe(0);
    const clearedRequest = expectProductsRequest(
      (params) =>
        params.get('pageNumber') === '1' && !params.has('createdFrom') && !params.has('createdTo'),
    );
    clearedRequest.flush(pagedResult);
  });

  it('un error del listado no deja muerto el flujo reactivo', () => {
    const fixture = TestBed.createComponent(ProductListComponent);
    fixture.detectChanges();
    flushInitialLoad();
    const component = fixture.componentInstance;

    component['setStatusFilter']('Inactive');
    expectProductsRequest((params) => params.get('isActive') === 'false').flush(
      { title: 'Error', detail: 'Fallo de prueba', status: 500 },
      { status: 500, statusText: 'Server Error' },
    );

    expect(component['isLoading']()).toBe(false);
    expect(component['errorMessage']()).toBeTruthy();
    expect(notifications.error).toHaveBeenCalledTimes(1);

    component['setStatusFilter']('Active');
    expectProductsRequest((params) => params.get('isActive') === 'true').flush(pagedResult);

    expect(component['isLoading']()).toBe(false);
    expect(component['errorMessage']()).toBeNull();
    expect(component['products']()).toEqual(products);
  });
});
