import type { OnInit } from '@angular/core';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import type { PageEvent } from '@angular/material/paginator';
import { MatPaginatorModule } from '@angular/material/paginator';
import { MatTableModule } from '@angular/material/table';
import { AppDatePipe, AppNumberPipe } from '@nalunpos/shared/util';
import type { ProductDto } from '@nalunpos/shared/data-access';
import type { PageHeroConfig } from '@nalunpos/shared/ui';
import {
  AdvancedFilterDrawerComponent,
  ConfirmationDialogService,
  MetricsBentoGridComponent,
  openFormDialog,
  PageHeroCardComponent,
  QuickFilterBarComponent,
} from '@nalunpos/shared/ui';
import { ProductFormComponent } from '../../components/product-form/product-form.component';
import { ProductListStore } from '../../stores/product-list.store';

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
  providers: [ProductListStore],
  templateUrl: './product-list.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductListComponent implements OnInit {
  private readonly store = inject(ProductListStore);
  private readonly dialog = inject(MatDialog);
  private readonly confirmationService = inject(ConfirmationDialogService);

  protected readonly displayedColumns: string[] = [
    'product',
    'category',
    'price',
    'isActive',
    'createdAtUtc',
    'actions',
  ];

  // ── Estado presentado desde el store del feature ──
  protected readonly products = this.store.products;
  protected readonly categories = this.store.categories;
  protected readonly totalCount = this.store.totalCount;
  protected readonly pageSize = this.store.pageSize;
  protected readonly pageIndex = this.store.pageIndex;
  protected readonly searchTerm = this.store.searchTerm;
  protected readonly createdFromLocal = this.store.createdFromLocal;
  protected readonly createdToLocal = this.store.createdToLocal;
  protected readonly isLoading = this.store.isLoading;
  protected readonly errorMessage = this.store.errorMessage;
  protected readonly selectedStatusFilter = this.store.selectedStatusFilter;
  protected readonly selectedCategoryId = this.store.selectedCategoryId;
  protected readonly activeFilterCount = this.store.activeFilterCount;
  protected readonly rows = this.store.rows;
  protected readonly metricsCards = this.store.metricsCards;
  protected readonly filterTabs = this.store.filterTabs;
  protected readonly drawerConfig = this.store.drawerConfig;
  protected readonly drawerSelectValues = this.store.drawerSelectValues;
  protected readonly showAdvancedFilters = signal(false);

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

  ngOnInit(): void {
    this.store.initialize();
  }

  protected loadProducts(): void {
    this.store.loadProducts();
  }

  protected onSearchChange(term: string): void {
    this.store.onSearchChange(term);
  }

  protected onCreatedFromChange(localDate: string): void {
    this.store.onCreatedFromChange(localDate);
  }

  protected onCreatedToChange(localDate: string): void {
    this.store.onCreatedToChange(localDate);
  }

  protected onPageChange(event: PageEvent): void {
    this.store.setPage(event.pageIndex, event.pageSize);
  }

  protected setStatusFilter(filter: string): void {
    this.store.setStatusFilter(filter);
  }

  protected setCategoryFilter(categoryId: string): void {
    this.store.setCategoryFilter(categoryId);
  }

  protected clearFilters(): void {
    this.store.clearFilters();
  }

  protected onDrawerSelectChange(event: { section: string; value: string }): void {
    this.store.onDrawerSelectChange(event);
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
      if (saved) this.store.refreshProductsAndSummary();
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
        this.store.changeProductStatus(product, newStatus);
      });
  }
}
