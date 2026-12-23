import { computed, inject, Injectable, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { catchError, EMPTY, shareReplay, tap, type Observable } from 'rxjs';
import { APP_CONFIG } from '../config/app-config.token';
import type { TenantSettingsDto } from '../models/tenant-settings.model';

/** Marcador mostrado mientras la moneda base está pendiente o si la carga falla. */
export const BASE_CURRENCY_UNAVAILABLE = '—';

@Injectable({
  providedIn: 'root',
})
export class TenantSettingsApiService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(APP_CONFIG);
  private readonly baseCurrencyState = signal(BASE_CURRENCY_UNAVAILABLE);
  private sharedRequest$: Observable<TenantSettingsDto> | null = null;

  /** Moneda base del tenant como señal reactiva compartida entre consumidores. */
  readonly baseCurrency = computed(() => this.baseCurrencyState());

  /**
   * Dispara una única descarga compartida de la configuración del tenant.
   * Llamadas posteriores reutilizan la misma petición y el resultado en señal.
   */
  ensureBaseCurrency(): void {
    if (this.sharedRequest$) return;

    this.sharedRequest$ = this.http
      .get<TenantSettingsDto>(`${this.config.apiUrl}/api/v1/tenant-settings`)
      .pipe(
        tap((settings) => {
          const currency = settings.baseCurrency.trim().toUpperCase();
          this.baseCurrencyState.set(currency || BASE_CURRENCY_UNAVAILABLE);
        }),
        catchError(() => {
          this.baseCurrencyState.set(BASE_CURRENCY_UNAVAILABLE);
          return EMPTY;
        }),
        shareReplay({ bufferSize: 1, refCount: false }),
      );

    this.sharedRequest$.subscribe();
  }
}
