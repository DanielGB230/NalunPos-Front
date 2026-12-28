import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  EMPTY,
  Subject,
  catchError,
  debounceTime,
  expand,
  map,
  merge,
  of,
  reduce,
  startWith,
  switchMap,
  tap,
} from 'rxjs';
import type {
  AppError,
  CategoryDto,
  CategorySummaryDto,
  PagedResult,
  ProductDto,
  ProductSummaryDto,
} from '@nalunpos/shared/data-access';
import { CategoryApiService, ProductApiService } from '@nalunpos/shared/data-access';
import { NotificationService } from '@nalunpos/shared/ui';
import { toUtcStartOfLocalDay, toUtcStartOfNextLocalDay } from '@nalunpos/shared/util';
import {
  PRODUCT_DRAWER_CATEGORY_SECTION,
  PRODUCT_DRAWER_STATUS_SECTION,
  buildProductListDrawerConfig,
  buildProductListDrawerSelectValues,
} from '../models/product-list-drawer.model';
import {
  ALL_FILTER_VALUE,
  hasInvertedProductCreatedRange,
  isProductStatusFilter,
  toProductCategoryIdFilter,
  toProductIsActiveFilter,
  toProductRows,
  toProductSummaryCounters,
  type ProductStatusFilter,
  type ProductSummaryCounters,
} from '../models/product-list.model';
import {
  buildProductFilterTabs,
  buildProductMetricsCards,
} from '../models/product-list-view.model';

/** Resultado interno de una carga del listado, incluido el error tipado. */
interface ProductListLoadOutcome {
  result: PagedResult<ProductDto> | null;
  error: AppError | null;
}

const SEARCH_DEBOUNCE_MS = 300;

/**
 * Estado del listado de productos: filtros, paginación, derivados y flujo de carga.
 * Se provee por el componente (no en root) para que cada instancia tenga su propio ciclo.
 */
@Injectable()
export class ProductListStore {
  private readonly productApiService = inject(ProductApiService);
  private readonly categoryApiService = inject(CategoryApiService);
  private readonly notification = inject(NotificationService);
  private readonly destroyRef = inject(DestroyRef);

  /** Dispara recargas inmediatas: filtros, paginación, aplicar/sincronizar y refrescos CRUD. */
  private readonly reloadTrigger$ = new Subject<void>();
  /** Búsqueda con debounce; converge en el mismo flujo reactivo del listado. */
  private readonly searchTrigger$ = new Subject<void>();
  private streamInitialized = false;

  readonly products = signal<ProductDto[]>([]);
  readonly categories = signal<CategoryDto[]>([]);
  readonly summary = signal<ProductSummaryCounters | null>(null);
  readonly categoriesSummary = signal<number | null>(null);
  readonly totalCount = signal(0);
  readonly pageSize = signal(10);
  readonly pageIndex = signal(0);
  readonly searchTerm = signal('');
  readonly createdFromLocal = signal('');
  readonly createdToLocal = signal('');
  readonly isLoading = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly selectedStatusFilter = signal<ProductStatusFilter>(ALL_FILTER_VALUE);
  readonly selectedCategoryId = signal<string>(ALL_FILTER_VALUE);

  /** Número real de filtros activos: búsqueda, estado, categoría y fechas de alta. */
  readonly activeFilterCount = computed(() => {
    let count = 0;
    if (this.searchTerm().trim().length > 0) count += 1;
    if (this.selectedStatusFilter() !== ALL_FILTER_VALUE) count += 1;
    if (this.selectedCategoryId() !== ALL_FILTER_VALUE) count += 1;
    if (this.createdFromLocal()) count += 1;
    if (this.createdToLocal()) count += 1;
    return count;
  });

  readonly rows = computed(() => toProductRows(this.products(), this.categories()));

  readonly metricsCards = computed(() =>
    buildProductMetricsCards(this.summary(), this.categoriesSummary()),
  );

  readonly filterTabs = computed(() => buildProductFilterTabs(this.summary()));

  readonly drawerConfig = computed(() =>
    buildProductListDrawerConfig(
      this.categories(),
      this.selectedStatusFilter(),
      this.selectedCategoryId(),
      this.createdFromLocal(),
      this.createdToLocal(),
    ),
  );

  readonly drawerSelectValues = computed<Readonly<Record<string, string>>>(() =>
    buildProductListDrawerSelectValues(this.selectedStatusFilter(), this.selectedCategoryId()),
  );

  initialize(): void {
    if (this.streamInitialized) {
      return;
    }
    this.streamInitialized = true;
    this.loadSummary();
    this.loadCategoriesSummary();
    this.setupProductsStream();
    this.loadCategories();
  }

