import { DOCUMENT } from '@angular/common';
import type { WritableSignal } from '@angular/core';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import type { FieldTree } from '@angular/forms/signals';
import { form, submit, required, pattern, minLength, FormField } from '@angular/forms/signals';
import { AUTH_GATEWAY, LOGIN_CONFIG } from '@nalunpos/shared/util';
import { mapLoginError, type LoginErrorView } from './login-error.mapper';

interface LoginFormModel {
  email: string;
  password: string;
}

@Component({
  selector: 'ui-base-login',
  standalone: true,
  imports: [FormsModule, FormField],
  templateUrl: './base-login.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BaseLoginComponent {
  protected readonly formFieldDirective = FormField;
  private readonly authGateway = inject(AUTH_GATEWAY);
  private readonly router = inject(Router);
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly config = inject(LOGIN_CONFIG);

  protected readonly tenantIdentifier: WritableSignal<string> = signal(
    this.config.defaultTenantIdentifier ?? 'central-cafe',
  );

  private readonly formModel: WritableSignal<LoginFormModel> = signal<LoginFormModel>({
    email: '',
    password: '',
  });

  protected readonly loginForm: FieldTree<LoginFormModel> = form(this.formModel, (fields) => {
    required(fields.email);
    pattern(fields.email, /^[^\s@]+@[^\s@]+\.[^\s@]+$/);
    required(fields.password);
    minLength(fields.password, 6);
  });

  protected readonly emailField: FieldTree<string> = this.loginForm.email;
  protected readonly passwordField: FieldTree<string> = this.loginForm.password;

  protected readonly isLoading: WritableSignal<boolean> = signal(false);
  private readonly loginError: WritableSignal<LoginErrorView | null> =
    signal<LoginErrorView | null>(null);
  protected readonly retrySecondsRemaining: WritableSignal<number> = signal(0);
  protected readonly showPassword: WritableSignal<boolean> = signal(false);

  protected readonly errorMessage = computed<string | null>(() => {
    const error = this.loginError();
    return error === null ? null : error.message;
  });

  protected readonly isSubmitDisabled = computed<boolean>(
    () => this.isLoading() || this.retrySecondsRemaining() > 0,
  );

  private retryTimer: ReturnType<typeof setInterval> | null = null;

  constructor() {
    this.destroyRef.onDestroy(() => this.stopRetryCountdown());
  }

  protected togglePasswordVisibility(): void {
    this.showPassword.update((v) => !v);
  }

  protected async onSubmit(): Promise<void> {
    if (this.isSubmitDisabled()) {
      return;
    }

    await submit(this.loginForm, {
      action: async () => {
        const currentModel = this.formModel();
        const credentials = {
          email: currentModel.email,
          password: currentModel.password,
          tenantId: this.config.showTenantField ? this.tenantIdentifier() : undefined,
        };

        this.isLoading.set(true);
        this.loginError.set(null);
        this.stopRetryCountdown();
        this.retrySecondsRemaining.set(0);

        this.authGateway.login(credentials).subscribe({
          next: () => {
            this.isLoading.set(false);
            this.router.navigate([this.config.redirectRoute]);
          },
          error: (error: unknown) => {
            this.isLoading.set(false);
            this.handleLoginError(error);
          },
        });
      },
      onInvalid: () => this.focusFirstInvalidField(),
    });
  }

  private handleLoginError(error: unknown): void {
    const view = mapLoginError(error);

    if (view.kind === 'rate-limited') {
      this.startRetryCountdown(view.retryAfterSeconds ?? 1);
    }

    this.loginError.set(view);
    this.focusById('login-error');
  }

  private startRetryCountdown(seconds: number): void {
    this.stopRetryCountdown();
    this.retrySecondsRemaining.set(Math.max(1, Math.ceil(seconds)));

    this.retryTimer = setInterval(() => {
      const remaining = this.retrySecondsRemaining();
      if (remaining <= 1) {
        this.retrySecondsRemaining.set(0);
        this.loginError.set(null);
        this.stopRetryCountdown();
        return;
      }

      this.retrySecondsRemaining.set(remaining - 1);
    }, 1000);
  }

  private stopRetryCountdown(): void {
    if (this.retryTimer !== null) {
      clearInterval(this.retryTimer);
      this.retryTimer = null;
    }
  }

  private focusFirstInvalidField(): void {
    if (this.emailField().invalid()) {
      this.focusById('email-input');
      return;
    }

    if (this.passwordField().invalid()) {
      this.focusById('password-input');
    }
  }

  private focusById(id: string): void {
    this.document.getElementById(id)?.focus();
  }
}
