import '@angular/compiler';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { StockAdjustmentApiService } from './stock-adjustment-api.service';
import { APP_CONFIG } from '../config/app-config.token';
import type { AppConfig } from '../config/app-config.interface';
import type {
  CreateStockAdjustmentRequest,
  StockAdjustment,
} from '../models/stock-adjustment.model';

describe('StockAdjustmentApiService', () => {
  let service: StockAdjustmentApiService;
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        StockAdjustmentApiService,
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: APP_CONFIG,
          useValue: {
            apiUrl: 'https://api.nalunpos.com',
            appName: 'NalunPos Test',
            production: false,
          } satisfies AppConfig,
        },
      ],
    });
    service = TestBed.inject(StockAdjustmentApiService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpTesting.verify());

  it('registra un ajuste mediante POST', () => {
    const request: CreateStockAdjustmentRequest = {
      warehouseId: 'warehouse-1',
      reason: 'PhysicalCount',
      items: [{ productId: 'product-1', quantity: 3 }],
      notes: null,
    };
    const expected: StockAdjustment = {
      id: 'adjustment-1',
      warehouseId: 'warehouse-1',
      reason: 'PhysicalCount',
      reasonName: 'PhysicalCount',
      lines: request.items,
      notes: null,
      createdAtUtc: '2026-12-01T00:00:00Z',
    };
    let result: StockAdjustment | undefined;

    service.createAdjustment(request).subscribe((value) => (result = value));

    const req = httpTesting.expectOne('https://api.nalunpos.com/api/v1/stock-adjustments');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(request);
    req.flush(expected);
    expect(result).toEqual(expected);
  });
});
