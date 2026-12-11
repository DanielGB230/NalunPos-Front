// =============================================================================
// Utilidades de rango de fechas — compartidas por Tenants e Inventario
// El contrato del API es [from, to): el límite inferior es inclusivo y el
// superior es EXCLUSIVO, ambos instantes UTC con offset.
// =============================================================================

/**
 * Convierte un día local (`YYYY-MM-DD`, valor de `<input type="date">`) al inicio de
 * ese día en la zona horaria local, expresado como instante UTC ISO.
 *
 * `new Date(year, month - 1, day)` interpreta los componentes como hora local; al
 * llamar a `toISOString()` se obtiene el equivalente UTC con el offset de la zona.
 * Para `createdFrom` (inclusivo) equivale a `00:00:00.000` local.
 */
export function toUtcStartOfLocalDay(localDate: string): string | undefined {
  return buildLocalMidnight(localDate, 0);
}

/**
 * Convierte un día local (`YYYY-MM-DD`) al inicio del día siguiente en la zona local,
 * expresado como instante UTC ISO.
 *
 * Para `createdTo` (EXCLUSIVO) equivale a `+1 día 00:00:00.000` local: un tenant creado
 * exactamente a esa hora queda fuera del intervalo, por lo que el día seleccionado se
 * incluye completo sin solaparse con el día siguiente.
 */
export function toUtcStartOfNextLocalDay(localDate: string): string | undefined {
  return buildLocalMidnight(localDate, 1);
}

function buildLocalMidnight(localDate: string, dayOffset: number): string | undefined {
  if (!localDate) {
    return undefined;
  }

  const [yearPart, monthPart, dayPart] = localDate.split('-');
  const year = Number(yearPart);
  const month = Number(monthPart);
  const day = Number(dayPart);

  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day) ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  ) {
    return undefined;
  }

  const localMidnight = new Date(year, month - 1, day + dayOffset, 0, 0, 0, 0);

  // Rechaza fechas imposibles (por ejemplo 2026-02-31) antes de aplicar el desplazamiento.
  const baseLocalMidnight = new Date(year, month - 1, day, 0, 0, 0, 0);
  const isSameDay =
    baseLocalMidnight.getFullYear() === year &&
    baseLocalMidnight.getMonth() === month - 1 &&
    baseLocalMidnight.getDate() === day;

  if (!isSameDay) {
    return undefined;
  }

  return localMidnight.toISOString();
}
