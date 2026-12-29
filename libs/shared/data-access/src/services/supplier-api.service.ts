import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import type { Observable } from 'rxjs';
import { APP_CONFIG } from '../config/app-config.token';
import type { PagedResult } from '../interfaces/paged-result.interface';
import type {
  CreateSupplierRequest,
  SupplierDto,
  SupplierListQuery,
  SupplierSummaryDto,
  UpdateSupplierRequest,
} from '../models/supplier.model';

@Injectable({
  providedIn: 'root',
})
export class SupplierApiService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(APP_CONFIG);

  private get endpoint(): string {
    return `${this.config.apiUrl}/api/v1/suppliers`;
  }

  getSuppliers(query: SupplierListQuery = {}): Observable<PagedResult<SupplierDto>> {
    let params = new HttpParams()
      .set('pageNumber', String(query.PageNumber ?? 1))
      .set('pageSize', String(query.PageSize ?? 10));

    const searchTerm = query.SearchTerm?.trim();
    if (searchTerm && searchTerm.length > 0) {
      params = params.set('searchTerm', searchTerm);
    }

    // El filtro de estado se aplica en el servidor: nunca se filtra en el cliente.
    if (query.IsActive !== undefined) {
      params = params.set('isActive', String(query.IsActive));
    }

    return this.http.get<PagedResult<SupplierDto>>(this.endpoint, { params });
  }

  getSuppliersSummary(): Observable<SupplierSummaryDto> {
    return this.http.get<SupplierSummaryDto>(`${this.endpoint}/summary`);
  }

  getSupplierById(id: string): Observable<SupplierDto> {
    return this.http.get<SupplierDto>(`${this.endpoint}/${id}`);
  }

  createSupplier(request: CreateSupplierRequest): Observable<SupplierDto> {
    return this.http.post<SupplierDto>(this.endpoint, request);
  }

  updateSupplier(id: string, request: UpdateSupplierRequest): Observable<SupplierDto> {
    return this.http.patch<SupplierDto>(`${this.endpoint}/${id}`, request);
  }

  changeSupplierStatus(id: string, isActive: boolean): Observable<void> {
    return this.http.patch<void>(`${this.endpoint}/${id}/status`, { isActive });
  }
}