  /**
   * Único flujo reactivo del listado: filtros, paginación y recargas entran sin
   * debounce; la búsqueda entra con debounce. `switchMap` cancela la petición
   * anterior y el `catchError` interno mantiene vivo el flujo tras un error.
   */
  private setupProductsStream(): void {
    merge(
      this.reloadTrigger$.pipe(startWith(undefined)),
      this.searchTrigger$.pipe(debounceTime(SEARCH_DEBOUNCE_MS)),
    )
      .pipe(
        tap(() => {
          this.errorMessage.set(null);
          if (this.hasInvertedCreatedRange()) {
            this.isLoading.set(false);
            this.notification.warning(
              'La fecha "Desde" no puede ser posterior a la fecha "Hasta".',
              'Rango de fechas inválido',
            );
            return;
          }
          this.isLoading.set(true);
        }),
        switchMap(() => {
          if (this.hasInvertedCreatedRange()) {
            return EMPTY;
          }

          return this.productApiService
            .getProducts(
              this.pageIndex() + 1,
              this.pageSize(),
              this.searchTerm(),
              toProductCategoryIdFilter(this.selectedCategoryId()),
              toProductIsActiveFilter(this.selectedStatusFilter()),
              toUtcStartOfLocalDay(this.createdFromLocal()),
              toUtcStartOfNextLocalDay(this.createdToLocal()),
            )
            .pipe(
              map((result): ProductListLoadOutcome => ({ result, error: null })),
              catchError((error: AppError) => of<ProductListLoadOutcome>({ result: null, error })),
            );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(({ result, error }: ProductListLoadOutcome) => {
        this.isLoading.set(false);

        if (error) {
          const message = error.message || 'No se pudieron cargar los productos del tenant activo.';
          this.errorMessage.set(message);
          this.notification.error('Error al conectar con el servidor.', 'Error de carga');
          return;
        }

        if (result) {
          this.products.set(result.items);
          this.totalCount.set(result.totalCount);
        }
      });
  }

  /** Carga los contadores agregados; si falla, las tarjetas y tabs muestran "—". */
  private loadSummary(): void {
    this.productApiService
      .getProductsSummary()
      .pipe(
        catchError(() => of(null)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((summary: ProductSummaryDto | null) =>
        this.summary.set(summary === null ? null : toProductSummaryCounters(summary)),
      );
  }

  /** Carga las categorías activas del tenant usadas por la tarjeta y el filtro. */
  private loadCategoriesSummary(): void {
    this.categoryApiService
      .getCategoriesSummary()
      .pipe(
        catchError(() => of(null)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((summary: CategorySummaryDto | null) =>
        this.categoriesSummary.set(summary === null ? null : Number(summary.active)),
      );
  }

  private loadCategories(): void {
    this.categoryApiService
      .getCategories({ PageNumber: 1, PageSize: 100 })
      .pipe(
        expand((result) =>
          result.pageNumber < result.totalPages
            ? this.categoryApiService.getCategories({
                PageNumber: result.pageNumber + 1,
                PageSize: 100,
              })
            : EMPTY,
        ),
        reduce((all, result) => [...all, ...result.items], [] as CategoryDto[]),
        catchError(() => of<CategoryDto[]>([])),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((categories: CategoryDto[]) => this.categories.set(categories));
  }

  loadProducts(): void {
    this.reloadTrigger$.next();
  }

  /** Recarga listado y contadores tras crear, editar o cambiar el estado de un producto. */
  refreshProductsAndSummary(): void {
    this.loadSummary();
    this.loadProducts();
  }

  onSearchChange(term: string): void {
    this.searchTerm.set(term);
    this.pageIndex.set(0);
    this.searchTrigger$.next();
  }

  onCreatedFromChange(localDate: string): void {
    this.createdFromLocal.set(localDate);
    this.pageIndex.set(0);
    this.loadProducts();
  }

  onCreatedToChange(localDate: string): void {
    this.createdToLocal.set(localDate);
    this.pageIndex.set(0);
    this.loadProducts();
  }

  setPage(pageIndex: number, pageSize: number): void {
    this.pageIndex.set(pageIndex);
    this.pageSize.set(pageSize);
    this.loadProducts();
  }

  setStatusFilter(filter: string): void {
    if (!isProductStatusFilter(filter)) {
      return;
    }
    this.selectedStatusFilter.set(filter);
    this.pageIndex.set(0);
    this.loadProducts();
  }

  setCategoryFilter(categoryId: string): void {
    if (
      categoryId !== ALL_FILTER_VALUE &&
      !this.categories().some((category) => category.id === categoryId)
    ) {
      return;
    }
    this.selectedCategoryId.set(categoryId);
    this.pageIndex.set(0);
    this.loadProducts();
  }

  clearFilters(): void {
    this.searchTerm.set('');
    this.createdFromLocal.set('');
    this.createdToLocal.set('');
    this.selectedStatusFilter.set(ALL_FILTER_VALUE);
    this.selectedCategoryId.set(ALL_FILTER_VALUE);
    this.pageIndex.set(0);
    this.loadProducts();
  }

  onDrawerSelectChange(event: { section: string; value: string }): void {
    if (event.section === PRODUCT_DRAWER_STATUS_SECTION) {
      this.setStatusFilter(event.value);
    } else if (event.section === PRODUCT_DRAWER_CATEGORY_SECTION) {
      this.setCategoryFilter(event.value);
    }
  }

  private hasInvertedCreatedRange(): boolean {
    return hasInvertedProductCreatedRange(this.createdFromLocal(), this.createdToLocal());
  }

  changeProductStatus(product: ProductDto, newStatus: boolean): void {
    this.productApiService
      .changeProductStatus(product.id, newStatus)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.notification.success(
            `El producto "${product.name}" fue ${newStatus ? 'activado' : 'desactivado'} correctamente.`,
            'Éxito',
          );
          this.refreshProductsAndSummary();
        },
        error: (error: AppError) => {
          this.notification.error(error.message, 'Error');
        },
      });
  }
}
