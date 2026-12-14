import '@angular/compiler';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MatSnackBarModule } from '@angular/material/snack-bar';
import type { CategoryDto, PagedResult, ProductDto } from '@nalunpos/shared/data-access';
import {
  APP_CONFIG,
  CategoryApiService,
  InventoryApiService,
  ProductApiService,
} from '@nalunpos/shared/data-access';
import { ProductFormComponent, type ProductDialogData } from './product-form.component';

describe('ProductFormComponent', () => {
  let httpTesting: HttpTestingController;
  const close = vi.fn();

  const category: CategoryDto = {
    id: 'cat-1',
    name: 'Bebidas',
    description: null,
    isActive: true,
    createdAtUtc: '2026-12-12T00:00:00Z',
    updatedAtUtc: null,
  };

  const page: PagedResult<CategoryDto> = {
    items: [category],
    pageNumber: 1,
    pageSize: 100,
    totalCount: 1,
    totalPages: 1,
    hasPreviousPage: false,
    hasNextPage: false,
  };

  const createdProduct: ProductDto = {
    id: 'prd-1',
    name: 'Café molido',
    sku: 'PRD-000001',
    categoryId: category.id,
    priceAmount: 10,
    currency: 'USD',
    description: null,
    barcode: null,
    costAmount: null,
    isActive: true,
    createdAtUtc: '2026-12-14T00:00:00Z',
    updatedAtUtc: null,
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ProductFormComponent, MatSnackBarModule],
      providers: [
        ProductApiService,
        CategoryApiService,
        InventoryApiService,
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
        { provide: MAT_DIALOG_DATA, useValue: { categories: [] } },
        { provide: MatDialogRef, useValue: { close } },
      ],
    });
  });

  afterEach(() => {
    httpTesting.verify();
    close.mockReset();
  });

  function createComponent(data: ProductDialogData): ComponentFixture<ProductFormComponent> {
    TestBed.overrideProvider(MAT_DIALOG_DATA, { useValue: data });
    const fixture = TestBed.createComponent(ProductFormComponent);
    httpTesting = TestBed.inject(HttpTestingController);
    return fixture;
  }

  it('selecciona la primera categoría cuando llegan después de abrir el modal', () => {
    const fixture = createComponent({ categories: [] });
    const component = fixture.componentInstance;

    const request = httpTesting.expectOne(
      (req) => req.method === 'GET' && req.url === 'https://api.nalunpos.com/api/v1/categories',
    );

    request.flush(page);

    expect(component['formModel']().categoryId).toBe('cat-1');
    expect(component['categoryIdField']().value()).toBe('cat-1');
  });

  it('crea un producto sin SKU y omite la propiedad para que la API lo genere', async () => {
    const fixture = createComponent({ categories: [category] });
    const component = fixture.componentInstance;

    component['formModel'].set({
      name: 'Café molido',
      sku: '',
      categoryId: category.id,
      priceAmount: 10,
      currency: 'USD',
      description: '',
      barcode: '',
      costAmount: 0,
      initialStock: 0,
    });

    await component['onSubmit']();

    const request = httpTesting.expectOne(
      (req) => req.method === 'POST' && req.url === 'https://api.nalunpos.com/api/v1/products',
    );

    expect(request.request.body).not.toHaveProperty('sku');
    expect(request.request.body).toMatchObject({
      name: 'Café molido',
      categoryId: category.id,
      currency: 'USD',
    });

    request.flush(createdProduct);

    expect(close).toHaveBeenCalledWith(true);
  });

  it('envía el SKU manual normalizado cuando la persona escribe uno', async () => {
    const fixture = createComponent({ categories: [category] });
    const component = fixture.componentInstance;

    component['formModel'].set({
      name: 'Café molido',
      sku: ' caf-500 ',
      categoryId: category.id,
      priceAmount: 10,
      currency: 'USD',
      description: '',
      barcode: '',
      costAmount: 0,
      initialStock: 0,
    });

    await component['onSubmit']();

    const request = httpTesting.expectOne(
      (req) => req.method === 'POST' && req.url === 'https://api.nalunpos.com/api/v1/products',
    );

    expect(request.request.body).toMatchObject({ sku: 'CAF-500' });

    request.flush({ ...createdProduct, sku: 'CAF-500' });

    expect(close).toHaveBeenCalledWith(true);
  });
});
