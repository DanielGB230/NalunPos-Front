import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import type { Observable } from 'rxjs';
import { APP_CONFIG } from '../config/app-config.token';
import type { PagedResult } from '../interfaces/paged-result.interface';
import type {
  CreateProductRequest,
  ProductDto,
  ProductSummaryDto,
  UpdateProductPriceRequest,
  UpdateProductRequest,
} from '../models/product.model';

@Injectable({
  providedIn: 'root',
})
export class ProductApiService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(APP_CONFIG);

  private get endpoint(): string {
    return `${this.config.apiUrl}/api/v1/products`;
  }

  getProducts(
    pageNumber = 1,
    pageSize = 10,
    searchTerm?: string,
    categoryId?: string,
    isActive?: boolean,
    createdFrom?: string,
    createdTo?: string,
  ): Observable<PagedResult<ProductDto>> {
    let params = new HttpParams()
      .set('pageNumber', pageNumber.toString())
      .set('pageSize', pageSize.toString());

    if (searchTerm && searchTerm.trim().length > 0) {
      params = params.set('searchTerm', searchTerm.trim());
    }
    if (categoryId) {
      params = params.set('categoryId', categoryId);
    }
    if (isActive !== undefined && isActive !== null) {
      params = params.set('isActive', isActive.toString());
    }
    if (createdFrom) {
      params = params.set('createdFrom', createdFrom);
    }
    if (createdTo) {
      params = params.set('createdTo', createdTo);
    }

    return this.http.get<PagedResult<ProductDto>>(this.endpoint, { params });
  }

  getProductsSummary(): Observable<ProductSummaryDto> {
    return this.http.get<ProductSummaryDto>(`${this.endpoint}/summary`);
  }

  getProductById(id: string): Observable<ProductDto> {
    return this.http.get<ProductDto>(`${this.endpoint}/${id}`);
  }

  createProduct(request: CreateProductRequest): Observable<ProductDto> {
    return this.http.post<ProductDto>(this.endpoint, request);
  }

  updateProduct(id: string, request: UpdateProductRequest): Observable<ProductDto> {
    return this.http.patch<ProductDto>(`${this.endpoint}/${id}`, request);
  }

  updateProductPrice(id: string, request: UpdateProductPriceRequest): Observable<ProductDto> {
    return this.http.patch<ProductDto>(`${this.endpoint}/${id}/price`, request);
  }

  changeProductStatus(id: string, isActive: boolean): Observable<boolean> {
    return this.http.patch<boolean>(`${this.endpoint}/${id}/status`, { isActive });
  }
}
