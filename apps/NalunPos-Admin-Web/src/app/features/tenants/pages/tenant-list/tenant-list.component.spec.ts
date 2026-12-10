import '@angular/compiler';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { Subject, of, throwError } from 'rxjs';
import { MatDialog } from '@angular/material/dialog';
import type { PageEvent } from '@angular/material/paginator';
import { TenantListComponent } from './tenant-list.component';
import { TenantApiService } from '../../data-access/tenant-api.service';
import type { TenantDto, TenantSummary } from '../../models/tenant.model';
import type { PagedResult } from '@nalunpos/shared/data-access';
import { ConfirmationDialogService, NotificationService } from '@nalunpos/shared/ui';

describe('TenantListComponent', () => {
  let component: TenantListComponent;
  let apiMock: {
    getTenants: ReturnType<typeof vi.fn>;
    getTenantsSummary: ReturnType<typeof vi.fn>;
    createTenant: ReturnType<typeof vi.fn>;
    getTenantById: ReturnType<typeof vi.fn>;
    updateTenant: ReturnType<typeof vi.fn>;
    changeTenantStatus: ReturnType<typeof vi.fn>;
  };
  let dialogMock: {
    open: ReturnType<typeof vi.fn>;
  };
  let confirmationMock: {
    confirmAsync: ReturnType<typeof vi.fn>;
  };
  let notificationMock: {
    success: ReturnType<typeof vi.fn>;
    error: ReturnType<typeof vi.fn>;
    warning: ReturnType<typeof vi.fn>;
  };

  const mockTenants: TenantDto[] = [
    {
      id: 'tenant-1',
      name: 'Empresa Alfa',
      documentNumber: '20123456789',
      status: 'Active',
      createdAtUtc: '2026-10-28T10:00:00Z',
    },
    {
      id: 'tenant-2',
      name: 'Empresa Beta',
      documentNumber: '20987654321',
      status: 'PendingProvisioning',
      createdAtUtc: '2026-10-28T11:00:00Z',
    },
  ];

  const mockPagedResult: PagedResult<TenantDto> = {
    items: mockTenants,
    pageNumber: 1,
    pageSize: 10,
    totalCount: 2,
    totalPages: 1,
    hasPreviousPage: false,
    hasNextPage: false,
  };

  const mockSummary: TenantSummary = {
    total: 8,
    active: 4,
    pendingProvisioning: 3,
    suspended: 1,
    createdThisMonth: 2,
  };

  beforeEach(async () => {
    apiMock = {
      getTenants: vi.fn().mockReturnValue(of(mockPagedResult)),
      getTenantsSummary: vi.fn().mockReturnValue(of(mockSummary)),
      createTenant: vi.fn(),
      getTenantById: vi.fn().mockReturnValue(of(mockTenants[0]!)),
      updateTenant: vi.fn(),
      changeTenantStatus: vi.fn().mockReturnValue(of(true)),
    };

    dialogMock = {
      open: vi.fn().mockReturnValue({
        afterClosed: vi.fn().mockReturnValue(of(false)),
      }),
    };

    confirmationMock = {
      confirmAsync: vi.fn().mockResolvedValue(true),
    };

    notificationMock = {
      success: vi.fn(),
      error: vi.fn(),
      warning: vi.fn(),
    };

    TestBed.configureTestingModule({
      providers: [
        { provide: TenantApiService, useValue: apiMock },
        { provide: MatDialog, useValue: dialogMock },
        { provide: ConfirmationDialogService, useValue: confirmationMock },
        { provide: NotificationService, useValue: notificationMock },
      ],
    });

    TestBed.overrideComponent(TenantListComponent, {
      set: {
        template: '<div></div>',
        imports: [],
      },
    });

    const fixture = TestBed.createComponent(TenantListComponent);
    component = fixture.componentInstance;
  });

  it('debe crearse correctamente', () => {
    expect(component).toBeTruthy();
  });

  it('debe inicializarse y cargar la lista de tenants en ngOnInit', () => {
    component.ngOnInit();

    expect(apiMock.getTenants).toHaveBeenCalledWith(
      expect.objectContaining({ PageNumber: 1, PageSize: 10 }),
    );
    expect(component['tenants']()).toEqual(mockTenants);
    expect(component['totalCount']()).toBe(2);
    expect(component['isLoading']()).toBe(false);
    expect(component['errorMessage']()).toBeNull();
  });

  it('debe manejar error al cargar tenants y actualizar el estado', () => {
    apiMock.getTenants.mockReturnValue(
      throwError(() => ({
        code: 'HTTP_500',
        message: 'Fallo al conectar con el servidor',
        status: 500,
      })),
    );

    component.ngOnInit();

    expect(component['isLoading']()).toBe(false);
    expect(component['errorMessage']()).toBe('Fallo al conectar con el servidor');
  });

  it('debe usar mensaje fallback si el error no tiene mensaje definido', () => {
    apiMock.getTenants.mockReturnValue(throwError(() => ({})));

    component.ngOnInit();

    expect(component['errorMessage']()).toBe('No se pudieron cargar los Tenants de la plataforma.');
  });

  it('debe actualizar busqueda reactiva y reiniciar a pagina 0', () => {
    component.ngOnInit();
    expect(apiMock.getTenants).toHaveBeenCalledTimes(1);

    component['onSearchChange']('Alfa');

    expect(component['searchTerm']()).toBe('Alfa');
    expect(component['pageIndex']()).toBe(0);
    expect(apiMock.getTenants).toHaveBeenLastCalledWith(
      expect.objectContaining({ PageNumber: 1, PageSize: 10, SearchTerm: 'Alfa' }),
    );
  });

  it('debe actualizar paginacion y solicitar nueva pagina', () => {
    component.ngOnInit();

    const pageEvent: PageEvent = {
      pageIndex: 2,
      pageSize: 25,
      length: 100,
    };

    component['onPageChange'](pageEvent);

    expect(component['pageIndex']()).toBe(2);
    expect(component['pageSize']()).toBe(25);
    expect(apiMock.getTenants).toHaveBeenLastCalledWith(
      expect.objectContaining({ PageNumber: 3, PageSize: 25 }),
    );
  });

  it('debe convertir el dia local a limites UTC inclusivo/exclusivo', () => {
    component.ngOnInit();

    component['onCreatedFromChange']('2026-05-10');
    component['onCreatedToChange']('2026-05-20');

    expect(apiMock.getTenants).toHaveBeenLastCalledWith(
      expect.objectContaining({
        CreatedFrom: new Date(2026, 4, 10, 0, 0, 0, 0).toISOString(),
        CreatedTo: new Date(2026, 4, 21, 0, 0, 0, 0).toISOString(),
      }),
    );
  });

  it('debe cancelar la peticion anterior cuando cambia un filtro (switchMap)', () => {
    const first$ = new Subject<PagedResult<TenantDto>>();
    const second$ = new Subject<PagedResult<TenantDto>>();
    let call = 0;
    apiMock.getTenants.mockImplementation(() => (call++ === 0 ? first$ : second$));

    component.ngOnInit();
    component['onSearchChange']('Alfa');

    first$.next({ ...mockPagedResult, items: [mockTenants[0]!], totalCount: 1 });
    second$.next(mockPagedResult);

    expect(component['tenants']()).toEqual(mockTenants);
    expect(component['totalCount']()).toBe(2);
  });

  it('debe limpiar todos los filtros y recargar desde la primera pagina', () => {
    component.ngOnInit();
    component['onCreatedFromChange']('2026-05-10');
    component['onCreatedToChange']('2026-05-20');
    component['selectedStatusFilter'].set('Suspended');
    apiMock.getTenants.mockClear();

    component['clearFilters']();

    expect(component['searchTerm']()).toBe('');
    expect(component['createdFromLocal']()).toBe('');
    expect(component['createdToLocal']()).toBe('');
    expect(component['selectedStatusFilter']()).toBe('all');
    expect(component['pageIndex']()).toBe(0);
    expect(apiMock.getTenants).toHaveBeenCalledTimes(1);
  });

  it('debe cambiar el filtro rapido de estado en el servidor y reiniciar a pagina 0', () => {
    component.ngOnInit();
    component['onPageChange']({ pageIndex: 2, pageSize: 10, length: 100 });
    apiMock.getTenants.mockClear();

    component['setStatusFilter']('Active');

    expect(component['selectedStatusFilter']()).toBe('Active');
    expect(component['pageIndex']()).toBe(0);
    expect(apiMock.getTenants).toHaveBeenCalledTimes(1);
    expect(apiMock.getTenants).toHaveBeenLastCalledWith(
      expect.objectContaining({ PageNumber: 1, Status: 'Active', Sort: 'CreatedDesc' }),
    );
  });

  it('debe ignorar un estado desconocido sin recargar', () => {
    component.ngOnInit();
    apiMock.getTenants.mockClear();

    component['setStatusFilter']('Inexistente');

    expect(component['selectedStatusFilter']()).toBe('all');
    expect(apiMock.getTenants).not.toHaveBeenCalled();
  });

  it('debe cargar el resumen real y reflejarlo en tabs y tarjetas', () => {
    component.ngOnInit();

    expect(apiMock.getTenantsSummary).toHaveBeenCalledTimes(1);
    expect(component['summary']()).toEqual({
      total: 8,
      active: 4,
      pendingProvisioning: 3,
      suspended: 1,
      createdThisMonth: 2,
    });

    const tabs = component['filterTabs']();
    expect(tabs.map((tab) => tab.label)).toEqual([
      'Todos (8)',
      'Aprovisionando (3)',
      'Activo (4)',
      'Suspendido (1)',
    ]);

    const cards = component['metricsCards']();
    expect(cards.map((card) => card.value)).toEqual([8, 4, 3, 1, 2]);
  });

  it('debe mostrar "—" en tabs y tarjetas si el resumen falla, sin cifras fijas', () => {
    apiMock.getTenantsSummary.mockReturnValue(
      throwError(() => ({ code: 'HTTP_500', message: 'Fallo', status: 500 })),
    );

    component.ngOnInit();

    expect(component['summary']()).toBeNull();
    const cards = component['metricsCards']();
    expect(cards).toHaveLength(5);
    expect(cards.every((card) => card.value === '—')).toBe(true);
    expect(cards.every((card) => card.topIndicator === '—')).toBe(true);

    const tabs = component['filterTabs']();
    expect(tabs.every((tab) => tab.label.endsWith('(—)'))).toBe(true);
  });

  it('debe contar filtros activos reales (busqueda, estado, fechas y orden)', () => {
    component.ngOnInit();
    expect(component['activeFilterCount']()).toBe(0);

    component['onSearchChange']('Alfa');
    expect(component['activeFilterCount']()).toBe(1);

    component['setStatusFilter']('Suspended');
    expect(component['activeFilterCount']()).toBe(2);

    component['onCreatedFromChange']('2026-05-10');
    expect(component['activeFilterCount']()).toBe(3);

    component['onDrawerSelectChange']({ section: 'Orden', value: 'NameAsc' });
    expect(component['activeFilterCount']()).toBe(4);

    component['clearFilters']();
    expect(component['activeFilterCount']()).toBe(0);
    expect(component['sortOption']()).toBe('CreatedDesc');
  });

  it('debe aplicar el orden desde el drawer en el servidor', () => {
    component.ngOnInit();
    apiMock.getTenants.mockClear();

    component['onDrawerSelectChange']({ section: 'Orden', value: 'CreatedAsc' });

    expect(component['sortOption']()).toBe('CreatedAsc');
    expect(component['pageIndex']()).toBe(0);
    expect(apiMock.getTenants).toHaveBeenLastCalledWith(
      expect.objectContaining({ Sort: 'CreatedAsc', PageNumber: 1 }),
    );
  });

  it('debe aplicar el estado desde el select del drawer en el servidor', () => {
    component.ngOnInit();
    apiMock.getTenants.mockClear();

    component['onDrawerSelectChange']({ section: 'Estado', value: 'PendingProvisioning' });

    expect(component['selectedStatusFilter']()).toBe('PendingProvisioning');
    expect(apiMock.getTenants).toHaveBeenLastCalledWith(
      expect.objectContaining({ Status: 'PendingProvisioning', PageNumber: 1 }),
    );
  });

  it('debe refrescar listado y resumen tras cambiar el estado de un tenant', async () => {
    component.ngOnInit();
    apiMock.getTenants.mockClear();
    apiMock.getTenantsSummary.mockClear();

    await component['toggleTenantStatus'](mockTenants[0]!);

    expect(apiMock.getTenants).toHaveBeenCalledTimes(1);
    expect(apiMock.getTenantsSummary).toHaveBeenCalledTimes(1);
  });

  it('debe conmutar la visibilidad de los filtros avanzados', () => {
    expect(component['showAdvancedFilters']()).toBe(false);

    component['toggleAdvancedFilters']();
    expect(component['showAdvancedFilters']()).toBe(true);

    component['toggleAdvancedFilters']();
    expect(component['showAdvancedFilters']()).toBe(false);
  });

  it('debe abrir modal de creacion de tenant y recargar si se crea', () => {
    component.ngOnInit();
    apiMock.getTenants.mockClear();
    dialogMock.open.mockReturnValue({
      afterClosed: vi.fn().mockReturnValue(of(true)),
    });

    component['openCreateModal']();

    expect(dialogMock.open).toHaveBeenCalledOnce();
    expect(apiMock.getTenants).toHaveBeenCalled();
  });

  it('debe abrir modal de creacion de tenant y no recargar si se cancela', () => {
    component.ngOnInit();
    apiMock.getTenants.mockClear();
    dialogMock.open.mockReturnValue({
      afterClosed: vi.fn().mockReturnValue(of(false)),
    });

    component['openCreateModal']();

    expect(dialogMock.open).toHaveBeenCalledOnce();
    expect(apiMock.getTenants).not.toHaveBeenCalled();
  });

  it('debe suspender un tenant activo tras confirmar y recargar la lista', async () => {
    component.ngOnInit();
    apiMock.getTenants.mockClear();

    await component['toggleTenantStatus'](mockTenants[0]!);

    expect(confirmationMock.confirmAsync).toHaveBeenCalledOnce();
    expect(apiMock.changeTenantStatus).toHaveBeenCalledWith('tenant-1', false);
    expect(apiMock.getTenants).toHaveBeenCalledOnce();
    expect(notificationMock.success).toHaveBeenCalledOnce();
  });

  it('debe activar un tenant no activo tras confirmar', async () => {
    await component['toggleTenantStatus'](mockTenants[1]!);

    expect(apiMock.changeTenantStatus).toHaveBeenCalledWith('tenant-2', true);
    expect(notificationMock.success).toHaveBeenCalledOnce();
  });

  it('no debe cambiar el estado si el usuario cancela la confirmacion', async () => {
    confirmationMock.confirmAsync.mockResolvedValue(false);

    await component['toggleTenantStatus'](mockTenants[0]!);

    expect(apiMock.changeTenantStatus).not.toHaveBeenCalled();
    expect(notificationMock.success).not.toHaveBeenCalled();
  });

  it('debe precargar el tenant por ID antes de abrir el modal de edicion', () => {
    component.ngOnInit();
    dialogMock.open.mockReturnValue({
      afterClosed: vi.fn().mockReturnValue(of(true)),
    });
    apiMock.getTenants.mockClear();

    component['openEditModal'](mockTenants[0]!);

    expect(apiMock.getTenantById).toHaveBeenCalledWith('tenant-1');
    expect(dialogMock.open).toHaveBeenCalledOnce();
    expect(apiMock.getTenants).toHaveBeenCalledOnce();
  });
});
