import '@angular/compiler';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MatSnackBarModule } from '@angular/material/snack-bar';
import type { CategoryDto, PagedResult } from '@nalunpos/shared/data-access';
import {
  APP_CONFIG,
  CategoryApiService,
  InventoryApiService,
  ProductApiService,
} from '@nalunpos/shared/data-access';
import { ProductFormComponent } from './product-form.component';

describe('ProductFormComponent', () => {
  let fixture: ComponentFixture<ProductFormComponent>;
  let component: ProductFormComponent;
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

    fixture = TestBed.createComponent(ProductFormComponent);
    component = fixture.componentInstance;
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
    close.mockReset();
  });

  it('selecciona la primera categoría cuando llegan después de abrir el modal', () => {
    const request = httpTesting.expectOne(
      (req) => req.method === 'GET' && req.url === 'https://api.nalunpos.com/api/v1/categories',
    );

    request.flush(page);

    expect(component['formModel']().categoryId).toBe('cat-1');
    expect(component['categoryIdField']().value()).toBe('cat-1');
  });
});
