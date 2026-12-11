import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import type { Observable } from 'rxjs';
import { APP_CONFIG } from '../config/app-config.token';
import type { PagedResult } from '../interfaces/paged-result.interface';
import type {
  InventoryMovementItemDto,
  InventoryMovementsQuery,
  InventoryStockItemDto,
  InventoryStockQuery,
} from '../models/stock-level.model';

@Injectable({
  providedIn: 'root',
})
export class StockLevelApiService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(APP_CONFIG);

  private get endpoint(): string {
    return `${this.config.apiUrl}/api/v1/inventory`;
  }

  getStock(query: InventoryStockQuery): Observable<PagedResult<InventoryStockItemDto>> {
    let params = new HttpParams()
      .set('PageNumber', (query.PageNumber ?? 1).toString())
      .set('PageSize', (query.PageSize ?? 20).toString());

    if (query.WarehouseId) params = params.set('WarehouseId', query.WarehouseId);
    if (query.SearchTerm?.trim()) params = params.set('SearchTerm', query.SearchTerm.trim());
    if (query.LowStockOnly) params = params.set('LowStockOnly', 'true');

    return this.http.get<PagedResult<InventoryStockItemDto>>(`${this.endpoint}/stock`, { params });
  }

  getMovements(query: InventoryMovementsQuery): Observable<PagedResult<InventoryMovementItemDto>> {
    let params = new HttpParams()
      .set('PageNumber', (query.PageNumber ?? 1).toString())
      .set('PageSize', (query.PageSize ?? 20).toString());

    if (query.ProductId) params = params.set('ProductId', query.ProductId);
    if (query.WarehouseId) params = params.set('WarehouseId', query.WarehouseId);
    if (query.MovementType !== undefined) params = params.set('MovementType', query.MovementType);
    if (query.CreatedFrom) params = params.set('CreatedFrom', query.CreatedFrom);
    if (query.CreatedTo) params = params.set('CreatedTo', query.CreatedTo);

    return this.http.get<PagedResult<InventoryMovementItemDto>>(`${this.endpoint}/movements`, {
      params,
    });
  }

  updateMinThreshold(stockLevelId: string, minStockThreshold: number): Observable<void> {
    return this.http.patch<void>(`${this.endpoint}/stock/${stockLevelId}/min-threshold`, {
      minStockThreshold,
    });
  }
}
