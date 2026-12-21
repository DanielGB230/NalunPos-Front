// =============================================================================
// form-dialog-sizes — @nalunpos/shared/ui
// Tabla única tamaño → { clase Tailwind, ancho } para los formularios modales.
// El shell `ui-form-dialog` usa `cardClass` y `openFormDialog` usa `width`, de
// modo que el ancho del panel MatDialog y el de la tarjeta coinciden siempre.
// Las clases son literales estáticos para que Tailwind las detecte al escanear.
// =============================================================================

export const FORM_DIALOG_SIZES = {
  md: { cardClass: 'max-w-lg', width: '512px' },
  lg: { cardClass: 'max-w-2xl', width: '672px' },
  xl: { cardClass: 'max-w-3xl', width: '768px' },
} as const;

export type FormDialogSize = keyof typeof FORM_DIALOG_SIZES;
