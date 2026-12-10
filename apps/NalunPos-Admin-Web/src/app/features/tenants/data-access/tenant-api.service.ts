import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type { Observable } from 'rxjs';
import { APP_CONFIG, type PagedResult } from '@nalunpos/shared/data-access';
import type {
  ChangeTenantStatusRequest,
  CreateTenantRequest,
  TenantDto,
  TenantListQuery,
  TenantSummary,
  UpdateTenantRequest,
} from '../models/tenant.model';

@Injectable({
  providedIn: 'root',
})
export class TenantApiService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(APP_CONFIG);

  private get endpoint(): string {
    return `${this.config.apiUrl}/api/v1/platform/tenants`;
  }

  getTenants(query: TenantListQuery = {}): Observable<PagedResult<TenantDto>> {
    let params = new HttpParams()
      .set('pageNumber', String(query.PageNumber ?? 1))
      .set('pageSize', String(query.PageSize ?? 10));

    const searchTerm = query.SearchTerm?.trim();
    if (searchTerm && searchTerm.length > 0) {
      params = params.set('searchTerm', searchTerm);
    }

    // El filtro de estado se aplica en el servidor: nunca se filtra en el cliente.
    if (query.Status) {
      params = params.set('status', query.Status);
    }

    // El orden también lo resuelve el servidor con desempate determinista por Id.
    if (query.Sort) {
      params = params.set('sort', query.Sort);
    }

    // El contrato es [createdFrom, createdTo): inferior inclusivo, superior EXCLUSIVO.
    if (query.CreatedFrom) {
      params = params.set('createdFrom', query.CreatedFrom);
    }

    if (query.CreatedTo) {
      params = params.set('createdTo', query.CreatedTo);
    }

    return this.http.get<PagedResult<TenantDto>>(this.endpoint, { params });
  }

  getTenantsSummary(): Observable<TenantSummary> {
    return this.http.get<TenantSummary>(`${this.endpoint}/summary`);
  }

  createTenant(request: CreateTenantRequest): Observable<string> {
    return this.http.post(this.endpoint, request, { responseType: 'text' });
  }

  getTenantById(id: string): Observable<TenantDto> {
    return this.http.get<TenantDto>(`${this.endpoint}/${id}`);
  }

  updateTenant(id: string, request: UpdateTenantRequest): Observable<TenantDto> {
    return this.http.patch<TenantDto>(`${this.endpoint}/${id}`, request);
  }

  changeTenantStatus(id: string, isActive: boolean): Observable<boolean> {
    const body: ChangeTenantStatusRequest = { isActive };
    return this.http.patch<boolean>(`${this.endpoint}/${id}/status`, body);
  }
}
