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
  openFormDialog,
} from '@nalunpos/shared/ui';
import { AppDatePipe, toUtcStartOfLocalDay, toUtcStartOfNextLocalDay } from '@nalunpos/shared/util';
import { Subject, catchError, map, of, startWith, switchMap, tap } from 'rxjs';
import {
  TENANT_LIST_SORT_LABELS,
  TENANT_STATUS_BADGE_CONFIG,
  TENANT_STATUS_LABELS,
  type TenantDto,
  type TenantListQuery,
  type TenantListSort,
  type TenantStatus,
  type TenantStatusBadgeConfig,
  type TenantSummary,
  type TenantSummaryCounters,
  toTenantSummaryCounters,
} from '../../models/tenant.model';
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

/** Valor del filtro de estado: un estado canónico o "todos". */
type TenantStatusFilter = TenantStatus | 'all';

/** Etiquetas de las secciones del drawer que emiten selecciones. */
const STATUS_SECTION = 'Estado';
const SORT_SECTION = 'Orden';

const TENANT_STATUSES: readonly TenantStatus[] = ['PendingProvisioning', 'Active', 'Suspended'];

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
  protected readonly sortLabels = TENANT_LIST_SORT_LABELS;

  protected getStatusBadge(status: TenantStatus): TenantStatusBadgeConfig {
    return this.statusConfig[status] ?? this.statusConfig.PendingProvisioning;
  }

  // ── Estado reactivo (Signal-First) ──
  protected readonly tenants = signal<TenantDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly summary = signal<TenantSummaryCounters | null>(null);
  protected readonly pageSize = signal(10);
  protected readonly pageIndex = signal(0);
  protected readonly searchTerm = signal('');
  protected readonly createdFromLocal = signal('');
  protected readonly createdToLocal = signal('');
  protected readonly isLoading = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  // ── Estado UI de filtros (todos se aplican en el servidor) ──
  protected readonly selectedStatusFilter = signal<TenantStatusFilter>('all');
  protected readonly sortOption = signal<TenantListSort>('CreatedDesc');
  protected readonly showAdvancedFilters = signal(false);

  /**
   * Número real de filtros activos que muestra la barra rápida. No es una cifra fija:
   * cuenta búsqueda, estado, fecha de alta y orden distinto del predeterminado.
   */
  protected readonly activeFilterCount = computed(() => {
    let count = 0;
    if (this.searchTerm().trim().length > 0) count += 1;
    if (this.selectedStatusFilter() !== 'all') count += 1;
    if (this.createdFromLocal()) count += 1;
    if (this.createdToLocal()) count += 1;
    if (this.sortOption() !== 'CreatedDesc') count += 1;
    return count;
  });

  // ── Configuración del Hero (sin acciones ficticias de exportación) ──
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
  };

  // ── Métricas: solo datos reales del summary; "—" si la consulta falla ──
  protected readonly metricsCards = computed<MetricCardConfig[]>(() => {
    const summary = this.summary();
    const total = summary?.total;
    const share = (part: number | undefined): number => {
      if (summary === null || total === undefined || total === 0 || part === undefined) {
        return 0;
      }
      return Math.round((part / total) * 100);
    };

    return [
      {
        label: 'Total Registrados',
        value: total ?? '—',
        badge: 'Plataforma',
        topIndicator: total ?? '—',
        progressPercent: summary ? 100 : 0,
        colorVariant: 'purple',
      },
      {
        label: 'Activos',
        value: summary?.active ?? '—',
        badge: 'del total',
        topIndicator: summary ? `${share(summary.active)}%` : '—',
        progressPercent: share(summary?.active),
        colorVariant: 'blue',
      },
      {
        label: 'Aprovisionando',
        value: summary?.pendingProvisioning ?? '—',
        badge: 'del total',
        badgeHasPing: (summary?.pendingProvisioning ?? 0) > 0,
        topIndicator: summary ? `${share(summary.pendingProvisioning)}%` : '—',
        progressPercent: share(summary?.pendingProvisioning),
        colorVariant: 'orchid',
      },
      {
        label: 'Suspendidos',
        value: summary?.suspended ?? '—',
        badge: 'del total',
        topIndicator: summary ? `${share(summary.suspended)}%` : '—',
        progressPercent: share(summary?.suspended),
        colorVariant: 'cobalt',
      },
      {
        label: 'Creados este mes',
        value: summary?.createdThisMonth ?? '—',
        badge: 'mes UTC',
        topIndicator: summary ? `${share(summary.createdThisMonth)}%` : '—',
        progressPercent: share(summary?.createdThisMonth),
        colorVariant: 'purple',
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
        key: 'PendingProvisioning',
        label: `${this.statusLabels.PendingProvisioning} (${count(summary?.pendingProvisioning)})`,
        colorVariant: 'orchid',
        hasPing: (summary?.pendingProvisioning ?? 0) > 0,
      },
      {
        key: 'Active',
        label: `${this.statusLabels.Active} (${count(summary?.active)})`,
        colorVariant: 'blue',
      },
      {
        key: 'Suspended',
        label: `${this.statusLabels.Suspended} (${count(summary?.suspended)})`,
        colorVariant: 'default',
      },
    ];
  });

  // ── Drawer avanzado: estado + fecha de alta + orden (todo server-side) ──
  protected readonly drawerConfig = computed<FilterDrawerConfig>(() => {
    const status = this.selectedStatusFilter();
    const sort = this.sortOption();
    const createdFrom = this.createdFromLocal();
    const createdTo = this.createdToLocal();
    return {
      title: 'Filtros Avanzados',
      sections: [
        {
          label: STATUS_SECTION,
          type: 'select',
          selectOptions: [
            { label: 'Todos los estados', value: 'all' },
            ...TENANT_STATUSES.map((item) => ({
              label: this.statusLabels[item],
              value: item,
              ...(status === item ? { selected: true } : {}),
            })),
          ],
        },
        {
          label: SORT_SECTION,
          type: 'select',
          selectOptions: (Object.keys(this.sortLabels) as TenantListSort[]).map((item) => ({
            label: this.sortLabels[item],
            value: item,
            ...(sort === item && item !== 'CreatedDesc' ? { selected: true } : {}),
          })),
        },
        {
          label: 'Fecha de alta',
          type: 'date-range',
          dateRangeConfig: {
            fromLabel: 'Desde',
            toLabel: 'Hasta',
            ...(createdFrom ? { from: createdFrom } : {}),
            ...(createdTo ? { to: createdTo } : {}),
          },
        },
      ],
    };
  });

  protected readonly drawerSelectValues = computed<Readonly<Record<string, string>>>(() => ({
    [STATUS_SECTION]: this.selectedStatusFilter(),
    [SORT_SECTION]: this.sortOption(),
  }));

  ngOnInit(): void {
    this.loadSummary();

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
   * Carga los contadores agregados. Si falla, las tarjetas y tabs muestran "—":
   * nunca se rellenan con números fijos.
   */
  private loadSummary(): void {
    this.tenantApiService
      .getTenantsSummary()
      .pipe(
        catchError(() => of(null)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((summary: TenantSummary | null) =>
        this.summary.set(summary === null ? null : toTenantSummaryCounters(summary)),
      );
  }

  /**
   * Construye la query del listado. Las fechas locales se convierten a límites UTC:
   * `createdFrom` = inicio del día local (inclusivo) y `createdTo` = inicio del día
   * siguiente local (EXCLUSIVO), de modo que el día elegido se incluye completo.
   */
  private buildQuery(): TenantListQuery {
    const status = this.selectedStatusFilter();
    return {
      PageNumber: this.pageIndex() + 1,
      PageSize: this.pageSize(),
      SearchTerm: this.searchTerm().trim() || undefined,
      Status: status === 'all' ? undefined : status,
      Sort: this.sortOption(),
      CreatedFrom: toUtcStartOfLocalDay(this.createdFromLocal()),
      CreatedTo: toUtcStartOfNextLocalDay(this.createdToLocal()),
    };
  }

  protected loadTenants(): void {
    this.reloadTrigger$.next();
  }

  /** Recarga listado y contadores tras crear, editar o cambiar el estado de un tenant. */
  private refreshAll(): void {
    this.loadSummary();
    this.loadTenants();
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
    this.sortOption.set('CreatedDesc');
    this.pageIndex.set(0);
    this.loadTenants();
  }

  protected onPageChange(event: PageEvent): void {
    this.pageIndex.set(event.pageIndex);
    this.pageSize.set(event.pageSize);
    this.loadTenants();
  }

  protected setStatusFilter(filter: string): void {
    if (filter !== 'all' && !TENANT_STATUSES.includes(filter as TenantStatus)) {
      return;
    }
    this.selectedStatusFilter.set(filter as TenantStatusFilter);
    this.pageIndex.set(0);
    this.loadTenants();
  }

  protected onDrawerSelectChange(event: { section: string; value: string }): void {
    if (event.section === STATUS_SECTION) {
      this.setStatusFilter(event.value);
      return;
    }

    if (event.section === SORT_SECTION && event.value in this.sortLabels) {
      this.sortOption.set(event.value as TenantListSort);
      this.pageIndex.set(0);
      this.loadTenants();
    }
  }

  protected toggleAdvancedFilters(): void {
    this.showAdvancedFilters.update((v) => !v);
  }

  protected openCreateModal(): void {
    const dialogRef = openFormDialog(this.dialog, TenantCreateFormComponent, {
      size: 'lg',
      panelClass: 'dark-dialog-panel',
      disableClose: true,
    });

    dialogRef.afterClosed().subscribe((saved) => {
      if (saved) this.refreshAll();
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
          if (result) this.refreshAll();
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
        this.refreshAll();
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
