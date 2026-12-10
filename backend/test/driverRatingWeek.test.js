import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getDriverRatingWeekRange,
  getFirstMondayOfYear,
  getTodayDateString,
  resolveDriverRatingWeek
} from '../src/utils/driverRatingWeek.js';

const iso = (date) => date.toISOString().slice(0, 10);

test('getFirstMondayOfYear', () => {
  assert.equal(iso(getFirstMondayOfYear(2026)), '2026-01-05');
  assert.equal(iso(getFirstMondayOfYear(2024)), '2024-01-01');
});

test('getDriverRatingWeekRange: semanas 1 y 52', () => {
  assert.deepEqual(
    (({ semana_inicio, semana_fin, ratingYear, weekNumber }) => ({ semana_inicio, semana_fin, ratingYear, weekNumber }))(getDriverRatingWeekRange(2026, 1)),
    { semana_inicio: '2026-01-05', semana_fin: '2026-01-11', ratingYear: 2026, weekNumber: 1 }
  );
  const last = getDriverRatingWeekRange('2026', '52');
  assert.equal(last.semana_inicio, '2026-12-28');
  assert.equal(last.semana_fin, '2027-01-03');
});

test('getDriverRatingWeekRange lanza errores en español', () => {
  assert.throws(() => getDriverRatingWeekRange('abc', 1), /año|anio/);
  assert.throws(() => getDriverRatingWeekRange(2026, 0), /semana valida|semana válida/);
  assert.throws(() => getDriverRatingWeekRange(2026, 53), /entre la 1 y la 52/);
});

test('resolveDriverRatingWeek', () => {
  assert.equal(resolveDriverRatingWeek('2026-01-12').weekNumber, 2);
  const before = resolveDriverRatingWeek('2026-01-02');
  assert.equal(before.ratingYear, 2025);
  assert.equal(before.weekNumber, 52);
  assert.equal(before.semana_fin, '2026-01-04');
  assert.equal(resolveDriverRatingWeek('2024-12-31').weekNumber, 52);
  assert.throws(() => resolveDriverRatingWeek('31/12/2024'), /No se pudo calcular/);
  assert.throws(() => resolveDriverRatingWeek(''), /No se pudo calcular/);
});

test('getTodayDateString tiene formato YYYY-MM-DD', () => {
  assert.match(getTodayDateString(), /^\d{4}-\d{2}-\d{2}$/);
});
