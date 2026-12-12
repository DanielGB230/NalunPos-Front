// =============================================================================
// app-error-display.spec.ts — los 9 handlers de escritura deben mostrar el
// mensaje seguro de AppError (error.message), nunca un `error` inexistente.
// =============================================================================

import '@angular/compiler';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { of, throwError } from 'rxjs';
import { ConfirmationDialogService, NotificationService } from '@nalunpos/shared/ui';
import type { AppError } from '@nalunpos/shared/data-access';
import { CategoryFormComponent } from './features/categories/components/category-form/category-form.component';
import { CategoryListComponent } from './features/categories/pages/category-list/category-list.component';
import { SupplierFormComponent } from './features/suppliers/components/supplier-form/supplier-form.component';
import { PurchaseOrderCreateComponent } from './features/purchases/components/purchase-order-create/purchase-order-create.component';
import { PurchaseOrderReceiveComponent } from './features/purchases/components/purchase-order-receive/purchase-order-receive.component';
import { PurchaseOrderListComponent } from './features/purchases/pages/purchase-order-list/purchase-order-list.component';
import { WarehouseFormComponent } from './features/warehouses/components/warehouse-form/warehouse-form.component';
import {
  BranchApiService,
  CategoryApiService,
  SupplierApiService,
  WarehouseApiService,
} from '@nalunpos/shared/data-access';
import { PurchaseOrderApiService } from './features/purchases/data-access/purchase-order-api.service';

const appError: AppError = {
  code: 'Validation.NameAlreadyExists',
  message: 'El nombre ya existe en el catálogo.',
  status: 400,
};

function notificationMock() {
  return { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() };
}

function dialogRefMock() {
  return { close: vi.fn() };
}

describe('CategoryFormComponent · AppError.message', () => {
  let notification: ReturnType<typeof notificationMock>;
  let api: { createCategory: ReturnType<typeof vi.fn>; updateCategory: ReturnType<typeof vi.fn> };

  function create(data?: { category: unknown }) {
    TestBed.configureTestingModule({
      providers: [
        { provide: CategoryApiService, useValue: api },
        { provide: NotificationService, useValue: notification },
        { provide: MatDialogRef, useValue: dialogRefMock() },
        { provide: MAT_DIALOG_DATA, useValue: data },
      ],
    });
    TestBed.overrideComponent(CategoryFormComponent, {
      set: { template: '<div></div>', imports: [] },
    });
    return TestBed.createComponent(CategoryFormComponent).componentInstance;
  }

  beforeEach(() => {
    notification = notificationMock();
    api = {
      createCategory: vi.fn().mockReturnValue(throwError(() => appError)),
      updateCategory: vi.fn().mockReturnValue(throwError(() => appError)),
    };
  });

  it('muestra error.message al crear una categoría', async () => {
    const component = create();
    component['formModel'].set({ name: 'Nueva', description: '' });
    await component['onSubmit']();
    expect(notification.error).toHaveBeenCalledWith(appError.message, 'Error');
  });

  it('muestra error.message al actualizar una categoría', async () => {
    const component = create({
      category: { id: 'c1', name: 'Vieja', description: '', isActive: true, createdAtUtc: '' },
    });
    component['formModel'].set({ name: 'Renombrada', description: '' });
    await component['onSubmit']();
    expect(notification.error).toHaveBeenCalledWith(appError.message, 'Error');
  });
});

describe('CategoryListComponent · AppError.message', () => {
  let notification: ReturnType<typeof notificationMock>;

  it('muestra error.message al cambiar el estado', () => {
    notification = notificationMock();
    TestBed.configureTestingModule({
      providers: [
        {
          provide: CategoryApiService,
          useValue: {
            getCategories: vi.fn().mockReturnValue(of({ items: [], totalCount: 0 })),
            changeCategoryStatus: vi.fn().mockReturnValue(throwError(() => appError)),
          },
        },
        { provide: NotificationService, useValue: notification },
        { provide: MatDialog, useValue: { open: vi.fn() } },
        {
          provide: ConfirmationDialogService,
          useValue: { confirm: vi.fn().mockReturnValue(of(true)) },
        },
      ],
    });
    TestBed.overrideComponent(CategoryListComponent, {
      set: { template: '<div></div>', imports: [] },
    });
    const component = TestBed.createComponent(CategoryListComponent).componentInstance;
    component['onDeactivate']({
      id: 'c1',
      name: 'Bebidas',
      description: '',
      isActive: true,
      createdAtUtc: '',
    });
    expect(notification.error).toHaveBeenCalledWith(appError.message, 'Error');
  });
});

