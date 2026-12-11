import type { OnChanges, OnInit, SimpleChanges } from '@angular/core';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Input,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import type { PageEvent } from '@angular/material/paginator';
import { MatPaginatorModule } from '@angular/material/paginator';
import { Subject, catchError, map, of, startWith, switchMap, tap } from 'rxjs';
import type {
  AppError,
  InventoryMovementItemDto,
  InventoryMovementType,
  InventoryMovementsQuery,
  PagedResult,
  ProductDto,
  Warehouse,
} from '@nalunpos/shared/data-access';
import {
  ProductApiService,
  StockLevelApiService,
  WarehouseApiService,
} from '@nalunpos/shared/data-access';
import { AppDatePipe, toUtcStartOfLocalDay, toUtcStartOfNextLocalDay } from '@nalunpos/shared/util';

interface KardexLoadOutcome {
  result: PagedResult<InventoryMovementItemDto> | null;
  error: AppError | null;
}

const MOVEMENT_TYPE_OPTIONS: ReadonlyArray<{
  value: InventoryMovementType;
  label: string;
}> = [
  { value: 'Purchase', label: 'Compra / entrada' },
  { value: 'Sale', label: 'Venta / salida' },
  { value: 'Adjustment', label: 'Ajuste' },
  { value: 'ReturnFromCustomer', label: 'Devolución de cliente' },
  { value: 'ReturnToSupplier', label: 'Devolución a proveedor' },
  { value: 'TransferOut', label: 'Traspaso de salida' },
  { value: 'TransferIn', label: 'Traspaso de entrada' },
];

@Component({
  selector: 'app-kardex',
  standalone: true,
  imports: [AppDatePipe, MatPaginatorModule],
  templateUrl: './kardex.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class KardexComponent implements OnInit, OnChanges {
  private readonly stockLevelApi = inject(StockLevelApiService);
  private readonly productApi = inject(ProductApiService);
  private readonly warehouseApi = inject(WarehouseApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly reloadTrigger$ = new Subject<void>();

  @Input() warehouseId: string | null = null;
  @Input() refreshTick = 0;

  protected readonly movements = signal<InventoryMovementItemDto[]>([]);
  protected readonly products = signal<ProductDto[]>([]);
  protected readonly warehouses = signal<Warehouse[]>([]);
  protected readonly totalCount = signal<number | null>(null);
  protected readonly pageSize = signal(20);
  protected readonly pageIndex = signal(0);
  protected readonly productId = signal('');
  protected readonly movementType = signal<InventoryMovementType | ''>('');
  protected readonly createdFromLocal = signal('');
  protected readonly createdToLocal = signal('');
  protected readonly isLoading = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  protected readonly movementTypeOptions = MOVEMENT_TYPE_OPTIONS;

  ngOnInit(): void {
    this.loadFilterOptions();

    this.reloadTrigger$
      .pipe(
        startWith(undefined),
        tap(() => {
          this.isLoading.set(true);
          this.errorMessage.set(null);
        }),
        switchMap(() =>
          this.stockLevelApi.getMovements(this.buildQuery()).pipe(
            map((result): KardexLoadOutcome => ({ result, error: null })),
            catchError((error: AppError) => of<KardexLoadOutcome>({ result: null, error })),
          ),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(({ result, error }) => {
        this.isLoading.set(false);

        if (error) {
          this.movements.set([]);
          this.totalCount.set(null);
          this.errorMessage.set(
            error.message || 'No se pudo cargar el Kardex general de movimientos.',
          );
          return;
        }

        if (result) {
          this.movements.set(result.items);
          this.totalCount.set(result.totalCount);
        }
      });
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['warehouseId'] || changes['refreshTick']) {
      this.pageIndex.set(0);
      this.loadMovements();
    }
  }

  protected loadMovements(): void {
    this.reloadTrigger$.next();
  }

  protected onProductChange(event: Event): void {
    this.productId.set((event.target as HTMLSelectElement).value);
    this.pageIndex.set(0);
    this.loadMovements();
  }

  protected onMovementTypeChange(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.movementType.set(value as InventoryMovementType | '');
    this.pageIndex.set(0);
    this.loadMovements();
  }

  protected onCreatedFromChange(event: Event): void {
    this.createdFromLocal.set((event.target as HTMLInputElement).value);
    this.pageIndex.set(0);
    this.loadMovements();
  }

  protected onCreatedToChange(event: Event): void {
    this.createdToLocal.set((event.target as HTMLInputElement).value);
    this.pageIndex.set(0);
    this.loadMovements();
  }

  protected clearFilters(): void {
    this.productId.set('');
    this.movementType.set('');
    this.createdFromLocal.set('');
    this.createdToLocal.set('');
    this.pageIndex.set(0);
    this.loadMovements();
  }

  protected onPageChange(event: PageEvent): void {
    this.pageIndex.set(event.pageIndex);
    this.pageSize.set(event.pageSize);
    this.loadMovements();
  }

  protected getMovementLabel(type: InventoryMovementType): string {
    return MOVEMENT_TYPE_OPTIONS.find((option) => option.value === type)?.label ?? type;
  }

  protected getMovementBadgeClass(movement: InventoryMovementItemDto): string {
    return Number(movement.quantity) >= 0
      ? 'border-[#86EFAC] bg-[#EDFAF3] text-[#1A7948]'
      : 'border-[#E8A0BF] bg-[#FDF2F7] text-[#9B2C67]';
  }

  protected getQuantityPrefix(movement: InventoryMovementItemDto): string {
    return Number(movement.quantity) > 0 ? '+' : '';
  }

  private buildQuery(): InventoryMovementsQuery {
    return {
      ProductId: this.productId() || undefined,
      WarehouseId: this.warehouseId ?? undefined,
      MovementType: this.movementType() || undefined,
      CreatedFrom: toUtcStartOfLocalDay(this.createdFromLocal()),
      CreatedTo: toUtcStartOfNextLocalDay(this.createdToLocal()),
      PageNumber: this.pageIndex() + 1,
      PageSize: this.pageSize(),
    };
  }

  private loadFilterOptions(): void {
    this.productApi.getProducts(1, 100).subscribe({
      next: (result) => this.products.set(result.items),
      error: () => this.products.set([]),
    });

    this.warehouseApi.getWarehouses().subscribe({
      next: (warehouses) => this.warehouses.set(warehouses),
      error: () => this.warehouses.set([]),
    });
  }
}
