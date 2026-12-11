import type { OnChanges, OnInit, SimpleChanges } from '@angular/core';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Input,
  ViewChild,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import type { PageEvent } from '@angular/material/paginator';
import { MatPaginatorModule } from '@angular/material/paginator';
import { Subject, catchError, map, of, startWith, switchMap, tap } from 'rxjs';
import type {
  AppError,
  InventoryStockItemDto,
  InventoryStockQuery,
  PagedResult,
} from '@nalunpos/shared/data-access';
import { StockLevelApiService } from '@nalunpos/shared/data-access';
import type { QuickFilterTab } from '@nalunpos/shared/ui';
import { QuickFilterBarComponent } from '@nalunpos/shared/ui';
import { StockThresholdFormComponent } from '../stock-threshold-form/stock-threshold-form.component';

interface StockLoadOutcome {
  result: PagedResult<InventoryStockItemDto> | null;
  error: AppError | null;
}

@Component({
  selector: 'app-stock-list',
  standalone: true,
  imports: [MatPaginatorModule, QuickFilterBarComponent, StockThresholdFormComponent],
  templateUrl: './stock-list.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StockListComponent implements OnInit, OnChanges {
  private readonly stockLevelApi = inject(StockLevelApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly reloadTrigger$ = new Subject<void>();

  @Input() warehouseId: string | null = null;
  @Input() refreshTick = 0;
  @ViewChild(StockThresholdFormComponent)
  private readonly thresholdForm?: StockThresholdFormComponent;

  protected readonly stockLevels = signal<InventoryStockItemDto[]>([]);
  protected readonly totalCount = signal<number | null>(null);
  protected readonly pageSize = signal(10);
  protected readonly pageIndex = signal(0);
  protected readonly searchTerm = signal('');
  protected readonly lowStockOnly = signal(false);
  protected readonly isLoading = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  protected readonly filterTabs = computed<QuickFilterTab[]>(() => [
    {
      key: 'all',
      label: `Todos (${this.totalCount() ?? '—'})`,
      colorVariant: 'default',
    },
    {
      key: 'low',
      label: 'Stock bajo',
      colorVariant: 'orchid',
      hasPing: this.stockLevels().some((level) => level.isBelowMinThreshold),
    },
  ]);

  protected readonly activeFilterCount = computed(() => {
    let count = 0;
    if (this.searchTerm().trim()) count += 1;
    if (this.lowStockOnly()) count += 1;
    return count;
  });

  ngOnInit(): void {
    this.reloadTrigger$
      .pipe(
        startWith(undefined),
        tap(() => {
          this.isLoading.set(true);
          this.errorMessage.set(null);
        }),
        switchMap(() =>
          this.stockLevelApi.getStock(this.buildQuery()).pipe(
            map((result): StockLoadOutcome => ({ result, error: null })),
            catchError((error: AppError) => of<StockLoadOutcome>({ result: null, error })),
          ),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(({ result, error }) => {
        this.isLoading.set(false);

        if (error) {
          this.stockLevels.set([]);
          this.totalCount.set(null);
          this.errorMessage.set(
            error.message || 'No se pudieron cargar las existencias de inventario.',
          );
          return;
        }

        if (result) {
          this.stockLevels.set(result.items);
          this.totalCount.set(result.totalCount);
        }
      });
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['warehouseId'] || changes['refreshTick']) {
      this.pageIndex.set(0);
      this.loadStock();
    }
  }

  protected loadStock(): void {
    this.reloadTrigger$.next();
  }

  protected onSearchChange(term: string): void {
    this.searchTerm.set(term);
    this.pageIndex.set(0);
    this.loadStock();
  }

  protected onFilterChange(key: string): void {
    this.lowStockOnly.set(key === 'low');
    this.pageIndex.set(0);
    this.loadStock();
  }

  protected onPageChange(event: PageEvent): void {
    this.pageIndex.set(event.pageIndex);
    this.pageSize.set(event.pageSize);
    this.loadStock();
  }

  protected hasReservedStock(level: InventoryStockItemDto): boolean {
    return Number(level.quantityReserved) > 0;
  }

  protected openThresholdDialog(level: InventoryStockItemDto): void {
    this.thresholdForm?.open(level);
  }

  private buildQuery(): InventoryStockQuery {
    return {
      WarehouseId: this.warehouseId ?? undefined,
      SearchTerm: this.searchTerm().trim() || undefined,
      LowStockOnly: this.lowStockOnly(),
      PageNumber: this.pageIndex() + 1,
      PageSize: this.pageSize(),
    };
  }
}
