import type { OnInit } from '@angular/core';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import type { PageEvent } from '@angular/material/paginator';
import { MatPaginatorModule } from '@angular/material/paginator';
import { MatTableModule } from '@angular/material/table';
import { AppDatePipe, AppNumberPipe } from '@nalunpos/shared/util';
import type {
  AppError,
  CategoryDto,
  CategorySummaryDto,
  PagedResult,
  ProductDto,
  ProductSummaryDto,
} from '@nalunpos/shared/data-access';
import { CategoryApiService, ProductApiService } from '@nalunpos/shared/data-access';
import type {
  FilterDrawerConfig,
  MetricCardConfig,
  PageHeroConfig,
  QuickFilterTab,
} from '@nalunpos/shared/ui';
import {
  AdvancedFilterDrawerComponent,
  ConfirmationDialogService,
  MetricsBentoGridComponent,
  NotificationService,
  openFormDialog,
  PageHeroCardComponent,
  QuickFilterBarComponent,
} from '@nalunpos/shared/ui';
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
import { ProductFormComponent } from '../../components/product-form/product-form.component';
import {
  PRODUCT_STATUSES,
  PRODUCT_STATUS_LABELS,
  toProductSummaryCounters,
  type ProductStatus,
  type ProductStatusFilter,
  type ProductSummaryCounters,
} from '../../models/product-list.model';

interface ProductRow {
  product: ProductDto;
  categoryName: string;
}

/** Resultado interno de una carga del listado, incluido el error tipado. */
interface ProductListLoadOutcome {
  result: PagedResult<ProductDto> | null;
  error: AppError | null;
}

const ALL_FILTER_VALUE = 'all' as const;
const STATUS_SECTION = 'Estado';
const CATEGORY_SECTION = 'Categoría';
const SEARCH_DEBOUNCE_MS = 300;

