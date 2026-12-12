import '@angular/compiler';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MatSnackBarModule } from '@angular/material/snack-bar';
import type { CategoryDto } from '@nalunpos/shared/data-access';
import { APP_CONFIG, CategoryApiService } from '@nalunpos/shared/data-access';
import { CategoryFormComponent } from './category-form.component';

describe('CategoryFormComponent', () => {
  let fixture: ComponentFixture<CategoryFormComponent>;
  let component: CategoryFormComponent;
  let httpTesting: HttpTestingController;
  const close = vi.fn();

  const createdCategory: CategoryDto = {
    id: 'cat-1',
    name: 'Bebidas',
    description: 'Bebidas frías',
    isActive: true,
    createdAtUtc: '2026-12-12T00:00:00Z',
    updatedAtUtc: null,
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [CategoryFormComponent, MatSnackBarModule],
      providers: [
        CategoryApiService,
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
        { provide: MAT_DIALOG_DATA, useValue: {} },
        { provide: MatDialogRef, useValue: { close } },
      ],
    });

    fixture = TestBed.createComponent(CategoryFormComponent);
    component = fixture.componentInstance;
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
    close.mockReset();
  });

  it('envía un único POST al crear y cierra el diálogo con true', async () => {
    fixture.detectChanges();
    component['formModel'].set({ name: '  Bebidas  ', description: '  Bebidas frías  ' });

    await component['onSubmit']();

    const request = httpTesting.expectOne(
      (req) => req.method === 'POST' && req.url === 'https://api.nalunpos.com/api/v1/categories',
    );
    expect(request.request.body).toEqual({
      name: 'Bebidas',
      description: 'Bebidas frías',
    });

    request.flush(createdCategory);

    expect(close).toHaveBeenCalledTimes(1);
    expect(close).toHaveBeenCalledWith(true);
  });
});
