// =============================================================================
// open-form-dialog — @nalunpos/shared/ui
// Fuente única de apertura para los formularios modales: deriva el `width` del
// diálogo a partir del `FormDialogSize` que declara el shell `ui-form-dialog`,
// usando la misma tabla tamaño → { clase Tailwind, ancho } que el shell.
// =============================================================================

import type { Type } from '@angular/core';
import type { MatDialog, MatDialogConfig, MatDialogRef } from '@angular/material/dialog';
import { FORM_DIALOG_SIZES, type FormDialogSize } from './form-dialog-sizes';

const FORM_DIALOG_MAX_WIDTH = '95vw';

export interface FormDialogOpenOptions<TData> {
  /** Tamaño declarado por el shell del formulario; de él se deriva el ancho. */
  size: FormDialogSize;
  data?: TData;
  panelClass?: MatDialogConfig['panelClass'];
  disableClose?: boolean;
}

/**
 * Abre un formulario en `MatDialog` con el ancho derivado de su `FormDialogSize`.
 * Evita repartir `width` fijos por las listas y mantiene una sola tabla de
 * equivalencia tamaño → ancho compartida con el shell.
 */
export function openFormDialog<TComponent, TData = unknown, TResult = boolean>(
  dialog: MatDialog,
  component: Type<TComponent>,
  options: FormDialogOpenOptions<TData>,
): MatDialogRef<TComponent, TResult> {
  const { size, ...config } = options;

  return dialog.open<TComponent, TData, TResult>(component, {
    ...config,
    width: FORM_DIALOG_SIZES[size].width,
    maxWidth: FORM_DIALOG_MAX_WIDTH,
  });
}
