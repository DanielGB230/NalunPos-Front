import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormField, form, maxLength, required, submit } from '@angular/forms/signals';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import type { AppError } from '@nalunpos/shared/data-access';
import { NotificationService } from '@nalunpos/shared/ui';
import type { TenantDto, UpdateTenantRequest } from '../../models/tenant.model';
import { TenantApiService } from '../../data-access/tenant-api.service';

export interface TenantEditDialogData {
  tenant: TenantDto;
}

interface TenantEditFormModel {
  name: string;
}

@Component({
  selector: 'app-tenant-edit-form',
  standalone: true,
  imports: [MatDialogModule, FormField],
  templateUrl: './tenant-edit-form.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TenantEditFormComponent {
  private readonly tenantApiService = inject(TenantApiService);
  private readonly notificationService = inject(NotificationService);
  private readonly dialogRef = inject(MatDialogRef<TenantEditFormComponent>);
  protected readonly data = inject<TenantEditDialogData>(MAT_DIALOG_DATA);

  // ── Signal Form: solo el nombre comercial es editable ──
  private readonly formModel = signal<TenantEditFormModel>({ name: this.data.tenant.name });

  protected readonly tenantForm = form(this.formModel, (fields) => {
    required(fields.name);
    maxLength(fields.name, 200);
  });

  protected readonly nameField = this.tenantForm.name;
  protected readonly isLoading = signal(false);

  protected close(saved = false): void {
    this.dialogRef.close(saved);
  }

  protected async onSubmit(): Promise<void> {
    await submit(this.tenantForm, {
      action: async () => {
        const request: UpdateTenantRequest = { name: this.formModel().name };
        this.isLoading.set(true);

        this.tenantApiService.updateTenant(this.data.tenant.id, request).subscribe({
          next: (updated) => {
            this.isLoading.set(false);
            this.notificationService.success(
              `El tenant ${updated.name} fue actualizado exitosamente.`,
              'Tenant Actualizado',
            );
            this.close(true);
          },
          error: (error: AppError) => {
            this.isLoading.set(false);
            this.notificationService.error(
              error.message || 'No se pudo actualizar el Tenant.',
              'Error al Actualizar',
            );
          },
        });
      },
      onInvalid: () => {
        this.notificationService.warning(
          'El nombre comercial es obligatorio y no puede superar los 200 caracteres.',
          'Datos Incompletos',
        );
      },
    });
  }
}
