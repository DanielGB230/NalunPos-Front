import { describe, expect, it } from 'vitest';
import { toUtcStartOfLocalDay, toUtcStartOfNextLocalDay } from './utc-date-range.util';

describe('utc-date-range util', () => {
  it('convierte el dia local al inicio de ese dia expresado en UTC', () => {
    expect(toUtcStartOfLocalDay('2026-05-10')).toBe(
      new Date(2026, 4, 10, 0, 0, 0, 0).toISOString(),
    );
  });

  it('convierte createdTo al inicio del dia siguiente local (limite exclusivo)', () => {
    expect(toUtcStartOfNextLocalDay('2026-05-10')).toBe(
      new Date(2026, 4, 11, 0, 0, 0, 0).toISOString(),
    );
  });

  it('devuelve undefined para una fecha vacia o invalida', () => {
    expect(toUtcStartOfLocalDay('')).toBeUndefined();
    expect(toUtcStartOfLocalDay('no-es-fecha')).toBeUndefined();
    expect(toUtcStartOfLocalDay('2026-02-31')).toBeUndefined();
    expect(toUtcStartOfNextLocalDay('')).toBeUndefined();
    expect(toUtcStartOfNextLocalDay('2026-13-01')).toBeUndefined();
    expect(toUtcStartOfNextLocalDay('2026-02-31')).toBeUndefined();
  });
});
