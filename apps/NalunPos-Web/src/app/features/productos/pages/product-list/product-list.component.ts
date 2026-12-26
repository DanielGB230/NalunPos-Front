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
import { catchError, of } from 'rxjs';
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
  protected readonly selectedStatusFilter = signal<ProductStatusFilter>('all');
  protected readonly showAdvancedFilters = signal(false);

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

  // ── Drawer de filtros avanzados (estático) ──
  protected readonly drawerConfig: FilterDrawerConfig = {
    title: 'Filtros Avanzados',
    sections: [
      {
        label: 'Estado Comercial',
        type: 'checkboxes',
        note: 'Selección múltiple',
        options: [
          { label: 'Todos', value: 'all', checked: true },
          { label: 'Activos', value: 'Active', checked: true, colorVariant: 'blue' },
          { label: 'Inactivos', value: 'Inactive', colorVariant: 'orchid' },
        ],
      },
      {
        label: 'Ordenar Por',
        type: 'select',
        selectOptions: [
          { label: 'Nombre (A-Z)', value: 'name' },
          { label: 'Fecha de Creación (Más reciente)', value: 'date-desc', selected: true },
          { label: 'Fecha de Creación (Más antigua)', value: 'date-asc' },
        ],
      },
    ],
  };

  ngOnInit(): void {
    this.loadSummary();
    this.loadCategoriesSummary();
    this.loadProducts();
    this.loadCategories();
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
    this.isLoading.set(true);
    this.errorMessage.set(null);

    const filter = this.selectedStatusFilter();
    const isActive = filter === 'Active' ? true : filter === 'Inactive' ? false : undefined;

    this.productApiService
      .getProducts(this.pageIndex() + 1, this.pageSize(), this.searchTerm(), undefined, isActive)
      .subscribe({
        next: (result) => {
          this.products.set(result.items);
          this.totalCount.set(result.totalCount);
          this.isLoading.set(false);
        },
        error: (error: AppError) => {
          this.isLoading.set(false);
          this.errorMessage.set(
            error.message || 'No se pudieron cargar los productos del tenant activo.',
          );
          this.notification.error('Error al conectar con el servidor.', 'Error de carga');
        },
      });
  }

  protected loadCategories(): void {
    this.categoryApiService.getCategories({ PageNumber: 1, PageSize: 100 }).subscribe({
      next: (result) => this.categories.set(result.items),
      error: () => this.categories.set([]),
    });
  }

  protected onSearchChange(term: string): void {
    this.searchTerm.set(term);
    this.pageIndex.set(0);
    this.loadProducts();
  }

  protected onPageChange(event: PageEvent): void {
    this.pageIndex.set(event.pageIndex);
    this.pageSize.set(event.pageSize);
    this.loadProducts();
  }

  protected setStatusFilter(filter: string): void {
    if (filter !== 'all' && !PRODUCT_STATUSES.includes(filter as ProductStatus)) {
      return;
    }
    this.selectedStatusFilter.set(filter as ProductStatusFilter);
    this.pageIndex.set(0);
    this.loadProducts();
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
