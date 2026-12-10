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
import type { AppError, PagedResult } from '@nalunpos/shared/data-access';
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
  PageHeroCardComponent,
  QuickFilterBarComponent,
} from '@nalunpos/shared/ui';
import { AppDatePipe } from '@nalunpos/shared/util';
import { Subject, catchError, map, of, startWith, switchMap, tap } from 'rxjs';
import {
  TENANT_STATUS_BADGE_CONFIG,
  TENANT_STATUS_LABELS,
  type TenantDto,
  type TenantListQuery,
  type TenantStatus,
  type TenantStatusBadgeConfig,
} from '../../models/tenant.model';
import {
  toUtcStartOfLocalDay,
  toUtcStartOfNextLocalDay,
} from '../../models/tenant-date-range.util';
import { TenantApiService } from '../../data-access/tenant-api.service';
import { TenantCreateFormComponent } from '../../components/tenant-create/tenant-create-form.component';
import {
  TenantEditFormComponent,
  type TenantEditDialogData,
} from '../../components/tenant-edit/tenant-edit-form.component';

/** Resultado interno de una carga del listado, incluido el error tipado. */
interface TenantLoadOutcome {
  result: PagedResult<TenantDto> | null;
  error: AppError | null;
}

@Component({
  selector: 'app-tenant-list',
  standalone: true,
  imports: [
    AppDatePipe,
    MatTableModule,
    MatPaginatorModule,
    MatDialogModule,
    // ── Dumb Components de @nalunpos/shared/ui ──
    PageHeroCardComponent,
    MetricsBentoGridComponent,
    QuickFilterBarComponent,
    AdvancedFilterDrawerComponent,
  ],
  templateUrl: './tenant-list.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TenantListComponent implements OnInit {
  private readonly tenantApiService = inject(TenantApiService);
  private readonly dialog = inject(MatDialog);
  private readonly confirmationDialog = inject(ConfirmationDialogService);
  private readonly notification = inject(NotificationService);
  private readonly destroyRef = inject(DestroyRef);

  /**
   * Dispara una nueva carga del listado. `switchMap` cancela la petición HTTP en vuelo
   * para que una respuesta tardía nunca sobrescriba un filtro más reciente.
   */
  private readonly reloadTrigger$ = new Subject<void>();

  protected readonly displayedColumns: string[] = [
    'name',
    'documentNumber',
    'status',
    'createdAtUtc',
    'actions',
  ];

  // ── Mapas tipados de estado (cero strings literales sueltos) ──
  protected readonly statusLabels = TENANT_STATUS_LABELS;
  protected readonly statusConfig = TENANT_STATUS_BADGE_CONFIG;

  protected getStatusBadge(status: TenantStatus): TenantStatusBadgeConfig {
    return this.statusConfig[status] ?? this.statusConfig.PendingProvisioning;
  }

  // ── Estado reactivo (Signal-First) ──
  protected readonly tenants = signal<TenantDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly pageSize = signal(10);
  protected readonly pageIndex = signal(0);
  protected readonly searchTerm = signal('');
  protected readonly createdFromLocal = signal('');
  protected readonly createdToLocal = signal('');
  protected readonly isLoading = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  // ── Estado UI de filtros ──
  protected readonly selectedStatusFilter = signal<'all' | TenantStatus>('all');
  protected readonly showAdvancedFilters = signal(false);

  // ── Filtrado reactivo en cliente sobre la página actual ──
  protected readonly filteredTenants = computed(() => {
    const list = this.tenants();
    const filter = this.selectedStatusFilter();
    if (filter === 'all') {
      return list;
    }
    return list.filter((t) => t.status === filter);
  });

  // ── Configuración del Hero (estática) ──
  protected readonly heroConfig: PageHeroConfig = {
    badge: 'GOBERNANZA MULTI-TENANT • LATAM CORE',
    title: 'Gestión de',
    titleHighlight: 'Tenants',
    description:
      'Control global de empresas, aprovisionamiento de bases de datos aisladas y monitoreo de salud del ecosistema NalunPOS.',
    imageUrl:
      'https://res.cloudinary.com/dmy8wn3vg/image/upload/v1789420865/Gemini_Generated_Image_21pnr121pnr121pn_esc71v.jpg',
    imageAlt: 'Abstract crystalline 3D geometric multi-tenant architecture',
    primaryAction: { label: 'Nuevo Tenant' },
    secondaryAction: { label: 'Exportar' },
  };

  // ── Métricas (reactivas sobre totalCount) ──
  protected readonly metricsCards = computed<MetricCardConfig[]>(() => [
    {
      label: 'Total Registrados',
      value: this.totalCount(),
      badge: '+3 este mes',
      badgeHasArrow: true,
      topIndicator: this.totalCount(),
      progressPercent: 85,
      colorVariant: 'purple',
    },
    {
      label: 'Shards & DB Clúster',
      value: '14',
      valueSuffix: '/ 14',
      badge: '0.4ms latencia',
      topIndicator: '✓',
      topIndicatorIsCheck: true,
      progressPercent: 100,
      colorVariant: 'blue',
    },
    {
      label: 'En Cola / Provisioning',
      value: 5,
      badge: '12 Operativos',
      badgeHasPing: true,
      topIndicator: 5,
      progressPercent: 38,
      colorVariant: 'orchid',
    },
    {
      label: 'Facturación MRR',
      value: '$38,450',
      badge: 'USD/mes',
      topIndicator: '$',
      progressPercent: 92,
      colorVariant: 'cobalt',
    },
  ]);

  // ── Tabs de filtro rápido (reactivos sobre totalCount, sin números fabricados) ──
  protected readonly filterTabs = computed<QuickFilterTab[]>(() => [
    { key: 'all', label: `Todos (${this.totalCount()})`, colorVariant: 'default' },
    {
      key: 'PendingProvisioning',
      label: this.statusLabels.PendingProvisioning,
      colorVariant: 'orchid',
      hasPing: true,
    },
    { key: 'Active', label: this.statusLabels.Active, colorVariant: 'blue' },
    { key: 'Suspended', label: this.statusLabels.Suspended, colorVariant: 'default' },
  ]);

  // ── Configuración del Drawer de filtros avanzados (estática) ──
  protected readonly drawerConfig: FilterDrawerConfig = {
    title: 'Filtros Avanzados',
    sections: [
      {
        label: 'Estado de Provisión',
        type: 'checkboxes',
        note: 'Multi-selección',
        options: [
          { label: 'Todos', value: 'all', checked: true },
          { label: this.statusLabels.Active, value: 'Active', checked: true, colorVariant: 'blue' },
          {
            label: this.statusLabels.PendingProvisioning,
            value: 'PendingProvisioning',
            checked: true,
            colorVariant: 'orchid',
          },
          { label: this.statusLabels.Suspended, value: 'Suspended' },
        ],
      },
      {
        label: 'Shard / Región de Datos',
        type: 'select',
        selectOptions: [
          { label: 'Todas las Regiones (Global)', value: 'all' },
          { label: 'Cluster-US-East-1 (Virginia)', value: 'us-east', selected: true },
          { label: 'Cluster-BR-South-1 (São Paulo)', value: 'br-south' },
          { label: 'Cluster-EU-Central-1 (Frankfurt)', value: 'eu-central' },
          { label: 'Dedicated-Shard-LATAM', value: 'latam-dedicated' },
        ],
      },
      {
        label: 'Plan / Nivel de Licencia',
        type: 'checkboxes',
        options: [
          { label: 'Enterprise Plus', value: 'enterprise', checked: true },
          { label: 'Professional Shard', value: 'professional', checked: true },
        ],
      },
      {
        label: 'Uso de Almacenamiento DB',
        type: 'range',
        rangeConfig: {
          min: 1,
          max: 50,
          defaultValue: 15,
          unit: 'GB',
          ticks: ['1 GB', '25 GB', '50 GB'],
        },
      },
      {
        label: 'Fecha de Registro',
        type: 'date-range',
        dateRangeConfig: { fromLabel: 'Desde', toLabel: 'Hasta' },
      },
    ],
  };

  ngOnInit(): void {
    this.reloadTrigger$
      .pipe(
        startWith(undefined),
        tap(() => {
          this.isLoading.set(true);
          this.errorMessage.set(null);
        }),
        switchMap(() =>
          this.tenantApiService.getTenants(this.buildQuery()).pipe(
            map((result): TenantLoadOutcome => ({ result, error: null })),
            catchError((error: AppError) => of<TenantLoadOutcome>({ result: null, error })),
          ),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(({ result, error }) => {
        this.isLoading.set(false);

        if (error) {
          this.errorMessage.set(
            error.message || 'No se pudieron cargar los Tenants de la plataforma.',
          );
          return;
        }

        if (result) {
          this.tenants.set(result.items);
          this.totalCount.set(result.totalCount);
        }
      });
  }

  /**
   * Construye la query del listado. Las fechas locales se convierten a límites UTC:
   * `createdFrom` = inicio del día local (inclusivo) y `createdTo` = inicio del día
   * siguiente local (EXCLUSIVO), de modo que el día elegido se incluye completo.
   */
  private buildQuery(): TenantListQuery {
    return {
      PageNumber: this.pageIndex() + 1,
      PageSize: this.pageSize(),
      SearchTerm: this.searchTerm().trim() || undefined,
      CreatedFrom: toUtcStartOfLocalDay(this.createdFromLocal()),
      CreatedTo: toUtcStartOfNextLocalDay(this.createdToLocal()),
    };
  }

  protected loadTenants(): void {
    this.reloadTrigger$.next();
  }

  protected onSearchChange(term: string): void {
    this.searchTerm.set(term);
    this.pageIndex.set(0);
    this.loadTenants();
  }

  protected onCreatedFromChange(localDate: string): void {
    this.createdFromLocal.set(localDate);
    this.pageIndex.set(0);
    this.loadTenants();
  }

  protected onCreatedToChange(localDate: string): void {
    this.createdToLocal.set(localDate);
    this.pageIndex.set(0);
    this.loadTenants();
  }

  protected clearFilters(): void {
    this.searchTerm.set('');
    this.createdFromLocal.set('');
    this.createdToLocal.set('');
    this.selectedStatusFilter.set('all');
    this.pageIndex.set(0);
    this.loadTenants();
  }

  protected onPageChange(event: PageEvent): void {
    this.pageIndex.set(event.pageIndex);
    this.pageSize.set(event.pageSize);
    this.loadTenants();
  }

  protected setStatusFilter(filter: string): void {
    this.selectedStatusFilter.set(filter as 'all' | TenantStatus);
  }

  protected toggleAdvancedFilters(): void {
    this.showAdvancedFilters.update((v) => !v);
  }

  protected openCreateModal(): void {
    const dialogRef = this.dialog.open(TenantCreateFormComponent, {
      width: '672px',
      maxWidth: '95vw',
      maxHeight: '90vh',
      panelClass: 'dark-dialog-panel',
      disableClose: true,
    });

    dialogRef.afterClosed().subscribe((result: boolean) => {
      if (result) this.loadTenants();
    });
  }

  protected openEditModal(tenant: TenantDto): void {
    // Precarga desde GET /api/v1/platform/tenants/{id} para editar el dato vigente.
    this.tenantApiService.getTenantById(tenant.id).subscribe({
      next: (current) => {
        const data: TenantEditDialogData = { tenant: current };
        const dialogRef = this.dialog.open(TenantEditFormComponent, {
          data,
          width: '560px',
          maxWidth: '95vw',
          maxHeight: '90vh',
          panelClass: 'dark-dialog-panel',
          disableClose: true,
        });

        dialogRef.afterClosed().subscribe((result: boolean) => {
          if (result) this.loadTenants();
        });
      },
      error: (error: AppError) => {
        this.notification.error(
          error.message || 'No se pudo cargar el Tenant para editar.',
          'Error al Cargar',
        );
      },
    });
  }

  protected async toggleTenantStatus(tenant: TenantDto): Promise<void> {
    const activating = tenant.status !== 'Active';
    const confirmed = await this.confirmationDialog.confirmAsync({
      title: activating ? 'Activar Tenant' : 'Suspender Tenant',
      message: activating
        ? `¿Deseas activar a "${tenant.name}"? Sus usuarios podrán operar nuevamente.`
        : `¿Deseas suspender a "${tenant.name}"? Sus usuarios recibirán acceso denegado mientras esté suspendido.`,
      confirmText: activating ? 'Activar' : 'Suspender',
      cancelText: 'Cancelar',
      variant: activating ? 'success' : 'danger',
      icon: activating ? 'check' : 'warning',
    });

    if (!confirmed) return;

    this.tenantApiService.changeTenantStatus(tenant.id, activating).subscribe({
      next: () => {
        this.notification.success(
          activating
            ? `El tenant ${tenant.name} fue activado exitosamente.`
            : `El tenant ${tenant.name} fue suspendido exitosamente.`,
          activating ? 'Tenant Activado' : 'Tenant Suspendido',
        );
        this.loadTenants();
      },
      error: (error: AppError) => {
        this.notification.error(
          error.message ||
            (activating ? 'No se pudo activar el Tenant.' : 'No se pudo suspender el Tenant.'),
          'Error al Cambiar Estado',
        );
      },
    });
  }
}
