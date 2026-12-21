// =============================================================================
// FormDialogComponent — @nalunpos/shared/ui
// Shell presentacional compartido para formularios modales con estética
// Glassmorphism Enterprise. El <form> y su submit viven solo aquí.
// Template: Tailwind CSS únicamente — sin SCSS, sin styleUrls.
// =============================================================================

import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

export type FormDialogSize = 'sm' | 'md' | 'lg' | 'xl';

let nextFormDialogId = 0;

const SIZE_CLASSES: Record<FormDialogSize, string> = {
  sm: 'max-w-md',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
  xl: 'max-w-3xl',
};

@Component({
  selector: 'ui-form-dialog',
  standalone: true,
  imports: [],
  templateUrl: './form-dialog.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FormDialogComponent {
  /** Texto del badge principal del header. */
  public readonly badge = input('');

  /** Primera parte del título, en color de marca. */
  public readonly tituloInicio = input.required<string>();

  /** Segunda parte del título, con degradado. */
  public readonly tituloAcento = input.required<string>();

  /** Texto descriptivo bajo el título. */
  public readonly subtitulo = input('');

  /** Etiqueta del botón de envío. */
  public readonly etiquetaGuardar = input('Guardar');

  /** Estado de guardado: deshabilita acciones y muestra el spinner. */
  public readonly guardando = input(false);

  /** Deshabilita únicamente el envío cuando el formulario no tiene nada que guardar. */
  public readonly deshabilitado = input(false);

  /** Ancho máximo del diálogo. `md` replica las dimensiones de Categorías. */
  public readonly size = input<FormDialogSize>('md');

  /** Emitido al pulsar el botón de cerrar o Cancelar. */
  public readonly cerrar = output<void>();

  /** Emitido al enviar el formulario con el evento ya neutralizado. */
  public readonly guardar = output<void>();

  protected readonly titleId = `ui-form-dialog-title-${++nextFormDialogId}`;

  protected readonly containerClass = computed(
    () =>
      `relative flex flex-col w-full ${SIZE_CLASSES[this.size()]} max-h-[90vh] bg-white/88 backdrop-blur-2xl border border-white/90 rounded-3xl p-6 sm:p-8 shadow-[0_25px_65px_rgba(172,160,231,0.18)] overflow-hidden text-brand-dark mx-auto`,
  );

  /** Neutraliza el submit nativo y delega en el consumidor. */
  protected onSubmit(event: SubmitEvent): void {
    event.preventDefault();
    if (this.guardando() || this.deshabilitado()) return;
    this.guardar.emit();
  }
}
