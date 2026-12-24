import { computed, inject, Injectable, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import type { Subscription } from 'rxjs';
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
  private readonly cacheVersion = signal(0);
  private requestInFlight = false;
  private activeSubscription: Subscription | null = null;

  /** Moneda base del tenant como señal reactiva compartida entre consumidores. */
  readonly baseCurrency = computed(() => this.baseCurrencyState());

  /**
   * Dispara una única descarga compartida de la configuración del tenant.
   * Llamadas posteriores mientras la petición está en vuelo o ya fue resuelta
   * reutilizan el resultado en señal. Si la carga falla, se libera el bloqueo
   * para que la próxima llamada reintente.
   */
  ensureBaseCurrency(): void {
    if (this.requestInFlight) return;

    this.requestInFlight = true;
    const requestVersion = this.cacheVersion();

    this.activeSubscription = this.http
      .get<TenantSettingsDto>(`${this.config.apiUrl}/api/v1/tenant-settings`)
      .subscribe({
        next: (settings) => {
          if (requestVersion !== this.cacheVersion()) return;
          this.requestInFlight = false;
          this.activeSubscription = null;
          const currency = settings.baseCurrency.trim().toUpperCase();
          this.baseCurrencyState.set(currency || BASE_CURRENCY_UNAVAILABLE);
        },
        error: () => {
          if (requestVersion !== this.cacheVersion()) return;
          this.requestInFlight = false;
          this.activeSubscription = null;
          this.baseCurrencyState.set(BASE_CURRENCY_UNAVAILABLE);
        },
      });
  }

  /**
   * Invalida la caché compartida (por ejemplo al cerrar o cambiar sesión).
   * Cancela una petición en vuelo para que su respuesta tardía no contamine
   * la siguiente sesión y deja el servicio listo para volver a consultar.
   */
  invalidateCache(): void {
    this.cacheVersion.update((version) => version + 1);
    this.requestInFlight = false;
    this.activeSubscription?.unsubscribe();
    this.activeSubscription = null;
    this.baseCurrencyState.set(BASE_CURRENCY_UNAVAILABLE);
  }
}
