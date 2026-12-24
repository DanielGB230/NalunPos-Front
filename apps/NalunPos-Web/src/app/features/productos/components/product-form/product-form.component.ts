import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import {
  FormField,
  applyWhen,
  disabled,
  form,
  maxLength,
  min,
  minLength,
  readonly,
  required,
  submit,
} from '@angular/forms/signals';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import type {
  AppError,
  CategoryDto,
  CreateProductRequest,
  ProductDto,
  UnitOfMeasure,
  UpdateProductRequest,
} from '@nalunpos/shared/data-access';
import {
  CategoryApiService,
  ProductApiService,
  TenantSettingsApiService,
} from '@nalunpos/shared/data-access';
import { AuthService } from '@nalunpos/shared/auth';
import { FormDialogComponent, NotificationService } from '@nalunpos/shared/ui';
import { resolveProductErrorMessage } from '../../utils/product-error.mapper';
import { UNIT_OF_MEASURE_OPTIONS } from '../../utils/unit-of-measure.options';

export interface ProductDialogData {
  product?: ProductDto;
  categories: CategoryDto[];
}

interface ProductFormModel {
  name: string;
  sku: string;
  categoryId: string;
  priceAmount: number;
  description: string;
  barcode: string;
  costAmount: number;
  brand: string;
  unitOfMeasure: UnitOfMeasure;
  initialStock: number;
}

