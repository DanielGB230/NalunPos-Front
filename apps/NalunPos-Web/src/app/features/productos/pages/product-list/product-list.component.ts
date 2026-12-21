import type { OnInit } from '@angular/core';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import type { PageEvent } from '@angular/material/paginator';
import { MatPaginatorModule } from '@angular/material/paginator';
import { MatTableModule } from '@angular/material/table';
import { AppDatePipe, AppNumberPipe } from '@nalunpos/shared/util';
import type { AppError, CategoryDto, ProductDto } from '@nalunpos/shared/data-access';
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
import { ProductFormComponent } from '../../components/product-form/product-form.component';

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
  protected readonly totalCount = signal(0);
  protected readonly pageSize = signal(10);
  protected readonly pageIndex = signal(0);
  protected readonly searchTerm = signal('');
  protected readonly isLoading = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  protected readonly selectedStatusFilter = signal<'all' | 'Active' | 'Inactive'>('all');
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

  protected readonly activeCount = computed(
    () => this.products().filter((product) => product.isActive).length,
  );
  protected readonly inactiveCount = computed(
    () => this.products().filter((product) => !product.isActive).length,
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

  // ── Métricas (reactivas sobre signals) ──
  protected readonly metricsCards = computed<MetricCardConfig[]>(() => [
    {
      label: 'Total Productos',
      value: this.totalCount(),
      badge: 'En catálogo',
      badgeHasArrow: true,
      topIndicator: this.totalCount(),
      progressPercent: 85,
      colorVariant: 'purple',
    },
    {
      label: 'Productos Activos',
      value: this.activeCount(),
      badge: 'En POS',
      topIndicator: '✓',
      topIndicatorIsCheck: true,
      progressPercent:
        this.products().length > 0
          ? Math.round((this.activeCount() / this.products().length) * 100)
          : 0,
      colorVariant: 'blue',
    },
    {
      label: 'Inactivos / Borrador',
      value: this.inactiveCount(),
      badge: 'Sin publicar',
      badgeHasPing: true,
      topIndicator: this.inactiveCount(),
      progressPercent:
        this.products().length > 0
          ? Math.round((this.inactiveCount() / this.products().length) * 100)
          : 0,
      colorVariant: 'orchid',
    },
    {
      label: 'Categorías Disponibles',
      value: this.categories().length,
      badge: 'Clasificación',
      topIndicator: 'CAT',
      progressPercent: 100,
      colorVariant: 'cobalt',
    },
  ]);

  // ── Tabs de filtro rápido ──
  protected readonly filterTabs = computed<QuickFilterTab[]>(() => [
    { key: 'all', label: `Todos (${this.totalCount()})`, colorVariant: 'default' },
    { key: 'Active', label: `Activos (${this.activeCount()})`, colorVariant: 'blue' },
    { key: 'Inactive', label: `Inactivos (${this.inactiveCount()})`, colorVariant: 'orchid' },
  ]);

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
    this.loadProducts();
    this.loadCategories();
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
    this.selectedStatusFilter.set(filter as 'all' | 'Active' | 'Inactive');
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
      if (saved) this.loadProducts();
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
            this.loadProducts();
          },
          error: (error: AppError) => {
            this.notification.error(error.message, 'Error');
          },
        });
      });
  }
}
