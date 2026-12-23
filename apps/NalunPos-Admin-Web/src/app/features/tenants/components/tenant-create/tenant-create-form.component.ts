import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import {
  FormField,
  form,
  minLength,
  pattern,
  required,
  submit,
  validate,
} from '@angular/forms/signals';
import { MatDialogRef } from '@angular/material/dialog';
import type { AppError } from '@nalunpos/shared/data-access';
import { FormDialogComponent, NotificationService } from '@nalunpos/shared/ui';
import { ISO_4217_CURRENCY_CODES, isIso4217CurrencyCode } from '@nalunpos/shared/util';
import type { CreateTenantRequest } from '../../models/tenant.model';
import { TenantApiService } from '../../data-access/tenant-api.service';
import { resolveTenantErrorMessage } from '../../utils/tenant-error.mapper';

interface TenantFormModel {
  name: string;
  documentNumber: string;
  baseCurrency: string;
  adminEmail: string;
  adminPassword: string;
}

@Component({
  selector: 'app-tenant-create-form',
  standalone: true,
  imports: [FormField, FormDialogComponent],
  templateUrl: './tenant-create-form.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TenantCreateFormComponent {
  private readonly tenantApiService = inject(TenantApiService);
  private readonly notificationService = inject(NotificationService);
  private readonly dialogRef = inject(MatDialogRef<TenantCreateFormComponent>);

  protected readonly currencyCodes = ISO_4217_CURRENCY_CODES;

  // Signal Form - Angular 22. Sin valor por defecto oculto para baseCurrency:
  // la persona usuaria debe elegir explícitamente del catálogo ISO 4217.
  private readonly formModel = signal<TenantFormModel>({
    name: '',
    documentNumber: '',
    baseCurrency: '',
    adminEmail: '',
    adminPassword: '',
  });

  protected readonly tenantForm = form(this.formModel, (fields) => {
    required(fields.name);
    required(fields.documentNumber);
    required(fields.baseCurrency);
    validate(fields.baseCurrency, ({ value }) => {
      const code = value();
      if (code === '' || isIso4217CurrencyCode(code)) {
        return null;
      }
      return {
        kind: 'iso4217',
        message: 'Selecciona una moneda base ISO 4217 de la lista.',
      };
    });
    required(fields.adminEmail);
    pattern(fields.adminEmail, /^[^\s@]+@[^\s@]+\.[^\s@]+$/);
    required(fields.adminPassword);
    minLength(fields.adminPassword, 8);
    pattern(fields.adminPassword, /^(?=.*[A-Z])(?=.*[0-9])(?=.*[^a-zA-Z0-9]).+$/);
  });

  protected readonly nameField = this.tenantForm.name;
  protected readonly documentNumberField = this.tenantForm.documentNumber;
  protected readonly baseCurrencyField = this.tenantForm.baseCurrency;
  protected readonly adminEmailField = this.tenantForm.adminEmail;
  protected readonly adminPasswordField = this.tenantForm.adminPassword;

  // Estado del componente con Signals
  protected readonly isLoading = signal(false);
  protected readonly showPassword = signal(false);

  protected togglePasswordVisibility(): void {
    this.showPassword.update((v) => !v);
  }

  protected close(saved = false): void {
    this.dialogRef.close(saved);
  }

  protected async onSubmit(): Promise<void> {
    await submit(this.tenantForm, {
      action: async () => {
        const currentModel = this.formModel();

        const request: CreateTenantRequest = {
          name: currentModel.name,
          documentNumber: currentModel.documentNumber,
          baseCurrency: currentModel.baseCurrency,
          adminEmail: currentModel.adminEmail,
          adminPassword: currentModel.adminPassword,
        };

        this.isLoading.set(true);

        this.tenantApiService.createTenant(request).subscribe({
          next: () => {
            this.isLoading.set(false);
            this.notificationService.success(
              `El tenant ${request.name} fue aprovisionado exitosamente.`,
              'Tenant Aprovisionado',
            );
            this.close(true);
          },
          error: (error: AppError) => {
            this.isLoading.set(false);
            // El interceptor ya entrega un mensaje seguro: nunca se lee `detail`
            // del ProblemDetails del backend en la UI.
            const msg = resolveTenantErrorMessage(
              error,
              'Error al aprovisionar el Tenant. Verifique los datos ingresados.',
            );
            this.notificationService.error(msg, 'Error de Aprovisionamiento');
          },
        });
      },
      onInvalid: () => {
        const msg =
          'Por favor, complete todos los campos obligatorios respetando el formato requerido.';
        this.notificationService.warning(msg, 'Datos Incompletos');
      },
    });
  }
}
