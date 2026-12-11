import '@angular/compiler';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { StockTransferApiService } from './stock-transfer-api.service';
import { APP_CONFIG } from '../config/app-config.token';
import type { AppConfig } from '../config/app-config.interface';
import type { CreateStockTransferRequest, StockTransfer } from '../models/stock-transfer.model';

describe('StockTransferApiService', () => {
  let service: StockTransferApiService;
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        StockTransferApiService,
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
    service = TestBed.inject(StockTransferApiService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpTesting.verify());

  it('registra un traspaso mediante POST', () => {
    const request: CreateStockTransferRequest = {
      sourceWarehouseId: 'warehouse-1',
      destinationWarehouseId: 'warehouse-2',
      items: [{ productId: 'product-1', quantity: 2 }],
      notes: null,
    };
    const expected: StockTransfer = {
      id: 'transfer-1',
      sourceWarehouseId: 'warehouse-1',
      destinationWarehouseId: 'warehouse-2',
      lines: request.items,
      notes: null,
      createdAtUtc: '2026-12-01T00:00:00Z',
    };
    let result: StockTransfer | undefined;

    service.createTransfer(request).subscribe((value) => (result = value));

    const req = httpTesting.expectOne('https://api.nalunpos.com/api/v1/stock-transfers');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(request);
    req.flush(expected);
    expect(result).toEqual(expected);
  });
});
