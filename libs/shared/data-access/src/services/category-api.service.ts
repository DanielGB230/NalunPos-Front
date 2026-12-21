import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import type { Observable } from 'rxjs';
import { APP_CONFIG } from '../config/app-config.token';
import type { PagedResult } from '../interfaces/paged-result.interface';
import type {
  CategoryDto,
  CategoryListQuery,
  CategorySummaryDto,
  CreateCategoryRequest,
  UpdateCategoryRequest,
} from '../models/category.model';

@Injectable({
  providedIn: 'root',
})
export class CategoryApiService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(APP_CONFIG);

  private get endpoint(): string {
    return `${this.config.apiUrl}/api/v1/categories`;
  }

  getCategories(query: CategoryListQuery = {}): Observable<PagedResult<CategoryDto>> {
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

    // El contrato es [createdFrom, createdTo): inferior inclusivo, superior EXCLUSIVO.
    if (query.CreatedFrom) {
      params = params.set('createdFrom', query.CreatedFrom);
    }

    if (query.CreatedTo) {
      params = params.set('createdTo', query.CreatedTo);
    }

    return this.http.get<PagedResult<CategoryDto>>(this.endpoint, { params });
  }

  getCategoriesSummary(): Observable<CategorySummaryDto> {
    return this.http.get<CategorySummaryDto>(`${this.endpoint}/summary`);
  }

  getCategoryById(id: string): Observable<CategoryDto> {
    return this.http.get<CategoryDto>(`${this.endpoint}/${id}`);
  }

  createCategory(request: CreateCategoryRequest): Observable<CategoryDto> {
    return this.http.post<CategoryDto>(this.endpoint, request);
  }

  updateCategory(id: string, request: UpdateCategoryRequest): Observable<CategoryDto> {
    return this.http.patch<CategoryDto>(`${this.endpoint}/${id}`, request);
  }

  changeCategoryStatus(id: string, isActive: boolean): Observable<void> {
    return this.http.patch<void>(`${this.endpoint}/${id}/status`, { isActive });
  }
}
