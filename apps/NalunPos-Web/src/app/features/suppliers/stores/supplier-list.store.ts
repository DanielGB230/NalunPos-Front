import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, catchError, debounceTime, map, merge, of, startWith, switchMap, tap } from 'rxjs';
import type {
  AppError,
  PagedResult,
  SupplierDto,
  SupplierListQuery,
  SupplierSummaryDto,
} from '@nalunpos/shared/data-access';
import { SupplierApiService } from '@nalunpos/shared/data-access';
import { NotificationService } from '@nalunpos/shared/ui';
import {
  SUPPLIER_DRAWER_STATUS_SECTION,
  buildSupplierListDrawerConfig,
  buildSupplierListDrawerSelectValues,
} from '../models/supplier-list-drawer.model';
import {
  ALL_FILTER_VALUE,
  buildSupplierListQuery,
  isSupplierStatusFilter,
  toSupplierSummaryCounters,
  type SupplierStatusFilter,
  type SupplierSummaryCounters,
} from '../models/supplier-list.model';
import {
  buildSupplierFilterTabs,
  buildSupplierMetricsCards,
} from '../models/supplier-list-view.model';

/** Resultado interno de una carga del listado, incluido el error tipado. */
interface SupplierListLoadOutcome {
  result: PagedResult<SupplierDto> | null;
  error: AppError | null;
}

const SEARCH_DEBOUNCE_MS = 300;

/**
 * Estado del listado de proveedores: filtros, paginación, resumen agregado y flujo
 * de carga con debounce y cancelación. Se provee por el componente (no en root)
 * para que cada instancia tenga su propio ciclo de vida.
 */
@Injectable()
export class SupplierListStore {
  private readonly supplierApiService = inject(SupplierApiService);
  private readonly notification = inject(NotificationService);
  private readonly destroyRef = inject(DestroyRef);

  /** Dispara recargas inmediatas: filtros, paginación, aplicar/sincronizar y refrescos CRUD. */
  private readonly reloadTrigger$ = new Subject<void>();
  /** Búsqueda con debounce; converge en el mismo flujo reactivo del listado. */
  private readonly searchTrigger$ = new Subject<void>();
  private streamInitialized = false;

  readonly suppliers = signal<SupplierDto[]>([]);
  readonly summary = signal<SupplierSummaryCounters | null>(null);
  readonly totalCount = signal(0);
  readonly pageSize = signal(10);
  readonly pageIndex = signal(0);
  readonly searchTerm = signal('');
  readonly isLoading = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly selectedStatusFilter = signal<SupplierStatusFilter>(ALL_FILTER_VALUE);

  /** Número real de filtros activos: búsqueda y estado. */
  readonly activeFilterCount = computed(() => {
    let count = 0;
    if (this.searchTerm().trim().length > 0) count += 1;
    if (this.selectedStatusFilter() !== ALL_FILTER_VALUE) count += 1;
    return count;
  });

  readonly metricsCards = computed(() => buildSupplierMetricsCards(this.summary()));

  readonly filterTabs = computed(() => buildSupplierFilterTabs(this.summary()));

  readonly drawerConfig = computed(() =>
    buildSupplierListDrawerConfig(this.selectedStatusFilter()),
  );

  readonly drawerSelectValues = computed<Readonly<Record<string, string>>>(() =>
    buildSupplierListDrawerSelectValues(this.selectedStatusFilter()),
  );

  initialize(): void {
    if (this.streamInitialized) {
      return;
    }
    this.streamInitialized = true;
    this.loadSummary();
    this.setupSuppliersStream();
  }

  /**
   * Único flujo reactivo del listado: filtros y paginación entran sin debounce;
   * la búsqueda entra con debounce. `switchMap` cancela la petición anterior y el
   * `catchError` interno mantiene vivo el flujo tras un error.
   */
  private setupSuppliersStream(): void {
    merge(
      this.reloadTrigger$.pipe(startWith(undefined)),
      this.searchTrigger$.pipe(debounceTime(SEARCH_DEBOUNCE_MS)),
    )
      .pipe(
        tap(() => {
          this.errorMessage.set(null);
          this.isLoading.set(true);
        }),
        switchMap(() =>
          this.supplierApiService.getSuppliers(this.buildQuery()).pipe(
            map((result): SupplierListLoadOutcome => ({ result, error: null })),
            catchError((error: AppError) => of<SupplierListLoadOutcome>({ result: null, error })),
          ),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(({ result, error }: SupplierListLoadOutcome) => {
        this.isLoading.set(false);

        if (error) {
          const message = error.message || 'No se pudieron cargar los proveedores del catálogo.';
          this.errorMessage.set(message);
          this.notification.error('Error al conectar con el servidor.', 'Error de carga');
          return;
        }

        if (result) {
          this.suppliers.set(result.items);
          this.totalCount.set(result.totalCount);
        }
      });
  }

  /** Carga los contadores agregados; si falla, las tarjetas y pestañas muestran "—". */
  private loadSummary(): void {
    this.supplierApiService
      .getSuppliersSummary()
      .pipe(
        catchError(() => of(null)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((summary: SupplierSummaryDto | null) =>
        this.summary.set(summary === null ? null : toSupplierSummaryCounters(summary)),
      );
  }

  private buildQuery(): SupplierListQuery {
    return buildSupplierListQuery(
      this.pageIndex(),
      this.pageSize(),
      this.searchTerm(),
      this.selectedStatusFilter(),
    );
  }

  loadSuppliers(): void {
    this.reloadTrigger$.next();
  }

  /** Recarga listado y contadores tras crear, editar o cambiar el estado de un proveedor. */
  refreshSuppliersAndSummary(): void {
    this.loadSummary();
    this.loadSuppliers();
  }

  onSearchChange(term: string): void {
    this.searchTerm.set(term);
    this.pageIndex.set(0);
    this.searchTrigger$.next();
  }

  setPage(pageIndex: number, pageSize: number): void {
    this.pageIndex.set(pageIndex);
    this.pageSize.set(pageSize);
    this.loadSuppliers();
  }

  setStatusFilter(filter: string): void {
    if (!isSupplierStatusFilter(filter)) {
      return;
    }
    this.selectedStatusFilter.set(filter);
    this.pageIndex.set(0);
    this.loadSuppliers();
  }

  clearFilters(): void {
    this.searchTerm.set('');
    this.selectedStatusFilter.set(ALL_FILTER_VALUE);
    this.pageIndex.set(0);
    this.loadSuppliers();
  }

  onDrawerSelectChange(event: { section: string; value: string }): void {
    if (event.section === SUPPLIER_DRAWER_STATUS_SECTION) {
      this.setStatusFilter(event.value);
    }
  }

  changeSupplierStatus(supplier: SupplierDto, newStatus: boolean): void {
    this.supplierApiService
      .changeSupplierStatus(supplier.id, newStatus)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.notification.success(
            `Proveedor ${newStatus ? 'activado' : 'desactivado'} correctamente.`,
            'Éxito',
          );
          this.refreshSuppliersAndSummary();
        },
        error: (error: AppError) => {
          this.notification.error(error.message, 'Error');
        },
      });
  }
}
