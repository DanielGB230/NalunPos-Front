// =============================================================================
// open-form-dialog — @nalunpos/shared/ui
// Fuente única de ancho para los formularios modales: deriva el `width` del
// diálogo a partir del `FormDialogSize` que declara el shell `ui-form-dialog`,
// de modo que las listas y shells no fijen píxeles sueltos por formulario.
// =============================================================================

import type { Type } from '@angular/core';
import type { MatDialog, MatDialogConfig, MatDialogRef } from '@angular/material/dialog';
import type { FormDialogSize } from './form-dialog.component';

/** Ancho del diálogo alineado con el `max-w-*` que aplica cada tamaño del shell. */
export const FORM_DIALOG_WIDTHS: Record<FormDialogSize, string> = {
  sm: '480px',
  md: '520px',
  lg: '680px',
  xl: '750px',
};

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
 * equivalencia tamaño → ancho.
 */
export function openFormDialog<TComponent, TData = unknown, TResult = boolean>(
  dialog: MatDialog,
  component: Type<TComponent>,
  options: FormDialogOpenOptions<TData>,
): MatDialogRef<TComponent, TResult> {
  const { size, ...config } = options;

  return dialog.open<TComponent, TData, TResult>(component, {
    ...config,
    width: FORM_DIALOG_WIDTHS[size],
    maxWidth: FORM_DIALOG_MAX_WIDTH,
  });
}
