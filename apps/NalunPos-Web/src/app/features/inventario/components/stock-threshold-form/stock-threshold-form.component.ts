import type { ElementRef } from '@angular/core';
import {
  ChangeDetectionStrategy,
  Component,
  ViewChild,
  inject,
  output,
  signal,
} from '@angular/core';
import { FormField, form, min, required, submit } from '@angular/forms/signals';
import type { AppError, InventoryStockItemDto } from '@nalunpos/shared/data-access';
import { StockLevelApiService } from '@nalunpos/shared/data-access';
import { FormDialogComponent, NotificationService } from '@nalunpos/shared/ui';

interface ThresholdFormModel {
  minStockThreshold: number;
}

@Component({
  selector: 'app-stock-threshold-form',
  standalone: true,
  imports: [FormField, FormDialogComponent],
  templateUrl: './stock-threshold-form.component.html',
  styles: `
    dialog:modal {
      overscroll-behavior: contain;
    }

    dialog::backdrop {
      overflow: hidden;
      overscroll-behavior: contain;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StockThresholdFormComponent {
  private readonly stockLevelApi = inject(StockLevelApiService);
  private readonly notification = inject(NotificationService);

  @ViewChild('thresholdDialog')
  private readonly dialog?: ElementRef<HTMLDialogElement>;

  protected readonly saved = output<void>();
  protected readonly currentLevel = signal<InventoryStockItemDto | null>(null);
  protected readonly isSaving = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  private readonly formModel = signal<ThresholdFormModel>({ minStockThreshold: 0 });
  protected readonly thresholdForm = form(this.formModel, (fields) => {
    required(fields.minStockThreshold);
    min(fields.minStockThreshold, 0);
  });
  protected readonly thresholdField = this.thresholdForm.minStockThreshold;

  open(level: InventoryStockItemDto): void {
    this.currentLevel.set(level);
    this.formModel.set({ minStockThreshold: Number(level.minStockThreshold) });
    this.errorMessage.set(null);
    this.dialog?.nativeElement.showModal();
  }

  protected close(saved = false): void {
    this.dialog?.nativeElement.close(saved ? 'saved' : 'cancel');
  }

  protected onDialogClose(): void {
    if (this.dialog) {
      this.dialog.nativeElement.returnValue = '';
    }
  }

  protected onSubmit(): void {
    if (this.isSaving()) return;

    void submit(this.thresholdForm, {
      action: async () => {
        const level = this.currentLevel();
        if (!level) return;

        this.isSaving.set(true);
        this.errorMessage.set(null);
        const threshold = this.formModel().minStockThreshold;

        this.stockLevelApi.updateMinThreshold(level.id, threshold).subscribe({
          next: () => {
            this.isSaving.set(false);
            this.notification.success(
              `El umbral de "${level.productName}" se actualizó a ${threshold}.`,
              'Umbral actualizado',
            );
            this.saved.emit();
            this.close(true);
          },
          error: (error: AppError) => {
            this.isSaving.set(false);
            const message = error.message || 'No se pudo actualizar el umbral de stock.';
            this.errorMessage.set(message);
            this.notification.error(message, 'Error al actualizar');
          },
        });
      },
      onInvalid: () => {
        this.notification.warning(
          'El umbral es obligatorio y debe ser mayor o igual a cero.',
          'Dato inválido',
        );
      },
    });
  }
}
