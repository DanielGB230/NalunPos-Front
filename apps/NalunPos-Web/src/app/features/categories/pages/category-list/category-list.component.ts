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
import type {
  AppError,
  CategoryDto,
  CategoryListQuery,
  CategorySummaryDto,
  PagedResult,
} from '@nalunpos/shared/data-access';
import { CategoryApiService } from '@nalunpos/shared/data-access';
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
import { AppDatePipe, toUtcStartOfLocalDay, toUtcStartOfNextLocalDay } from '@nalunpos/shared/util';
import { Subject, catchError, map, of, startWith, switchMap, tap } from 'rxjs';
import { CategoryFormComponent } from '../../components/category-form/category-form.component';
import {
  CATEGORY_STATUSES,
  CATEGORY_STATUS_LABELS,
  toCategorySummaryCounters,
  type CategoryStatus,
  type CategoryStatusFilter,
  type CategorySummaryCounters,
} from '../../models/category-list.model';

/** Resultado interno de una carga del listado, incluido el error tipado. */
interface CategoryLoadOutcome {
  result: PagedResult<CategoryDto> | null;
  error: AppError | null;
}

/** Etiqueta de la sección del drawer que emite selecciones de estado. */
const STATUS_SECTION = 'Estado';

@Component({
  selector: 'app-category-list',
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
  templateUrl: './category-list.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CategoryListComponent implements OnInit {
  private readonly categoryApiService = inject(CategoryApiService);
  private readonly dialog = inject(MatDialog);
  private readonly notification = inject(NotificationService);
  private readonly confirmationService = inject(ConfirmationDialogService);
  private readonly destroyRef = inject(DestroyRef);

  /**
   * Dispara una nueva carga del listado. `switchMap` cancela la petición HTTP en vuelo
   * para que una respuesta tardía nunca sobrescriba un filtro más reciente.
   */
  private readonly reloadTrigger$ = new Subject<void>();

  protected readonly displayedColumns: string[] = [
    'name',
    'description',
    'isActive',
    'createdAtUtc',
    'actions',
  ];

  // ── Mapas tipados de estado (cero strings literales sueltos) ──
  protected readonly statusLabels = CATEGORY_STATUS_LABELS;

  // ── Estado reactivo (Signal-First) ──
  protected readonly categories = signal<CategoryDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly summary = signal<CategorySummaryCounters | null>(null);
  protected readonly pageSize = signal(10);
  protected readonly pageIndex = signal(0);
  protected readonly searchTerm = signal('');
  protected readonly createdFromLocal = signal('');
  protected readonly createdToLocal = signal('');
  protected readonly isLoading = signal(false);

  // ── Estado UI de filtros (todos se aplican en el servidor) ──
  protected readonly selectedStatusFilter = signal<CategoryStatusFilter>('all');
  protected readonly showAdvancedFilters = signal(false);

  /**
   * Número real de filtros activos que muestra la barra rápida. Cuenta búsqueda,
   * estado y fecha de alta; nunca es una cifra fija.
   */
  protected readonly activeFilterCount = computed(() => {
    let count = 0;
    if (this.searchTerm().trim().length > 0) count += 1;
    if (this.selectedStatusFilter() !== 'all') count += 1;
    if (this.createdFromLocal()) count += 1;
    if (this.createdToLocal()) count += 1;
    return count;
  });

  // ── Configuración del Hero (sin acciones ficticias de exportación) ──
  protected readonly heroConfig: PageHeroConfig = {
    badge: 'CATÁLOGO DE PRODUCTOS • POS OPERATIVO',
    title: 'Gestión de',
    titleHighlight: 'Categorías',
    description:
      'Organización del inventario, clasificación de líneas de productos y estructuración del catálogo comercial.',
    imageUrl:
      'https://res.cloudinary.com/dmy8wn3vg/image/upload/v1789420865/Gemini_Generated_Image_21pnr121pnr121pn_esc71v.jpg',
    imageAlt: 'Abstract crystalline 3D geometric category architecture',
    primaryAction: { label: 'Nueva Categoría' },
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
        label: 'Total Categorías',
        value: total ?? '—',
        badge: 'En catálogo',
        topIndicator: total ?? '—',
        progressPercent: summary ? 100 : 0,
        colorVariant: 'purple',
      },
      {
        label: 'Categorías Activas',
        value: summary?.active ?? '—',
        badge: 'En POS',
        topIndicator: summary ? `${share(summary.active)}%` : '—',
        progressPercent: share(summary?.active),
        colorVariant: 'blue',
      },
      {
        label: 'Inactivas / Borrador',
        value: summary?.inactive ?? '—',
        badge: 'Sin publicar',
        badgeHasPing: (summary?.inactive ?? 0) > 0,
        topIndicator: summary ? `${share(summary.inactive)}%` : '—',
        progressPercent: share(summary?.inactive),
        colorVariant: 'orchid',
      },
      {
        label: 'Creadas este mes',
        value: summary?.createdThisMonth ?? '—',
        badge: 'mes UTC',
        topIndicator: summary ? `${share(summary.createdThisMonth)}%` : '—',
        progressPercent: share(summary?.createdThisMonth),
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
        label: `Todas (${count(summary?.total)})`,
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

  // ── Drawer avanzado: estado + fecha de alta (todo server-side) ──
  protected readonly drawerConfig = computed<FilterDrawerConfig>(() => {
    const status = this.selectedStatusFilter();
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
            ...CATEGORY_STATUSES.map((item) => ({
              label: this.statusLabels[item],
              value: item,
              ...(status === item ? { selected: true } : {}),
            })),
          ],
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
  }));

  ngOnInit(): void {
    this.loadSummary();

    this.reloadTrigger$
      .pipe(
        startWith(undefined),
        tap(() => {
          this.isLoading.set(true);
        }),
        switchMap(() =>
          this.categoryApiService.getCategories(this.buildQuery()).pipe(
            map((result): CategoryLoadOutcome => ({ result, error: null })),
            catchError((error: AppError) => of<CategoryLoadOutcome>({ result: null, error })),
          ),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(({ result, error }) => {
        this.isLoading.set(false);

        if (error) {
          const message =
            error.message || 'No se pudieron cargar las categorías del tenant activo.';
          this.notification.error(message, 'Error de carga');
          return;
        }

        if (result) {
          this.categories.set(result.items);
          this.totalCount.set(result.totalCount);
        }
      });
  }

  /**
   * Carga los contadores agregados. Si falla, las tarjetas y tabs muestran "—":
   * nunca se rellenan con números fijos.
   */
  private loadSummary(): void {
    this.categoryApiService
      .getCategoriesSummary()
      .pipe(
        catchError(() => of(null)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((summary: CategorySummaryDto | null) =>
        this.summary.set(summary === null ? null : toCategorySummaryCounters(summary)),
      );
  }

  /**
   * Construye la query del listado. Las fechas locales se convierten a límites UTC:
   * `createdFrom` = inicio del día local (inclusivo) y `createdTo` = inicio del día
   * siguiente local (EXCLUSIVO), de modo que el día elegido se incluye completo.
   */
  private buildQuery(): CategoryListQuery {
    const status = this.selectedStatusFilter();
    return {
      PageNumber: this.pageIndex() + 1,
      PageSize: this.pageSize(),
      SearchTerm: this.searchTerm().trim() || undefined,
      IsActive: status === 'all' ? undefined : status === 'Active',
      CreatedFrom: toUtcStartOfLocalDay(this.createdFromLocal()),
      CreatedTo: toUtcStartOfNextLocalDay(this.createdToLocal()),
    };
  }

  protected loadCategories(): void {
    this.reloadTrigger$.next();
  }

  /** Recarga listado y contadores tras crear, editar o cambiar el estado de una categoría. */
  private refreshAll(): void {
    this.loadSummary();
    this.loadCategories();
  }

  protected onSearchChange(term: string): void {
    this.searchTerm.set(term);
    this.pageIndex.set(0);
    this.loadCategories();
  }

  protected onCreatedFromChange(localDate: string): void {
    this.createdFromLocal.set(localDate);
    this.pageIndex.set(0);
    this.loadCategories();
  }

  protected onCreatedToChange(localDate: string): void {
    this.createdToLocal.set(localDate);
    this.pageIndex.set(0);
    this.loadCategories();
  }

  protected clearFilters(): void {
    this.searchTerm.set('');
    this.createdFromLocal.set('');
    this.createdToLocal.set('');
    this.selectedStatusFilter.set('all');
    this.pageIndex.set(0);
    this.loadCategories();
  }

  protected onPageChange(event: PageEvent): void {
    this.pageIndex.set(event.pageIndex);
    this.pageSize.set(event.pageSize);
    this.loadCategories();
  }

  protected setStatusFilter(filter: string): void {
    if (filter !== 'all' && !CATEGORY_STATUSES.includes(filter as CategoryStatus)) {
      return;
    }
    this.selectedStatusFilter.set(filter as CategoryStatusFilter);
    this.pageIndex.set(0);
    this.loadCategories();
  }

  protected onDrawerSelectChange(event: { section: string; value: string }): void {
    if (event.section === STATUS_SECTION) {
      this.setStatusFilter(event.value);
    }
  }

  protected toggleAdvancedFilters(): void {
    this.showAdvancedFilters.update((v) => !v);
  }

  protected openCategoryDialog(category?: CategoryDto): void {
    const dialogRef = openFormDialog(this.dialog, CategoryFormComponent, {
      size: 'md',
      panelClass: 'dark-dialog-panel',
      disableClose: true,
      data: { category },
    });

    dialogRef.afterClosed().subscribe((saved) => {
      if (saved) this.refreshAll();
    });
  }

  protected onDeactivate(category: CategoryDto): void {
    const newStatus = !category.isActive;
    const actionTitle = newStatus ? 'Activar Categoría' : 'Desactivar Categoría';
    const actionLabel = newStatus ? 'activar' : 'desactivar';

    this.confirmationService
      .confirm({
        title: actionTitle,
        message: `¿Estás seguro de que deseas ${actionLabel} la categoría "${category.name}"?`,
        confirmText: newStatus ? 'SÍ, ACTIVAR' : 'SÍ, DESACTIVAR',
        variant: newStatus ? 'purple' : 'orchid',
      })
      .subscribe((confirmed) => {
        if (confirmed) {
          this.categoryApiService.changeCategoryStatus(category.id, newStatus).subscribe({
            next: () => {
              this.notification.success(
                `La categoría "${category.name}" fue ${newStatus ? 'activada' : 'desactivada'} correctamente.`,
                'Éxito',
              );
              this.refreshAll();
            },
            error: (error: AppError) => {
              this.notification.error(error.message, 'Error');
            },
          });
        }
      });
  }
}