@Component({
  selector: 'app-product-list',
  standalone: true,
  imports: [
    AppDatePipe,
    AppNumberPipe,
    MatTableModule,
    MatPaginatorModule,
    MatDialogModule,
    PageHeroCardComponent,
    MetricsBentoGridComponent,
    QuickFilterBarComponent,
    AdvancedFilterDrawerComponent,
  ],
  templateUrl: './product-list.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductListComponent implements OnInit {
  private readonly productApiService = inject(ProductApiService);
  private readonly categoryApiService = inject(CategoryApiService);
  private readonly dialog = inject(MatDialog);
  private readonly notification = inject(NotificationService);
  private readonly confirmationService = inject(ConfirmationDialogService);
  private readonly destroyRef = inject(DestroyRef);

  /** Dispara recargas inmediatas: filtros, paginación, aplicar/sincronizar y refrescos CRUD. */
  private readonly reloadTrigger$ = new Subject<void>();

  /** Búsqueda con debounce; converge en el mismo flujo reactivo del listado. */
  private readonly searchTrigger$ = new Subject<void>();

  protected readonly displayedColumns: string[] = [
    'product',
    'category',
    'price',
    'isActive',
    'createdAtUtc',
    'actions',
  ];

  // ── Estado reactivo (Signal-First) ──
  protected readonly products = signal<ProductDto[]>([]);
  protected readonly categories = signal<CategoryDto[]>([]);
  /** Contadores de productos del tenant (independientes de la página y filtros). */
  protected readonly summary = signal<ProductSummaryCounters | null>(null);
  /** Categorías activas del tenant según `GET /categories/summary` (`summary.active`). */
  protected readonly categoriesSummary = signal<number | null>(null);
  protected readonly totalCount = signal(0);
  protected readonly pageSize = signal(10);
  protected readonly pageIndex = signal(0);
  protected readonly searchTerm = signal('');
  protected readonly isLoading = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  protected readonly statusLabels = PRODUCT_STATUS_LABELS;
  protected readonly selectedStatusFilter = signal<ProductStatusFilter>(ALL_FILTER_VALUE);
  protected readonly selectedCategoryId = signal<string>(ALL_FILTER_VALUE);
  protected readonly showAdvancedFilters = signal(false);

  /**
   * Número real de filtros activos que muestra la barra rápida. Cuenta búsqueda,
   * estado y categoría; nunca es una cifra fija.
   */
  protected readonly activeFilterCount = computed(() => {
    let count = 0;
    if (this.searchTerm().trim().length > 0) count += 1;
    if (this.selectedStatusFilter() !== ALL_FILTER_VALUE) count += 1;
    if (this.selectedCategoryId() !== ALL_FILTER_VALUE) count += 1;
    return count;
  });

  // ── Derivados ──
  private readonly categoryNames = computed(() => {
    const names = new Map<string, string>();
    for (const category of this.categories()) {
      names.set(category.id, category.name);
    }
    return names;
  });

  protected readonly rows = computed<ProductRow[]>(() =>
    this.products().map((product) => ({
      product,
      categoryName: this.categoryNames().get(product.categoryId) ?? 'Sin categoría',
    })),
  );

  // ── Configuración del Hero (estática) ──
  protected readonly heroConfig: PageHeroConfig = {
    badge: 'CATÁLOGO DE PRODUCTOS • POS OPERATIVO',
    title: 'Gestión de',
    titleHighlight: 'Productos',
    description:
      'Catálogo comercial, precios de venta y clasificación de productos. El stock se registra en Inventario como movimiento inicial.',
    imageUrl:
      'https://res.cloudinary.com/dmy8wn3vg/image/upload/v1789420865/Gemini_Generated_Image_21pnr121pnr121pn_esc71v.jpg',
    imageAlt: 'Abstract crystalline 3D geometric product catalog',
    primaryAction: { label: 'Nuevo Producto' },
    secondaryAction: { label: 'Exportar' },
  };

  // ── Métricas: solo datos reales de los summaries; "—" si la consulta falla ──
  protected readonly metricsCards = computed<MetricCardConfig[]>(() => {
    const summary = this.summary();
    const total = summary?.total;
    const availableCategories = this.categoriesSummary();
    const share = (part: number | undefined): number => {
      if (summary === null || total === undefined || total === 0 || part === undefined) {
        return 0;
      }
      return Math.round((part / total) * 100);
    };

    return [
      {
        label: 'Total Productos',
        value: total ?? '—',
        badge: 'En catálogo',
        badgeHasArrow: true,
        topIndicator: total ?? '—',
        progressPercent: summary ? 100 : 0,
        colorVariant: 'purple',
      },
      {
        label: 'Productos Activos',
        value: summary?.active ?? '—',
        badge: 'En POS',
        topIndicator: summary ? `${share(summary.active)}%` : '—',
        progressPercent: share(summary?.active),
        colorVariant: 'blue',
      },
      {
        label: 'Inactivos / Borrador',
        value: summary?.inactive ?? '—',
        badge: 'Sin publicar',
        badgeHasPing: (summary?.inactive ?? 0) > 0,
        topIndicator: summary ? `${share(summary.inactive)}%` : '—',
        progressPercent: share(summary?.inactive),
        colorVariant: 'orchid',
      },
      {
        label: 'Categorías Disponibles',
        value: availableCategories ?? '—',
        badge: 'Clasificación',
        topIndicator: availableCategories === null ? '—' : 'CAT',
        progressPercent: availableCategories === null ? 0 : 100,
        colorVariant: 'cobalt',
      },
    ];
  });

  // ── Tabs de filtro rápido con contadores reales del summary ──
  protected readonly filterTabs = computed<QuickFilterTab[]>(() => {
    const summary = this.summary();
    const count = (value: number | undefined): string =>
      summary === null || value === undefined ? '—' : String(value);

    return [
      {
        key: 'all',
        label: `Todos (${count(summary?.total)})`,
        colorVariant: 'default',
      },
      {
        key: 'Active',
        label: `${this.statusLabels.Active} (${count(summary?.active)})`,
        colorVariant: 'blue',
      },
      {
        key: 'Inactive',
        label: `${this.statusLabels.Inactive} (${count(summary?.inactive)})`,
        colorVariant: 'orchid',
        hasPing: (summary?.inactive ?? 0) > 0,
      },
    ];
  });

  // ── Drawer de filtros avanzados: estado + categoría (todo server-side) ──
  protected readonly drawerConfig = computed<FilterDrawerConfig>(() => ({
    title: 'Filtros Avanzados',
    sections: [
      {
        label: STATUS_SECTION,
        type: 'select',
        selectOptions: [
          { label: 'Todos los estados', value: ALL_FILTER_VALUE },
          ...PRODUCT_STATUSES.map((status) => ({
            label: this.statusLabels[status],
            value: status,
          })),
        ],
      },
      {
        label: CATEGORY_SECTION,
        type: 'select',
        selectOptions: [
          { label: 'Todas', value: ALL_FILTER_VALUE },
          ...this.categories().map((category) => ({
            label: category.name,
            value: category.id,
          })),
        ],
      },
    ],
  }));

  protected readonly drawerSelectValues = computed<Readonly<Record<string, string>>>(() => ({
    [STATUS_SECTION]: this.selectedStatusFilter(),
    [CATEGORY_SECTION]: this.selectedCategoryId(),
  }));

  ngOnInit(): void {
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
          this.isLoading.set(true);
          this.errorMessage.set(null);
        }),
        switchMap(() => {
          const filter = this.selectedStatusFilter();
          const isActive = filter === 'Active' ? true : filter === 'Inactive' ? false : undefined;
          const categoryFilter = this.selectedCategoryId();
          const categoryId = categoryFilter === ALL_FILTER_VALUE ? undefined : categoryFilter;

          return this.productApiService
            .getProducts(
              this.pageIndex() + 1,
              this.pageSize(),
              this.searchTerm(),
              categoryId,
              isActive,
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

  /**
   * Carga los contadores agregados de productos. Si falla, las tarjetas y tabs
   * muestran "—": nunca se rellenan con números calculados desde la página.
   */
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

  /**
   * Carga la tarjeta de categorías disponibles con `GET /categories/summary`.
   * Usa `summary.active` (categorías activas), no `summary.total`.
   */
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

  /** Recarga listado y contadores tras crear, editar o cambiar el estado de un producto. */
  private refreshProductsAndSummary(): void {
    this.loadSummary();
    this.loadProducts();
  }

  protected loadProducts(): void {
    this.reloadTrigger$.next();
  }

  protected loadCategories(): void {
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

  protected onSearchChange(term: string): void {
    this.searchTerm.set(term);
    this.pageIndex.set(0);
    this.searchTrigger$.next();
  }

  protected onPageChange(event: PageEvent): void {
    this.pageIndex.set(event.pageIndex);
    this.pageSize.set(event.pageSize);
    this.loadProducts();
  }

  protected setStatusFilter(filter: string): void {
    if (filter !== ALL_FILTER_VALUE && !PRODUCT_STATUSES.includes(filter as ProductStatus)) {
      return;
    }
    this.selectedStatusFilter.set(filter as ProductStatusFilter);
    this.pageIndex.set(0);
    this.loadProducts();
  }

  protected setCategoryFilter(categoryId: string): void {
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

  protected clearFilters(): void {
    this.searchTerm.set('');
    this.selectedStatusFilter.set(ALL_FILTER_VALUE);
    this.selectedCategoryId.set(ALL_FILTER_VALUE);
    this.pageIndex.set(0);
    this.loadProducts();
  }

  protected onDrawerSelectChange(event: { section: string; value: string }): void {
    if (event.section === STATUS_SECTION) {
      this.setStatusFilter(event.value);
    } else if (event.section === CATEGORY_SECTION) {
      this.setCategoryFilter(event.value);
    }
  }

  protected toggleAdvancedFilters(): void {
    this.showAdvancedFilters.update((value) => !value);
  }

  protected openProductDialog(product?: ProductDto): void {
    const dialogRef = openFormDialog(this.dialog, ProductFormComponent, {
      size: 'lg',
      panelClass: 'dark-dialog-panel',
      disableClose: true,
      data: { product, categories: this.categories() },
    });

    dialogRef.afterClosed().subscribe((saved) => {
      if (saved) this.refreshProductsAndSummary();
    });
  }

  protected onToggleStatus(product: ProductDto): void {
    const newStatus = !product.isActive;
    const actionTitle = newStatus ? 'Activar Producto' : 'Desactivar Producto';
    const actionLabel = newStatus ? 'activar' : 'desactivar';

    this.confirmationService
      .confirm({
        title: actionTitle,
        message: `¿Estás seguro de que deseas ${actionLabel} el producto "${product.name}"?`,
        confirmText: newStatus ? 'SÍ, ACTIVAR' : 'SÍ, DESACTIVAR',
        variant: newStatus ? 'purple' : 'orchid',
      })
      .subscribe((confirmed) => {
        if (!confirmed) return;

        this.productApiService.changeProductStatus(product.id, newStatus).subscribe({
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
      });
  }
}