describe('SupplierFormComponent · AppError.message', () => {
  let notification: ReturnType<typeof notificationMock>;
  let api: { createSupplier: ReturnType<typeof vi.fn>; updateSupplier: ReturnType<typeof vi.fn> };

  function create(data?: { supplier: unknown }) {
    TestBed.configureTestingModule({
      providers: [
        { provide: SupplierApiService, useValue: api },
        { provide: NotificationService, useValue: notification },
        { provide: MatDialogRef, useValue: dialogRefMock() },
        { provide: MAT_DIALOG_DATA, useValue: data },
      ],
    });
    TestBed.overrideComponent(SupplierFormComponent, {
      set: { template: '<div></div>', imports: [] },
    });
    const component = TestBed.createComponent(SupplierFormComponent).componentInstance;
    component['name'].set('Proveedor Uno');
    component['contactName'].set('Contacto');
    component['email'].set('proveedor@example.com');
    component['phone'].set('999999999');
    component['taxId'].set('20123456789');
    component['street'].set('Av. Siempre Viva 123');
    component['city'].set('Lima');
    component['zipCode'].set('15001');
    component['country'].set('Perú');
    return component;
  }

  beforeEach(() => {
    notification = notificationMock();
    api = {
      createSupplier: vi.fn().mockReturnValue(throwError(() => appError)),
      updateSupplier: vi.fn().mockReturnValue(throwError(() => appError)),
    };
  });

  it('muestra error.message al registrar un proveedor', () => {
    create()['onSubmit']();
    expect(notification.error).toHaveBeenCalledWith(appError.message, 'Error');
  });

  it('muestra error.message al actualizar un proveedor', () => {
    create({ supplier: { id: 's1' } })['onSubmit']();
    expect(notification.error).toHaveBeenCalledWith(appError.message, 'Error');
  });
});

describe('PurchaseOrderCreateComponent · AppError.message', () => {
  it('muestra error.message al crear una orden de compra', () => {
    const notification = notificationMock();
    TestBed.configureTestingModule({
      providers: [
        {
          provide: SupplierApiService,
          useValue: { getSuppliers: vi.fn().mockReturnValue(of({ items: [] })) },
        },
        {
          provide: WarehouseApiService,
          useValue: { getWarehouses: vi.fn().mockReturnValue(of([])) },
        },
        {
          provide: PurchaseOrderApiService,
          useValue: { createPurchaseOrder: vi.fn().mockReturnValue(throwError(() => appError)) },
        },
        { provide: NotificationService, useValue: notification },
        { provide: MatDialogRef, useValue: dialogRefMock() },
      ],
    });
    TestBed.overrideComponent(PurchaseOrderCreateComponent, {
      set: { template: '<div></div>', imports: [] },
    });
    const component = TestBed.createComponent(PurchaseOrderCreateComponent).componentInstance;
    component['supplierId'].set('supplier-1');
    component['warehouseId'].set('warehouse-1');
    component['orderNumber'].set('OC-0001');
    component['lines'].set([
      { productId: 'product-1', quantityOrdered: 2, unitCostAmount: 10, currency: 'USD' },
    ]);
    component['onSubmit']();
    expect(notification.error).toHaveBeenCalledWith(appError.message, 'Error');
  });
});

describe('PurchaseOrderReceiveComponent · AppError.message', () => {
  it('muestra error.message al registrar la recepción', () => {
    const notification = notificationMock();
    TestBed.configureTestingModule({
      providers: [
        {
          provide: PurchaseOrderApiService,
          useValue: { receivePurchaseOrder: vi.fn().mockReturnValue(throwError(() => appError)) },
        },
        { provide: NotificationService, useValue: notification },
        { provide: MatDialogRef, useValue: dialogRefMock() },
        {
          provide: MAT_DIALOG_DATA,
          useValue: {
            order: {
              id: 'order-1',
              lines: [
                {
                  productId: 'product-1',
                  quantityOrdered: 5,
                  quantityReceived: 0,
                  quantityPending: 5,
                },
              ],
            },
          },
        },
      ],
    });
    TestBed.overrideComponent(PurchaseOrderReceiveComponent, {
      set: { template: '<div></div>', imports: [] },
    });
    const component = TestBed.createComponent(PurchaseOrderReceiveComponent).componentInstance;
    component.ngOnInit();
    component['onSubmit']();
    expect(notification.error).toHaveBeenCalledWith(appError.message, 'Error');
  });
});

describe('PurchaseOrderListComponent · AppError.message', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('muestra error.message al enviar la orden', () => {
    vi.stubGlobal('confirm', () => true);
    const notification = notificationMock();
    TestBed.configureTestingModule({
      providers: [
        {
          provide: PurchaseOrderApiService,
          useValue: { sendPurchaseOrder: vi.fn().mockReturnValue(throwError(() => appError)) },
        },
        { provide: NotificationService, useValue: notification },
        { provide: MatDialog, useValue: { open: vi.fn() } },
      ],
    });
    TestBed.overrideComponent(PurchaseOrderListComponent, {
      set: { template: '<div></div>', imports: [] },
    });
    const component = TestBed.createComponent(PurchaseOrderListComponent).componentInstance;
    component['onSendOrder']({ id: 'order-1', orderNumber: 'OC-0001' });
    expect(notification.error).toHaveBeenCalledWith(appError.message, 'Error');
  });
});

describe('WarehouseFormComponent · AppError.message', () => {
  it('muestra error.message al crear un almacén', () => {
    const notification = notificationMock();
    TestBed.configureTestingModule({
      providers: [
        {
          provide: WarehouseApiService,
          useValue: { createWarehouse: vi.fn().mockReturnValue(throwError(() => appError)) },
        },
        { provide: BranchApiService, useValue: { getBranches: vi.fn().mockReturnValue(of([])) } },
        { provide: NotificationService, useValue: notification },
        { provide: MatDialogRef, useValue: dialogRefMock() },
      ],
    });
    TestBed.overrideComponent(WarehouseFormComponent, {
      set: { template: '<div></div>', imports: [] },
    });
    const component = TestBed.createComponent(WarehouseFormComponent).componentInstance;
    component['name'].set('Almacén Central');
    component['branchId'].set('branch-1');
    component['onSubmit']();
    expect(notification.error).toHaveBeenCalledWith(appError.message, 'Error de creación');
  });
});
