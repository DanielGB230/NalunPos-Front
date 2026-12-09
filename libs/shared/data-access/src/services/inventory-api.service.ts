import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import type { Observable } from 'rxjs';
import { APP_CONFIG } from '../config/app-config.token';
import type { PagedResult } from '../interfaces/paged-result.interface';
import type {
  InventoryMovementDto,
  ProductStockDto,
  RecordInventoryMovementRequest,
} from '../models/inventory.model';

@Injectable({
  providedIn: 'root',
})
export class InventoryApiService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(APP_CONFIG);

  private get endpoint(): string {
    return `${this.config.apiUrl}/api/v1/inventory`;
  }

  recordMovement(request: RecordInventoryMovementRequest): Observable<InventoryMovementDto> {
    return this.http.post<InventoryMovementDto>(`${this.endpoint}/movements`, request);
  }

  getProductStock(productId: string): Observable<ProductStockDto> {
    return this.http.get<ProductStockDto>(`${this.endpoint}/products/${productId}/stock`);
  }

  getProductMovements(
    productId: string,
    pageNumber = 1,
    pageSize = 20,
  ): Observable<PagedResult<InventoryMovementDto>> {
    const params = new HttpParams()
      .set('pageNumber', pageNumber.toString())
      .set('pageSize', pageSize.toString());

    return this.http.get<PagedResult<InventoryMovementDto>>(
      `${this.endpoint}/products/${productId}/movements`,
      { params },
    );
  }
}
