import '@angular/compiler';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient, type HttpParams } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { MatDialog } from '@angular/material/dialog';
import type { PagedResult, SupplierDto, SupplierSummaryDto } from '@nalunpos/shared/data-access';
import { APP_CONFIG, SupplierApiService } from '@nalunpos/shared/data-access';
import { ConfirmationDialogService, NotificationService } from '@nalunpos/shared/ui';
import { SupplierListComponent } from './supplier-list.component';

describe('SupplierListComponent', () => {
  let httpTesting: HttpTestingController;

  const apiUrl = 'https://api.nalunpos.com';
  const suppliersUrl = `${apiUrl}/api/v1/suppliers`;
  const suppliersSummaryUrl = `${suppliersUrl}/summary`;

  const activeSupplier: SupplierDto = {
    id: 'sup-1',
    name: 'Distribuidora Andina',
    contactName: 'Carlos López',
    email: 'contacto@andina.com',
    phone: '555-1234',
    taxId: '20123456789',
    taxCountryCode: 'PE',
    street: 'Av. Industrial 456',
    city: 'Lima',
    zipCode: '15001',
    country: 'Perú',
    isActive: true,
    createdAtUtc: '2026-10-28T12:00:00Z',
    updatedAtUtc: null,
  };

  const secondActiveSupplier: SupplierDto = {
    ...activeSupplier,
    id: 'sup-2',
    name: 'Comercial Norte',
    taxId: '20987654321',
  };

  const inactiveSupplier: SupplierDto = {
    ...activeSupplier,
    id: 'sup-3',
    name: 'Proveedor Suspendido',
    taxId: '20456789123',
    isActive: false,
  };

  const firstPage: PagedResult<SupplierDto> = {
    items: [activeSupplier, secondActiveSupplier],
    pageNumber: 1,
    pageSize: 10,
    totalCount: 2,
    totalPages: 1,
    hasPreviousPage: false,
    hasNextPage: false,
  };

  // Los contadores reales difieren de la página cargada a propósito: si la UI
  // los calcula con `items`, la prueba falla.
  const suppliersSummary: SupplierSummaryDto = {
    total: 17,
    active: 16,
    inactive: 1,
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [SupplierListComponent],
      providers: [
        SupplierApiService,
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: APP_CONFIG,
          useFactory: () => ({ apiUrl, appName: 'NalunPos Test', production: false }),
        },
      ],
    });

    TestBed.overrideProvider(MatDialog, { useValue: { open: vi.fn() } });
    TestBed.overrideProvider(ConfirmationDialogService, { useValue: { confirm: vi.fn() } });
    TestBed.overrideProvider(NotificationService, {
      useValue: { success: vi.fn(), error: vi.fn(), warning: vi.fn() },
    });

    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  function expectSummaryRequest() {
    return httpTesting.expectOne(
      (request) => request.method === 'GET' && request.url === suppliersSummaryUrl,
    );
  }

  function expectSuppliersRequest(matcher?: (params: HttpParams) => boolean) {
    return httpTesting.expectOne(
      (request) =>
        request.method === 'GET' &&
        request.url === suppliersUrl &&
        (matcher === undefined || matcher(request.params)),
    );
  }

  function flushInitialLoad(): void {
    expectSummaryRequest().flush(suppliersSummary);
    expectSuppliersRequest().flush(firstPage);
  }

  it('toma tarjetas y pestañas solo del summary y elimina la tarjeta con valor fijo', () => {
    const fixture = TestBed.createComponent(SupplierListComponent);
    fixture.detectChanges();
    flushInitialLoad();
    fixture.detectChanges();

    const component = fixture.componentInstance;
    expect(component['totalCount']()).toBe(firstPage.totalCount);

    const cards = component['metricsCards']();
    expect(cards.map((card) => card.value)).toEqual([17, 16, 1]);
    expect(cards.map((card) => card.label)).toEqual([
      'Total Proveedores',
      'Proveedores Activos',
      'Inactivos / Suspendidos',
    ]);

    const tabs = component['filterTabs']();
    expect(tabs.map((tab) => tab.label)).toEqual(['Todos (17)', 'Activos (16)', 'Inactivos (1)']);
  });

  it('al filtrar Inactivos envía isActive=false al servidor y sincroniza el panel de Estado', () => {
    const fixture = TestBed.createComponent(SupplierListComponent);
    fixture.detectChanges();
    flushInitialLoad();
    const component = fixture.componentInstance;

    component['setStatusFilter']('Inactive');

    const inactiveRequest = expectSuppliersRequest(
      (params) => params.get('isActive') === 'false' && params.get('pageNumber') === '1',
    );
    expect(inactiveRequest.request.params.has('searchTerm')).toBe(false);
    inactiveRequest.flush({
      ...firstPage,
      items: [inactiveSupplier],
      totalCount: 1,
    });

    expect(component['selectedStatusFilter']()).toBe('Inactive');

    const drawerConfig = component['drawerConfig']();
    expect(drawerConfig.sections.map((section) => section.label)).toEqual(['Estado']);
    expect(drawerConfig.sections[0]?.type).toBe('select');
    expect(
      drawerConfig.sections[0]?.selectOptions
        ?.filter((option) => option.selected)
        .map((option) => option.value),
    ).toEqual(['Inactive']);
    expect(component['heroConfig'].secondaryAction).toBeUndefined();
  });
});
