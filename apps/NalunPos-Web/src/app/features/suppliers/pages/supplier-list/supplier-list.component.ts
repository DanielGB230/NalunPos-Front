import type { OnInit } from '@angular/core';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import type { PageEvent } from '@angular/material/paginator';
import { MatPaginatorModule } from '@angular/material/paginator';
import { MatTableModule } from '@angular/material/table';
import type { SupplierDto } from '@nalunpos/shared/data-access';
import type { PageHeroConfig } from '@nalunpos/shared/ui';
import {
  AdvancedFilterDrawerComponent,
  ConfirmationDialogService,
  MetricsBentoGridComponent,
  openFormDialog,
  PageHeroCardComponent,
  QuickFilterBarComponent,
} from '@nalunpos/shared/ui';
import { SupplierFormComponent } from '../../components/supplier-form/supplier-form.component';
import { SupplierListStore } from '../../stores/supplier-list.store';

@Component({
  selector: 'app-supplier-list',
  standalone: true,
  imports: [
    MatTableModule,
    MatPaginatorModule,
    MatDialogModule,
    // ── Dumb Components de @nalunpos/shared/ui ──
    PageHeroCardComponent,
    MetricsBentoGridComponent,
    QuickFilterBarComponent,
    AdvancedFilterDrawerComponent,
  ],
  providers: [SupplierListStore],
  templateUrl: './supplier-list.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SupplierListComponent implements OnInit {
  private readonly store = inject(SupplierListStore);
  private readonly dialog = inject(MatDialog);
  private readonly confirmationService = inject(ConfirmationDialogService);

  protected readonly displayedColumns: string[] = [
    'proveedor',
    'contacto',
    'taxId',
    'ubicacion',
    'estado',
    'acciones',
  ];

  // ── Estado presentado desde el store del feature ──
  protected readonly suppliers = this.store.suppliers;
  protected readonly totalCount = this.store.totalCount;
  protected readonly pageSize = this.store.pageSize;
  protected readonly pageIndex = this.store.pageIndex;
  protected readonly searchTerm = this.store.searchTerm;
  protected readonly isLoading = this.store.isLoading;
  protected readonly errorMessage = this.store.errorMessage;
  protected readonly selectedStatusFilter = this.store.selectedStatusFilter;
  protected readonly activeFilterCount = this.store.activeFilterCount;
  protected readonly metricsCards = this.store.metricsCards;
  protected readonly filterTabs = this.store.filterTabs;
  protected readonly drawerConfig = this.store.drawerConfig;
  protected readonly drawerSelectValues = this.store.drawerSelectValues;
  protected readonly showAdvancedFilters = signal(false);

  // ── Configuración del Hero (sin acciones ficticias de exportación) ──
  protected readonly heroConfig: PageHeroConfig = {
    badge: 'GESTIÓN DE COMPRAS • RED DE PROVEEDORES',
    title: 'Directorio de',
    titleHighlight: 'Proveedores',
    description:
      'Administración de relaciones comerciales, datos fiscales RUC, red de abastecimiento y directorio corporativo.',
    imageUrl:
      'https://res.cloudinary.com/dmy8wn3vg/image/upload/v1789420865/Gemini_Generated_Image_21pnr121pnr121pn_esc71v.jpg',
    imageAlt: 'Abstract crystalline 3D geometric category architecture',
    primaryAction: { label: 'Nuevo Proveedor' },
  };

  ngOnInit(): void {
    this.store.initialize();
  }

  protected loadSuppliers(): void {
    this.store.loadSuppliers();
  }

  protected onSearchChange(term: string): void {
    this.store.onSearchChange(term);
  }

  protected onPageChange(event: PageEvent): void {
    this.store.setPage(event.pageIndex, event.pageSize);
  }

  protected setStatusFilter(filter: string): void {
    this.store.setStatusFilter(filter);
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

  protected openSupplierDialog(supplier?: SupplierDto): void {
    const ref = openFormDialog(this.dialog, SupplierFormComponent, {
      size: 'lg',
      panelClass: 'dark-dialog-panel',
      disableClose: true,
      data: { supplier },
    });

    ref.afterClosed().subscribe((saved) => {
      if (saved) this.store.refreshSuppliersAndSummary();
    });
  }

  protected onDeactivate(supplier: SupplierDto): void {
    const newStatus = !supplier.isActive;
    const actionTitle = newStatus ? 'Activar Proveedor' : 'Desactivar Proveedor';
    const actionLabel = newStatus ? 'activar' : 'desactivar';

    this.confirmationService
      .confirm({
        title: actionTitle,
        message: `¿Estás seguro de que deseas ${actionLabel} al proveedor "${supplier.name}"?`,
        confirmText: newStatus ? 'SÍ, ACTIVAR' : 'SÍ, DESACTIVAR',
        variant: newStatus ? 'purple' : 'orchid',
      })
      .subscribe((confirmed) => {
        if (confirmed) {
          this.store.changeSupplierStatus(supplier, newStatus);
        }
      });
  }
}
