import '@angular/compiler';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MatSnackBarModule } from '@angular/material/snack-bar';
import { Router } from '@angular/router';
import type { AuthResponse } from '@nalunpos/shared/auth';
import { AuthService } from '@nalunpos/shared/auth';
import type { CategoryDto, ProductDto } from '@nalunpos/shared/data-access';
import {
  APP_CONFIG,
  BASE_CURRENCY_UNAVAILABLE,
  CategoryApiService,
  ProductApiService,
  TenantSettingsApiService,
} from '@nalunpos/shared/data-access';
import { appConfig } from '../../../../app.config';
import { PRODUCT_INITIAL_STOCK_FORBIDDEN_MESSAGE } from '../../utils/product-error.mapper';
import { ProductFormComponent, type ProductDialogData } from './product-form.component';

describe('ProductFormComponent', () => {
  let httpTesting: HttpTestingController;
  let dialogData: ProductDialogData;
  const close = vi.fn();
  const routerMock = { navigate: vi.fn().mockResolvedValue(true) };

  const category: CategoryDto = {
    id: 'cat-1',
    name: 'Bebidas',
    description: null,
    isActive: true,
    createdAtUtc: '2026-12-12T00:00:00Z',
    updatedAtUtc: null,
  };

  const createdProduct: ProductDto = {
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

  beforeEach(() => {
    dialogData = { categories: [] };
    close.mockReset();
    routerMock.navigate.mockClear();

    TestBed.configureTestingModule({
      imports: [ProductFormComponent, MatSnackBarModule],
      providers: [
        ...appConfig.providers,
        ProductApiService,
        CategoryApiService,
        TenantSettingsApiService,
        provideHttpClientTesting(),
        {
          provide: APP_CONFIG,
          useValue: {
            apiUrl: 'https://api.nalunpos.com',
            appName: 'NalunPos Test',
            production: false,
          },
        },
        { provide: Router, useValue: routerMock },
        { provide: MAT_DIALOG_DATA, useValue: dialogData },
        { provide: MatDialogRef, useValue: { close } },
      ],
    });

    httpTesting = TestBed.inject(HttpTestingController);
    for (const request of httpTesting.match(
      (req) => req.method === 'POST' && req.url === 'https://api.nalunpos.com/api/v1/auth/refresh',
    )) {
      request.flush({}, { status: 401, statusText: 'Unauthorized' });
    }
  });

  afterEach(() => {
    httpTesting.verify();
    close.mockReset();
  });

  function setDialogData(data: ProductDialogData): void {
    dialogData.categories = data.categories;
    dialogData.product = data.product;
  }

  function loginAs(role: 'TenantAdmin' | 'Cajero', tenantId = 'tenant-1'): void {
    const authService = TestBed.inject(AuthService);
    authService
      .login({ email: `${role.toLowerCase()}@empresa.com`, password: 'Password123!' })
      .subscribe();

    const loginRequest = httpTesting.expectOne('https://api.nalunpos.com/api/v1/auth/login');
    const response: AuthResponse = {
      token: 'jwt-token',
      userId: '01950000-0000-7000-8000-000000000011',
      roleId: '01950000-0000-7000-8000-000000000012',
      role,
      email: `${role.toLowerCase()}@empresa.com`,
      fullName: 'Usuario Prueba',
      tenantId,
      expiresAtUtc: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    };
    loginRequest.flush(response);
  }

  function createComponent(): ComponentFixture<ProductFormComponent> {
    return TestBed.createComponent(ProductFormComponent);
  }

  function flushTenantSettings(baseCurrency: string): void {
    const settingsRequest = httpTesting.expectOne(
      (req) =>
        req.method === 'GET' && req.url === 'https://api.nalunpos.com/api/v1/tenant-settings',
    );
    settingsRequest.flush({ baseCurrency });
  }

  it('inicia sin categoría seleccionada aunque existan categorías disponibles', () => {
    setDialogData({ categories: [category] });
    loginAs('TenantAdmin');
    const fixture = createComponent();
    const component = fixture.componentInstance;
    flushTenantSettings('MXN');

    expect(component['categories']()).toEqual([category]);
    expect(component['formModel']().categoryId).toBe('');
  });

  it('carga las categorías sin seleccionar automáticamente la primera', () => {
    setDialogData({ categories: [] });
    loginAs('TenantAdmin');
    const fixture = createComponent();
    const component = fixture.componentInstance;
    flushTenantSettings('MXN');

    const categoriesRequest = httpTesting.expectOne(
      (req) =>
        req.method === 'GET' && req.url.startsWith('https://api.nalunpos.com/api/v1/categories'),
    );
    categoriesRequest.flush({
      items: [category],
      pageNumber: 1,
      pageSize: 100,
      totalCount: 1,
      totalPages: 1,
      hasPreviousPage: false,
      hasNextPage: false,
    });

    expect(component['categories']()).toEqual([category]);
    expect(component['formModel']().categoryId).toBe('');
  });

  it('conserva la categoría del producto cuando se edita', () => {
    setDialogData({ categories: [category], product: createdProduct });
    loginAs('TenantAdmin');
    const fixture = createComponent();
    const component = fixture.componentInstance;
    flushTenantSettings('MXN');

    expect(component['formModel']().categoryId).toBe(category.id);
  });

  it('crea un producto con unidad, marca y stock inicial en un único POST sin currency', async () => {
    setDialogData({ categories: [category] });
    loginAs('TenantAdmin');
    const fixture = createComponent();
    const component = fixture.componentInstance;
    flushTenantSettings('MXN');

    expect(component['canRegisterInitialStock']()).toBe(true);
    component['formModel'].set({
      name: 'Café molido',
      sku: '',
      categoryId: category.id,
      priceAmount: 10,
      description: '',
      barcode: '',
      costAmount: 0,
      brand: 'Café Andino',
      unitOfMeasure: 'Kg',
      initialStock: 25,
    });

    await component['onSubmit']();

    const posts = httpTesting.match((req) => req.method === 'POST');
    expect(posts).toHaveLength(1);

    const request = posts[0];
    expect(request?.request.url).toBe('https://api.nalunpos.com/api/v1/products');
    expect(request?.request.body).toEqual({
      name: 'Café molido',
      priceAmount: 10,
      categoryId: category.id,
      description: null,
      barcode: null,
      costAmount: null,
      unitOfMeasure: 'Kg',
      brand: 'Café Andino',
      initialStock: 25,
    });
    expect(request?.request.body).not.toHaveProperty('currency');
    expect(request?.request.body).not.toHaveProperty('sku');
    expect(component['canRegisterInitialStock']()).toBe(true);
    expect(component['baseCurrency']()).toBe('MXN');

    request?.flush(createdProduct);

    expect(close).toHaveBeenCalledWith(true);
  });

  it('actualiza el precio por PATCH /price sin enviar currency', async () => {
    setDialogData({ categories: [category], product: createdProduct });
    loginAs('TenantAdmin');
    const fixture = createComponent();
    const component = fixture.componentInstance;
    flushTenantSettings('PEN');

    component['formModel'].set({
      name: 'Café molido',
      sku: createdProduct.sku ?? '',
      categoryId: category.id,
      priceAmount: 12.5,
      description: '',
      barcode: '',
      costAmount: 0,
      brand: 'Café Andino',
      unitOfMeasure: 'Kg',
      initialStock: 0,
    });

    await component['onSubmit']();

    const updateRequest = httpTesting.expectOne(
      (req) =>
        req.method === 'PATCH' &&
        req.url === `https://api.nalunpos.com/api/v1/products/${createdProduct.id}`,
    );
    expect(updateRequest.request.body).toEqual({
      name: 'Café molido',
      categoryId: category.id,
      description: null,
      barcode: null,
      brand: 'Café Andino',
    });
    updateRequest.flush(createdProduct);

    const priceRequest = httpTesting.expectOne(
      (req) =>
        req.method === 'PATCH' &&
        req.url === `https://api.nalunpos.com/api/v1/products/${createdProduct.id}/price`,
    );
    expect(priceRequest.request.body).toEqual({ priceAmount: 12.5 });
    expect(priceRequest.request.body).not.toHaveProperty('currency');
    priceRequest.flush({ ...createdProduct, priceAmount: 12.5, currency: 'PEN' });

    expect(close).toHaveBeenCalledWith(true);
  });

  it('oculta y omite el stock inicial cuando el rol no tiene Inventory.AdjustStock', async () => {
    setDialogData({ categories: [category] });
    loginAs('Cajero');
    const fixture = createComponent();
    const component = fixture.componentInstance;
    flushTenantSettings('MXN');

    component['formModel'].set({
      name: 'Café molido',
      sku: '',
      categoryId: category.id,
      priceAmount: 10,
      description: '',
      barcode: '',
      costAmount: 0,
      brand: 'Café Andino',
      unitOfMeasure: 'Kg',
      initialStock: 25,
    });

    await component['onSubmit']();

    const request = httpTesting.expectOne('https://api.nalunpos.com/api/v1/products');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).not.toHaveProperty('initialStock');
    expect(component['canRegisterInitialStock']()).toBe(false);
    request.flush(createdProduct);

    expect(close).toHaveBeenCalledWith(true);
  });

  it('traduce Product.InitialStockForbidden a un mensaje accionable', async () => {
    setDialogData({ categories: [category] });
    loginAs('TenantAdmin');
    const fixture = createComponent();
    const component = fixture.componentInstance;
    flushTenantSettings('MXN');

    component['formModel'].set({
      name: 'Café molido',
      sku: '',
      categoryId: category.id,
      priceAmount: 10,
      description: '',
      barcode: '',
      costAmount: 0,
      brand: 'Café Andino',
      unitOfMeasure: 'Kg',
      initialStock: 25,
    });

    await component['onSubmit']();

    const request = httpTesting.expectOne('https://api.nalunpos.com/api/v1/products');
    request.flush(
      {
        type: 'https://api.nalunpos.com/problems/initial-stock-forbidden',
        title: 'Forbidden',
        status: 403,
        detail: 'Missing Inventory.AdjustStock permission.',
        code: 'Product.InitialStockForbidden',
      },
      { status: 403, statusText: 'Forbidden' },
    );

    expect(component['errorMessage']()).toBe(PRODUCT_INITIAL_STOCK_FORBIDDEN_MESSAGE);
    expect(close).not.toHaveBeenCalled();
  });

  it('reintenta cargar la configuración del tenant tras un fallo de carga', () => {
    setDialogData({ categories: [category] });
    loginAs('TenantAdmin');

    const firstFixture = createComponent();
    const firstComponent = firstFixture.componentInstance;
    const failedRequest = httpTesting.expectOne('https://api.nalunpos.com/api/v1/tenant-settings');
    failedRequest.flush({}, { status: 500, statusText: 'Server Error' });

    expect(firstComponent['baseCurrency']()).toBe(BASE_CURRENCY_UNAVAILABLE);

    const secondFixture = createComponent();
    const secondComponent = secondFixture.componentInstance;
    flushTenantSettings('USD');

    expect(secondComponent['baseCurrency']()).toBe('USD');
  });

  it('invalida la configuración del tenant al cambiar de sesión y vuelve a solicitar la moneda base', () => {
    setDialogData({ categories: [category] });
    loginAs('TenantAdmin', 'tenant-1');
    const fixture = createComponent();
    const component = fixture.componentInstance;
    flushTenantSettings('PEN');
    expect(component['baseCurrency']()).toBe('PEN');

    loginAs('Cajero', 'tenant-2');
    expect(component['baseCurrency']()).toBe(BASE_CURRENCY_UNAVAILABLE);

    const secondFixture = createComponent();
    const secondComponent = secondFixture.componentInstance;
    flushTenantSettings('USD');

    expect(secondComponent['baseCurrency']()).toBe('USD');
  });
});
