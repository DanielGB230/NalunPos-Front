import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormField, form, minLength, required, submit } from '@angular/forms/signals';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import type {
  AppError,
  CategoryDto,
  CreateCategoryRequest,
  UpdateCategoryRequest,
} from '@nalunpos/shared/data-access';
import { CategoryApiService } from '@nalunpos/shared/data-access';
import { FormDialogComponent, NotificationService } from '@nalunpos/shared/ui';

export interface CategoryDialogData {
  category?: CategoryDto;
}

interface CategoryFormModel {
  name: string;
  description: string;
}

@Component({
  selector: 'app-category-form',
  standalone: true,
  imports: [FormField, FormDialogComponent],
  templateUrl: './category-form.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CategoryFormComponent {
  private readonly categoryApi = inject(CategoryApiService);
  private readonly notification = inject(NotificationService);
  private readonly dialogRef = inject(MatDialogRef<CategoryFormComponent>);
  public readonly data = inject<CategoryDialogData>(MAT_DIALOG_DATA, { optional: true });

  protected readonly isEditing = computed(() => !!this.data?.category);
  protected readonly isSaving = signal(false);

  // ── Signal Form (cero ReactiveFormsModule / FormsModule) ──
  protected readonly formModel = signal<CategoryFormModel>({
    name: this.data?.category?.name ?? '',
    description: this.data?.category?.description ?? '',
  });

  protected readonly categoryForm = form(this.formModel, (fields) => {
    required(fields.name);
    minLength(fields.name, 2);
  });

  protected readonly nameField = this.categoryForm.name;
  protected readonly descriptionField = this.categoryForm.description;

  protected async onSubmit(): Promise<void> {
    if (this.isSaving()) return;

    await submit(this.categoryForm, {
      action: async () => {
        const model = this.formModel();
        const formValue = {
          name: model.name.trim(),
          description: model.description.trim() || null,
        };

        this.isSaving.set(true);

        if (this.isEditing() && this.data?.category) {
          const updateReq: UpdateCategoryRequest = { ...formValue };
          this.categoryApi.updateCategory(this.data.category.id, updateReq).subscribe({
            next: () => {
              this.isSaving.set(false);
              this.notification.success(
                `La categoría "${formValue.name}" se actualizó correctamente.`,
                'Éxito',
              );
              this.dialogRef.close(true);
            },
            error: (error: AppError) => {
              this.isSaving.set(false);
              this.notification.error(error.message, 'Error');
            },
          });
        } else {
          const createReq: CreateCategoryRequest = { ...formValue };
          this.categoryApi.createCategory(createReq).subscribe({
            next: () => {
              this.isSaving.set(false);
              this.notification.success(
                `La categoría "${formValue.name}" fue creada exitosamente.`,
                'Éxito',
              );
              this.dialogRef.close(true);
            },
            error: (error: AppError) => {
              this.isSaving.set(false);
              this.notification.error(error.message, 'Error');
            },
          });
        }
      },
      onInvalid: () => {
        this.notification.warning(
          'Complete el nombre de la categoría con al menos 2 caracteres.',
          'Formulario Incompleto',
        );
      },
    });
  }

  protected onClose(): void {
    this.dialogRef.close(false);
  }
}
