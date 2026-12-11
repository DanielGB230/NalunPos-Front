import { ChangeDetectionStrategy, Component, inject, type Signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AUTH_GATEWAY } from '@nalunpos/shared/util';

@Component({
  selector: 'ui-forbidden',
  standalone: true,
  imports: [RouterLink],
  template: `
    <main class="min-h-dvh flex items-center justify-center p-6 bg-slate-100 text-center">
      <div
        class="max-w-md w-full bg-white rounded-2xl shadow-lg p-8 flex flex-col items-center gap-4"
      >
        <span aria-hidden="true" class="text-6xl font-extrabold text-amber-500">403</span>
        <h1 class="text-2xl font-bold text-slate-900">Acceso restringido</h1>
        <p class="text-sm text-slate-600">
          No tienes permisos para acceder a este módulo o tu sesión no corresponde a este panel.
        </p>
        <div class="mt-2 flex flex-wrap items-center justify-center gap-3">
          @if (hasValidSession()) {
            <a
              routerLink="/dashboard"
              class="inline-flex items-center justify-center min-h-11 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-sm rounded-lg transition-colors shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2"
            >
              Volver al Dashboard
            </a>
          }
          <button
            type="button"
            (click)="logout()"
            class="inline-flex items-center justify-center min-h-11 px-5 py-2.5 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-medium text-sm rounded-lg transition-colors shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-500 focus-visible:ring-offset-2 cursor-pointer"
          >
            Cerrar sesión
          </button>
        </div>
      </div>
    </main>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ForbiddenComponent {
  private readonly authGateway = inject(AUTH_GATEWAY);

  protected readonly hasValidSession: Signal<boolean> = this.authGateway.hasValidAppSession;

  protected logout(): void {
    this.authGateway.logout();
  }
}
