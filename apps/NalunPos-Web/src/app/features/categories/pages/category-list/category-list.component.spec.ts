import '@angular/compiler';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { Subject, of, throwError } from 'rxjs';
import type { CategoryDto, CategorySummaryDto, PagedResult } from '@nalunpos/shared/data-access';
import { CategoryApiService } from '@nalunpos/shared/data-access';
import { ConfirmationDialogService, NotificationService } from '@nalunpos/shared/ui';
import { CategoryListComponent } from './category-list.component';

describe('CategoryListComponent', () => {
  let component: CategoryListComponent;
  let apiMock: {
    getCategories: ReturnType<typeof vi.fn>;
    getCategoriesSummary: ReturnType<typeof vi.fn>;
    changeCategoryStatus: ReturnType<typeof vi.fn>;
  };
  let dialogMock: {
    open: ReturnType<typeof vi.fn>;
  };
  let confirmationMock: {
    confirm: ReturnType<typeof vi.fn>;
  };
  let notificationMock: {
    success: ReturnType<typeof vi.fn>;
    error: ReturnType<typeof vi.fn>;
    warning: ReturnType<typeof vi.fn>;
  };

  const mockCategories: CategoryDto[] = [
    {
      id: 'cat-1',
      name: 'Bebidas',
      description: 'Bebidas frías',
      isActive: true,
      createdAtUtc: '2026-12-12T00:00:00Z',
      updatedAtUtc: null,
    },
    {
      id: 'cat-2',
      name: 'Insumos',
      description: null,
      isActive: false,
      createdAtUtc: '2026-12-13T00:00:00Z',
      updatedAtUtc: null,
    },
  ];

  const mockPagedResult: PagedResult<CategoryDto> = {
    items: mockCategories,
    pageNumber: 1,
    pageSize: 10,
    totalCount: 2,
    totalPages: 1,
    hasPreviousPage: false,
    hasNextPage: false,
  };

  const mockSummary: CategorySummaryDto = {
    total: 17,
    active: 16,
    inactive: 1,
    createdThisMonth: 8,
  };

  beforeEach(() => {
    apiMock = {
      getCategories: vi.fn().mockReturnValue(of(mockPagedResult)),
      getCategoriesSummary: vi.fn().mockReturnValue(of(mockSummary)),
      changeCategoryStatus: vi.fn().mockReturnValue(of(undefined)),
    };

    dialogMock = {
      open: vi.fn().mockReturnValue({
        afterClosed: vi.fn().mockReturnValue(of(false)),
      }),
    };

    confirmationMock = {
      confirm: vi.fn().mockReturnValue(of(true)),
    };

    notificationMock = {
      success: vi.fn(),
      error: vi.fn(),
      warning: vi.fn(),
    };

    TestBed.configureTestingModule({
      providers: [
        { provide: CategoryApiService, useValue: apiMock },
        { provide: MatDialog, useValue: dialogMock },
        { provide: ConfirmationDialogService, useValue: confirmationMock },
        { provide: NotificationService, useValue: notificationMock },
      ],
    });

    TestBed.overrideComponent(CategoryListComponent, {
      set: {
        template: '<div></div>',
        imports: [],
      },
    });

    const fixture = TestBed.createComponent(CategoryListComponent);
    component = fixture.componentInstance;
  });

  it('debe cargar el resumen real y el listado al iniciar, reflejándolos en tarjetas y tabs', () => {
    component.ngOnInit();

    expect(apiMock.getCategoriesSummary).toHaveBeenCalledTimes(1);
    expect(apiMock.getCategories).toHaveBeenCalledWith(
      expect.objectContaining({ PageNumber: 1, PageSize: 10 }),
    );
    expect(component['categories']()).toEqual(mockCategories);
    expect(component['totalCount']()).toBe(2);
    expect(component['summary']()).toEqual({
      total: 17,
      active: 16,
      inactive: 1,
      createdThisMonth: 8,
    });

    const cards = component['metricsCards']();
    expect(cards.map((card) => card.value)).toEqual([17, 16, 1, 8]);
    expect(cards.map((card) => card.label)).toEqual([
      'Total Categorías',
      'Categorías Activas',
      'Inactivas / Borrador',
      'Creadas este mes',
    ]);

    const tabs = component['filterTabs']();
    expect(tabs.map((tab) => tab.label)).toEqual(['Todas (17)', 'Activas (16)', 'Inactivas (1)']);
  });

  it('debe aplicar búsqueda, estado y rango UTC [from, to) en el servidor y volver a la página 1', () => {
    component.ngOnInit();
    component['onPageChange']({ pageIndex: 2, pageSize: 25, length: 100 });
    apiMock.getCategories.mockClear();

    component['onSearchChange']('  bebidas%  ');
    expect(component['pageIndex']()).toBe(0);
    expect(apiMock.getCategories).toHaveBeenLastCalledWith(
      expect.objectContaining({
        PageNumber: 1,
        PageSize: 25,
        SearchTerm: 'bebidas%',
      }),
    );

    component['setStatusFilter']('Active');
    expect(apiMock.getCategories).toHaveBeenLastCalledWith(
      expect.objectContaining({ PageNumber: 1, IsActive: true }),
    );

    component['setStatusFilter']('Inactive');
    expect(apiMock.getCategories).toHaveBeenLastCalledWith(
      expect.objectContaining({ PageNumber: 1, IsActive: false }),
    );

    component['onCreatedFromChange']('2026-02-01');
    component['onCreatedToChange']('2026-02-28');
    expect(apiMock.getCategories).toHaveBeenLastCalledWith(
      expect.objectContaining({
        PageNumber: 1,
        CreatedFrom: new Date(2026, 1, 1, 0, 0, 0, 0).toISOString(),
        CreatedTo: new Date(2026, 2, 1, 0, 0, 0, 0).toISOString(),
      }),
    );
  });

  it('debe cancelar la petición anterior con switchMap cuando cambia un filtro', () => {
    const first$ = new Subject<PagedResult<CategoryDto>>();
    const second$ = new Subject<PagedResult<CategoryDto>>();
    let call = 0;
    apiMock.getCategories.mockImplementation(() => (call++ === 0 ? first$ : second$));

    component.ngOnInit();
    component['onSearchChange']('bebidas');

    first$.next({ ...mockPagedResult, items: [mockCategories[0]!], totalCount: 1 });
    second$.next(mockPagedResult);

    expect(component['categories']()).toEqual(mockCategories);
    expect(component['totalCount']()).toBe(2);
  });

  it('debe mostrar "—" en tarjetas y tabs si el resumen falla, sin ceros falsos', () => {
    apiMock.getCategoriesSummary.mockReturnValue(
      throwError(() => ({ code: 'HTTP_500', message: 'Fallo', status: 500 })),
    );

    component.ngOnInit();

    expect(component['summary']()).toBeNull();
    const cards = component['metricsCards']();
    expect(cards).toHaveLength(4);
    expect(cards.every((card) => card.value === '—')).toBe(true);
    expect(cards.every((card) => card.topIndicator === '—')).toBe(true);

    const tabs = component['filterTabs']();
    expect(tabs.every((tab) => tab.label.endsWith('(—)'))).toBe(true);
  });

  it('debe recargar resumen y listado tras crear/editar y tras activar/desactivar', () => {
    component.ngOnInit();
    apiMock.getCategories.mockClear();
    apiMock.getCategoriesSummary.mockClear();

    dialogMock.open.mockReturnValue({
      afterClosed: vi.fn().mockReturnValue(of(true)),
    });
    component['openCategoryDialog'](mockCategories[0]);

    expect(apiMock.getCategories).toHaveBeenCalledTimes(1);
    expect(apiMock.getCategoriesSummary).toHaveBeenCalledTimes(1);

    apiMock.getCategories.mockClear();
    apiMock.getCategoriesSummary.mockClear();
    component['onDeactivate'](mockCategories[0]!);

    expect(apiMock.changeCategoryStatus).toHaveBeenCalledWith('cat-1', false);
    expect(apiMock.getCategories).toHaveBeenCalledTimes(1);
    expect(apiMock.getCategoriesSummary).toHaveBeenCalledTimes(1);
  });
});
