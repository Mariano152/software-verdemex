import { describe, expect, it } from 'vitest';
import {
  buildWeekOptions,
  formatWeekRangeLabel,
  getFirstMondayOfYear,
  getWeekRange,
  resolveWeekFromDate
} from './driverRatingWeeks';

const iso = (date) => date.toISOString().slice(0, 10);

describe('getFirstMondayOfYear', () => {
  it('encuentra el primer lunes del año', () => {
    expect(iso(getFirstMondayOfYear(2026))).toBe('2026-01-05'); // 1 de enero = jueves
    expect(iso(getFirstMondayOfYear(2024))).toBe('2024-01-01'); // 1 de enero = lunes
    expect(iso(getFirstMondayOfYear(2025))).toBe('2025-01-06'); // 1 de enero = miércoles
  });
});

describe('getWeekRange', () => {
  it('semana 1 va de lunes a domingo', () => {
    const range = getWeekRange(2026, 1);
    expect(range.semana_inicio).toBe('2026-01-05');
    expect(range.semana_fin).toBe('2026-01-11');
    expect(range.ratingYear).toBe(2026);
    expect(range.weekNumber).toBe(1);
  });

  it('la semana 52 termina un día antes del primer lunes del año siguiente', () => {
    expect(getWeekRange(2026, 52)).toMatchObject({ semana_inicio: '2026-12-28', semana_fin: '2027-01-03' });
    expect(getWeekRange(2024, 52)).toMatchObject({ semana_inicio: '2024-12-23', semana_fin: '2025-01-05' });
  });

  it('acepta texto numérico', () => {
    expect(getWeekRange('2026', '10').semana_inicio).toBe('2026-03-09');
  });

  it('devuelve null con valores inválidos', () => {
    expect(getWeekRange(2026, 0)).toBeNull();
    expect(getWeekRange(2026, 53)).toBeNull();
    expect(getWeekRange('abc', 1)).toBeNull();
    expect(getWeekRange(2026, 'x')).toBeNull();
  });
});

describe('resolveWeekFromDate', () => {
  it('ubica una fecha en su semana', () => {
    expect(resolveWeekFromDate('2026-01-05')).toMatchObject({ ratingYear: 2026, weekNumber: 1 });
    expect(resolveWeekFromDate('2026-01-11')).toMatchObject({ ratingYear: 2026, weekNumber: 1 });
    expect(resolveWeekFromDate('2026-01-12')).toMatchObject({ ratingYear: 2026, weekNumber: 2 });
  });

  it('los días antes del primer lunes pertenecen a la semana 52 del año anterior', () => {
    expect(resolveWeekFromDate('2026-01-02')).toMatchObject({
      ratingYear: 2025, weekNumber: 52, semana_inicio: '2025-12-29', semana_fin: '2026-01-04'
    });
  });

  it('una semana 53 se integra a la 52', () => {
    expect(resolveWeekFromDate('2024-12-31')).toMatchObject({ ratingYear: 2024, weekNumber: 52 });
  });

  it('null con fechas inválidas', () => {
    expect(resolveWeekFromDate('')).toBeNull();
    expect(resolveWeekFromDate('05/01/2026')).toBeNull();
    expect(resolveWeekFromDate(null)).toBeNull();
  });
});

describe('buildWeekOptions / formatWeekRangeLabel', () => {
  it('genera 52 opciones con rango', () => {
    const options = buildWeekOptions(2026);
    expect(options).toHaveLength(52);
    expect(options[0].value).toBe('1');
    expect(options[0].label).toMatch(/^Semana 1 \| .+ - .+$/);
    expect(options[51].range.semana_fin).toBe('2027-01-03');
  });

  it('etiqueta de rango o guion si falta una fecha', () => {
    expect(formatWeekRangeLabel('2026-01-05', '2026-01-11')).toMatch(/5.*-.*11/);
    expect(formatWeekRangeLabel('', '2026-01-11')).toBe('-');
  });
});
