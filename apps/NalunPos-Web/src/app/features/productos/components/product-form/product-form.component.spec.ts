import '@angular/compiler';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MatSnackBarModule } from '@angular/material/snack-bar';
import type { CategoryDto, ProductDto } from '@nalunpos/shared/data-access';
import {
  APP_CONFIG,
  CategoryApiService,
  ProductApiService,
  TenantSettingsApiService,
} from '@nalunpos/shared/data-access';
import { ProductFormComponent } from './product-form.component';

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
    TestBed.configureTestingModule({
      imports: [ProductFormComponent, MatSnackBarModule],
      providers: [
        ProductApiService,
        CategoryApiService,
        TenantSettingsApiService,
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

  function createComponent(data: {
    categories: CategoryDto[];
  }): ComponentFixture<ProductFormComponent> {
    TestBed.overrideProvider(MAT_DIALOG_DATA, { useValue: data });
    httpTesting = TestBed.inject(HttpTestingController);
    return TestBed.createComponent(ProductFormComponent);
  }

  it('crea un producto con unidad, marca y stock inicial en un único POST sin currency', async () => {
    const fixture = createComponent({ categories: [category] });
    const component = fixture.componentInstance;

    const settingsRequest = httpTesting.expectOne(
      (req) =>
        req.method === 'GET' && req.url === 'https://api.nalunpos.com/api/v1/tenant-settings',
    );
    settingsRequest.flush({ baseCurrency: 'MXN' });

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

    request?.flush(createdProduct);

    expect(close).toHaveBeenCalledWith(true);
  });
});
