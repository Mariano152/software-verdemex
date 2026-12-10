import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  addOneCalendarMonth,
  getDayKeyInTimeZone,
  getDocumentDaysRemaining,
  getDocumentDaysRemainingLabel,
  getDocumentDerivedStatus,
  getDocumentDerivedStatusLabel,
  getDocumentExpiryTone,
  getDocumentTimingInput,
  getMillisecondsUntilNextTimeZoneDay,
  parseDateOnly
} from './documentExpiryUtils';

// 15 de junio de 2026, 12:00 en Ciudad de México (UTC-6).
const NOW = new Date('2026-06-15T18:00:00Z');

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('parseDateOnly', () => {
  it('interpreta YYYY-MM-DD como fecha local sin hora', () => {
    const date = parseDateOnly('2026-03-05');
    expect([date.getFullYear(), date.getMonth(), date.getDate(), date.getHours()]).toEqual([2026, 2, 5, 0]);
  });

  it('null con valores vacíos o inválidos', () => {
    expect(parseDateOnly('')).toBeNull();
    expect(parseDateOnly(null)).toBeNull();
    expect(parseDateOnly('no-es-fecha')).toBeNull();
  });
});

describe('addOneCalendarMonth', () => {
  it('suma un mes calendario', () => {
    const next = addOneCalendarMonth(new Date(2026, 0, 15));
    expect([next.getFullYear(), next.getMonth(), next.getDate()]).toEqual([2026, 1, 15]);
  });
});

describe('getDayKeyInTimeZone', () => {
  it('usa el día de Ciudad de México aunque en UTC ya sea el día siguiente', () => {
    vi.setSystemTime(new Date('2026-06-16T03:00:00Z')); // 15 de junio, 21:00 en CDMX
    expect(getDayKeyInTimeZone()).toBe('2026-06-15');
  });
});

describe('getMillisecondsUntilNextTimeZoneDay', () => {
  it('cuenta hasta la medianoche de CDMX (+1 s de margen)', () => {
    expect(getMillisecondsUntilNextTimeZoneDay()).toBe(12 * 60 * 60 * 1000 + 1000);
  });
});

describe('estatus de vigencia', () => {
  it('vencido, por vencer (menos de un mes) y vigente', () => {
    expect(getDocumentExpiryTone('2026-06-14')).toBe('expired');
    expect(getDocumentExpiryTone('2026-06-15')).toBe('warning');
    expect(getDocumentExpiryTone('2026-07-14')).toBe('warning');
    expect(getDocumentExpiryTone('2026-07-15')).toBe('healthy');
  });

  it('no aplica y sin fecha', () => {
    expect(getDocumentExpiryTone('__NO_APLICA__')).toBe('not_applicable');
    expect(getDocumentExpiryTone('')).toBe('neutral');
    expect(getDocumentExpiryTone('basura')).toBe('neutral');
  });

  it('estatus derivado y etiqueta', () => {
    expect(getDocumentDerivedStatus('2026-01-01')).toBe('vencido');
    expect(getDocumentDerivedStatus('2026-06-20')).toBe('por_vencer');
    expect(getDocumentDerivedStatus('2027-01-01')).toBe('vigente');
    expect(getDocumentDerivedStatus('__NO_APLICA__')).toBe('no_aplica');
    expect(getDocumentDerivedStatus('')).toBe('');

    expect(getDocumentDerivedStatusLabel('2026-01-01')).toBe('Vencido');
    expect(getDocumentDerivedStatusLabel('2026-06-20')).toBe('Por vencer');
    expect(getDocumentDerivedStatusLabel('2027-01-01')).toBe('Vigente');
    expect(getDocumentDerivedStatusLabel('__NO_APLICA__')).toBe('No aplica');
    expect(getDocumentDerivedStatusLabel(null)).toBe('Sin vigencia');
  });

  it('getDocumentTimingInput respeta el estatus no_aplica guardado', () => {
    expect(getDocumentTimingInput('2026-01-01', 'no_aplica')).toEqual({ tone: 'not_applicable', status: 'no_aplica', label: 'No aplica' });
    expect(getDocumentTimingInput('2026-01-01', 'vigente')).toEqual({ tone: 'expired', status: 'vencido', label: 'Vencido' });
    expect(getDocumentTimingInput(null, '')).toEqual({ tone: 'neutral', status: '', label: 'Sin vigencia' });
  });
});

describe('días restantes', () => {
  it('cuenta días hacia la vigencia', () => {
    expect(getDocumentDaysRemaining('2026-06-20')).toBe(5);
    expect(getDocumentDaysRemaining('2026-06-15')).toBe(0);
    expect(getDocumentDaysRemaining('2026-06-14')).toBe(-1);
    expect(getDocumentDaysRemaining('')).toBeNull();
    expect(getDocumentDaysRemaining('__NO_APLICA__')).toBeNull();
  });

  it('texto en español con singular y plural', () => {
    expect(getDocumentDaysRemainingLabel('2026-06-14')).toBe('Venció hace 1 día');
    expect(getDocumentDaysRemainingLabel('2026-06-10')).toBe('Venció hace 5 días');
    expect(getDocumentDaysRemainingLabel('2026-06-15')).toBe('Vence hoy');
    expect(getDocumentDaysRemainingLabel('2026-06-16')).toBe('Vence en 1 día');
    expect(getDocumentDaysRemainingLabel('2026-06-25')).toBe('Vence en 10 días');
    expect(getDocumentDaysRemainingLabel('')).toBe('');
  });
});
