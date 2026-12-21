import '@angular/compiler';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient, type HttpParams } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import type { CategoryDto, CategorySummaryDto, PagedResult } from '@nalunpos/shared/data-access';
import { APP_CONFIG, CategoryApiService } from '@nalunpos/shared/data-access';
import { CategoryListComponent } from './category-list.component';

describe('CategoryListComponent', () => {
  let httpTesting: HttpTestingController;

  const apiUrl = 'https://api.nalunpos.com';
  const categoriesUrl = `${apiUrl}/api/v1/categories`;
  const summaryUrl = `${categoriesUrl}/summary`;

  const categories: CategoryDto[] = [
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

  const pagedResult: PagedResult<CategoryDto> = {
    items: categories,
    pageNumber: 1,
    pageSize: 10,
    totalCount: 2,
    totalPages: 1,
    hasPreviousPage: false,
    hasNextPage: false,
  };

  const summary: CategorySummaryDto = {
    total: 17,
    active: 16,
    inactive: 1,
    createdThisMonth: 8,
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [CategoryListComponent],
      providers: [
        CategoryApiService,
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: APP_CONFIG,
          useFactory: () => ({
            apiUrl,
            appName: 'NalunPos Test',
            production: false,
          }),
        },
      ],
    });

    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpTesting.verify());

  function expectSummaryRequest() {
    return httpTesting.expectOne(
      (request) => request.method === 'GET' && request.url === summaryUrl,
    );
  }

  function expectCategoriesRequest(matcher?: (params: HttpParams) => boolean) {
    return httpTesting.expectOne(
      (request) =>
        request.method === 'GET' &&
        request.url === categoriesUrl &&
        (matcher === undefined || matcher(request.params)),
    );
  }

  it('carga inicial pide listado y resumen, pinta contadores reales y usa "—" si el resumen falla', () => {
    const successFixture = TestBed.createComponent(CategoryListComponent);
    successFixture.detectChanges();

    expectSummaryRequest().flush(summary);
    expectCategoriesRequest().flush(pagedResult);
    successFixture.detectChanges();

    const success = successFixture.componentInstance;
    expect(success['categories']()).toEqual(categories);
    expect(success['totalCount']()).toBe(2);
    expect(success['summary']()).toEqual({
      total: 17,
      active: 16,
      inactive: 1,
      createdThisMonth: 8,
    });

    const cards = success['metricsCards']();
    expect(cards.map((card) => card.value)).toEqual([17, 16, 1, 8]);
    expect(cards.map((card) => card.label)).toEqual([
      'Total Categorías',
      'Categorías Activas',
      'Inactivas / Borrador',
      'Creadas este mes',
    ]);

    const tabs = success['filterTabs']();
    expect(tabs.map((tab) => tab.label)).toEqual(['Todas (17)', 'Activas (16)', 'Inactivas (1)']);

    successFixture.destroy();

    const failureFixture = TestBed.createComponent(CategoryListComponent);
    failureFixture.detectChanges();

    expectSummaryRequest().flush(
      { title: 'Error', detail: 'Fallo de prueba', status: 500 },
      { status: 500, statusText: 'Server Error' },
    );
    expectCategoriesRequest().flush(pagedResult);
    failureFixture.detectChanges();

    const failure = failureFixture.componentInstance;
    expect(failure['summary']()).toBeNull();

    const failureCards = failure['metricsCards']();
    expect(failureCards).toHaveLength(4);
    expect(failureCards.every((card) => card.value === '—')).toBe(true);
    expect(failureCards.every((card) => card.topIndicator === '—')).toBe(true);

    const failureTabs = failure['filterTabs']();
    expect(failureTabs.map((tab) => tab.label)).toEqual([
      'Todas (—)',
      'Activas (—)',
      'Inactivas (—)',
    ]);
    expect(failureTabs.every((tab) => tab.label.endsWith('(—)'))).toBe(true);
  });

  it('cambiar un filtro cancela la petición anterior y envía createdFrom/createdTo en UTC [inicio local, siguiente día local)', () => {
    const expectedCreatedFrom = new Date(2026, 1, 1, 0, 0, 0, 0).toISOString();
    const expectedCreatedTo = new Date(2026, 2, 1, 0, 0, 0, 0).toISOString();

    const fixture = TestBed.createComponent(CategoryListComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;

    expectSummaryRequest().flush(summary);
    const initialRequest = expectCategoriesRequest();

    component['onCreatedFromChange']('2026-02-01');
    const fromOnlyRequest = expectCategoriesRequest(
      (params) => params.get('createdFrom') === expectedCreatedFrom,
    );
    expect(initialRequest.cancelled).toBe(true);

    component['onCreatedToChange']('2026-02-28');
    const finalRequest = expectCategoriesRequest(
      (params) =>
        params.get('createdFrom') === expectedCreatedFrom &&
        params.get('createdTo') === expectedCreatedTo,
    );

    expect(fromOnlyRequest.cancelled).toBe(true);
    expect(finalRequest.request.params.get('createdFrom')).toBe(expectedCreatedFrom);
    expect(finalRequest.request.params.get('createdTo')).toBe(expectedCreatedTo);

    finalRequest.flush(pagedResult);
  });
});