@Component({
  selector: 'app-product-form',
  standalone: true,
  imports: [FormField, FormDialogComponent],
  templateUrl: './product-form.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductFormComponent {
  private readonly productApi = inject(ProductApiService);
  private readonly categoryApi = inject(CategoryApiService);
  private readonly tenantSettingsApi = inject(TenantSettingsApiService);
  private readonly authService = inject(AuthService);
  private readonly notification = inject(NotificationService);
  private readonly dialogRef = inject(MatDialogRef<ProductFormComponent>);
  protected readonly data = inject<ProductDialogData>(MAT_DIALOG_DATA);

  protected readonly isEditing = computed(() => !!this.data.product);
  protected readonly isSaving = signal(false);
  protected readonly categories = signal<CategoryDto[]>(this.data.categories);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly baseCurrency = this.tenantSettingsApi.baseCurrency;
  protected readonly canRegisterInitialStock = computed(
    () => !this.isEditing() && this.authService.canAdjustStock(),
  );
  protected readonly unitOfMeasureOptions = UNIT_OF_MEASURE_OPTIONS;

  // ── Signal Form (cero ReactiveFormsModule / FormsModule) ──
  protected readonly formModel = signal<ProductFormModel>({
    name: this.data.product?.name ?? '',
    sku: this.data.product?.sku ?? '',
    categoryId: this.data.product?.categoryId ?? this.data.categories[0]?.id ?? '',
    priceAmount: Number(this.data.product?.priceAmount ?? 0),
    description: this.data.product?.description ?? '',
    barcode: this.data.product?.barcode ?? '',
    costAmount: Number(this.data.product?.costAmount ?? 0),
    brand: this.data.product?.brand ?? '',
    unitOfMeasure: this.data.product?.unitOfMeasure ?? 'Unit',
    initialStock: 0,
  });

  protected readonly productForm = form(this.formModel, (fields) => {
    required(fields.name);
    minLength(fields.name, 2);
    // El SKU es opcional al crear: la longitud mínima solo se exige si la
    // persona escribió algo. Vacío o solo espacios delega el SKU a la API.
    applyWhen(
      fields.sku,
      ({ value }) => value().trim().length > 0,
      (sku) => {
        minLength(sku, 3);
      },
    );
    required(fields.categoryId);
    required(fields.unitOfMeasure);
    disabled(fields.unitOfMeasure, { when: () => this.isEditing() });
    min(fields.priceAmount, 0);
    min(fields.costAmount, 0);
    readonly(fields.costAmount, { when: () => this.isEditing() });
    maxLength(fields.brand, 100);
    min(fields.initialStock, 0);
    readonly(fields.sku, { when: () => this.isEditing() });
  });

  protected readonly nameField = this.productForm.name;
  protected readonly skuField = this.productForm.sku;
  protected readonly categoryIdField = this.productForm.categoryId;
  protected readonly priceField = this.productForm.priceAmount;
  protected readonly descriptionField = this.productForm.description;
  protected readonly barcodeField = this.productForm.barcode;
  protected readonly costField = this.productForm.costAmount;
  protected readonly brandField = this.productForm.brand;
  protected readonly unitOfMeasureField = this.productForm.unitOfMeasure;
  protected readonly initialStockField = this.productForm.initialStock;

  constructor() {
    this.tenantSettingsApi.ensureBaseCurrency();

    if (this.categories().length === 0) {
      this.categoryApi.getCategories({ PageNumber: 1, PageSize: 100 }).subscribe({
        next: (result) => {
          this.categories.set(result.items);
          const [firstCategory] = result.items;
          if (firstCategory && !this.formModel().categoryId) {
            this.formModel.update((model) => ({ ...model, categoryId: firstCategory.id }));
          }
        },
        error: () => this.categories.set([]),
      });
    }
  }

  protected async onSubmit(): Promise<void> {
    if (this.isSaving()) return;

    await submit(this.productForm, {
      action: async () => {
        const model = this.formModel();
        this.isSaving.set(true);
        this.errorMessage.set(null);

        if (this.isEditing() && this.data.product) {
          this.updateExistingProduct(this.data.product, model);
        } else {
          this.createNewProduct(model);
        }
      },
      onInvalid: () => {
        this.notification.warning(
          'Complete todos los campos obligatorios respetando el formato requerido.',
          'Datos Incompletos',
        );
      },
    });
  }

  protected close(): void {
    this.dialogRef.close(false);
  }

  private createNewProduct(model: ProductFormModel): void {
    const normalizedSku = model.sku.trim().toUpperCase();
    const initialStock =
      this.canRegisterInitialStock() && model.initialStock > 0 ? model.initialStock : null;
    const request: CreateProductRequest = {
      name: model.name.trim(),
      priceAmount: model.priceAmount,
      categoryId: model.categoryId,
      description: model.description.trim() || null,
      barcode: model.barcode.trim() || null,
      costAmount: model.costAmount > 0 ? model.costAmount : null,
      unitOfMeasure: model.unitOfMeasure,
      brand: model.brand.trim() || null,
      // Vacío = la API genera el SKU (PRD-000001...). No se envía la propiedad.
      ...(normalizedSku ? { sku: normalizedSku } : {}),
      // 0 o vacío = sin stock inicial. El alta con stock es atómica en la API y
      // requiere Inventory.AdjustStock; sin permiso se omite el campo.
      ...(initialStock !== null ? { initialStock } : {}),
    };

    this.productApi.createProduct(request).subscribe({
      next: (created) => {
        this.isSaving.set(false);
        const stockMessage =
          initialStock !== null ? ` con stock inicial de ${initialStock} unidades` : '';
        this.notification.success(
          `El producto "${created.name}" fue creado correctamente${stockMessage}.`,
          'Producto Creado',
        );
        this.dialogRef.close(true);
      },
      error: (error: AppError) => {
        this.isSaving.set(false);
        const message = resolveProductErrorMessage(
          error,
          'No se pudo crear el producto. Verifique los datos.',
        );
        this.errorMessage.set(message);
        this.notification.error(message, 'Error al crear producto');
      },
    });
  }

  private updateExistingProduct(product: ProductDto, model: ProductFormModel): void {
    const request: UpdateProductRequest = {
      name: model.name.trim(),
      categoryId: model.categoryId,
      description: model.description.trim() || null,
      barcode: model.barcode.trim() || null,
      brand: model.brand.trim() || null,
    };

    const priceChanged = Number(product.priceAmount) !== model.priceAmount;

    this.productApi.updateProduct(product.id, request).subscribe({
      next: (updated) => {
        if (!priceChanged) {
          this.isSaving.set(false);
          this.notification.success(
            `El producto "${updated.name}" fue actualizado correctamente.`,
            'Producto Actualizado',
          );
          this.dialogRef.close(true);
          return;
        }

        this.productApi
          .updateProductPrice(updated.id, {
            priceAmount: model.priceAmount,
          })
          .subscribe({
            next: (priced) => {
              this.isSaving.set(false);
              this.notification.success(
                `El producto "${priced.name}" fue actualizado correctamente.`,
                'Producto Actualizado',
              );
              this.dialogRef.close(true);
            },
            error: (error: AppError) => {
              this.isSaving.set(false);
              const message = resolveProductErrorMessage(
                error,
                'No se pudo actualizar el precio del producto.',
              );
              this.errorMessage.set(message);
              this.notification.error(message, 'Error al actualizar producto');
            },
          });
      },
      error: (error: AppError) => {
        this.isSaving.set(false);
        const message = resolveProductErrorMessage(error, 'No se pudo actualizar el producto.');
        this.errorMessage.set(message);
        this.notification.error(message, 'Error al actualizar producto');
      },
    });
  }
}
