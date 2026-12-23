import '@angular/compiler';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { MatDialogRef } from '@angular/material/dialog';
import { MatSnackBarModule } from '@angular/material/snack-bar';
import { APP_CONFIG } from '@nalunpos/shared/data-access';
import { TenantCreateFormComponent } from './tenant-create-form.component';

describe('TenantCreateFormComponent', () => {
  let fixture: ComponentFixture<TenantCreateFormComponent>;
  let component: TenantCreateFormComponent;
  let httpTesting: HttpTestingController;
  const close = vi.fn();

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [TenantCreateFormComponent, MatSnackBarModule],
      providers: [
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
        { provide: MatDialogRef, useValue: { close } },
      ],
    });
    httpTesting = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(TenantCreateFormComponent);
    component = fixture.componentInstance;
  });

  afterEach(() => {
    httpTesting.verify();
    close.mockReset();
  });

  it('envía la moneda base elegida en un único POST al aprovisionar el tenant', async () => {
    expect(component['formModel']().baseCurrency).toBe('');

    component['formModel'].set({
      name: 'Empresa Demo',
      documentNumber: '20601234567',
      baseCurrency: 'PEN',
      adminEmail: 'admin@empresa.demo',
      adminPassword: 'ClaveSegura#2026',
    });

    await component['onSubmit']();

    const posts = httpTesting.match((req) => req.method === 'POST');
    expect(posts).toHaveLength(1);

    const request = posts[0];
    expect(request?.request.url).toBe('https://api.nalunpos.com/api/v1/platform/tenants');
    expect(request?.request.body).toEqual({
      name: 'Empresa Demo',
      documentNumber: '20601234567',
      baseCurrency: 'PEN',
      adminEmail: 'admin@empresa.demo',
      adminPassword: 'ClaveSegura#2026',
    });

    request?.flush('tenant-1');
    fixture.detectChanges();

    expect(close).toHaveBeenCalledWith(true);
  });
});
