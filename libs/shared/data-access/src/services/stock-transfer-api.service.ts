import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import type { Observable } from 'rxjs';
import { APP_CONFIG } from '../config/app-config.token';
import type { PagedResult } from '../interfaces/paged-result.interface';
import type { CreateStockTransferRequest, StockTransfer } from '../models/stock-transfer.model';

@Injectable({
  providedIn: 'root',
})
export class StockTransferApiService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(APP_CONFIG);

  private get endpoint(): string {
    return `${this.config.apiUrl}/api/v1/stock-transfers`;
  }

  getStockTransfers(pageNumber = 1, pageSize = 20): Observable<PagedResult<StockTransfer>> {
    const params = new HttpParams()
      .set('pageNumber', pageNumber.toString())
      .set('pageSize', pageSize.toString());

    return this.http.get<PagedResult<StockTransfer>>(this.endpoint, { params });
  }

  createTransfer(request: CreateStockTransferRequest): Observable<StockTransfer> {
    return this.http.post<StockTransfer>(this.endpoint, request);
  }
}
