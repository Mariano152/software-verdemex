import { describe, expect, it } from 'vitest';
import {
  consolidatePlants, plantCategories, barScale, dateTimeLabel, dirtyEntries, executiveMetrics, formatAmountInput, incompleteLine, missingBySeller, sortSellers, filterClients, money, monthName, parseAmount, pastWeeks, pctLabel,
  progressTone, searchPool, sortClientsByCurrentReal, sortClientsByReal, sortUnassignedClients, statusText, unassignedCapturedTotal, weekLabel, isoWeekLabel, gapText, weekWithoutCommitment
} from './forecastUtils';

describe('formato', () => {
  it('reporte ejecutivo usa Actuales brutos y no el Real comparable', () => {
    expect(executiveMetrics({ forecast: 100, realMonth: 150, realMonthComparable: 60, whatIfMonth: 200 })).toEqual({
      forecast: 100, actual: 150, whatIf: 200, delta: 50, pctActual: 150, pctWhatIf: 200
    });
    expect(executiveMetrics({ forecast: 0, realMonth: 25, whatIfMonth: 10 })).toEqual({
      forecast: 0, actual: 25, whatIf: 10, delta: 25, pctActual: null, pctWhatIf: null
    });
  });
  it('money usa MXN es-MX sin decimales', () => {
    expect(money(1234567.8)).toMatch(/1,234,568/);
    expect(money('x')).toMatch(/0/);
  });
  it('pctLabel', () => {
    expect(pctLabel(null)).toBe('—');
    expect(pctLabel(87.5)).toBe('87.5%');
  });
  it('monthName en español con mayúscula', () => {
    expect(monthName(12)).toBe('Diciembre');
  });
  it('weekLabel cruza meses', () => {
    expect(weekLabel('2026-12-07')).toBe('7 – 13 dic');
    expect(weekLabel('2026-11-30')).toMatch(/^30 nov – 6 dic$/);
  });
  it('isoWeekLabel muestra la semana ISO', () => {
    expect(isoWeekLabel('2026-11-23')).toBe('S48');
    expect(isoWeekLabel('2026-12-28')).toBe('S53');
    expect(isoWeekLabel(null)).toBe('—');
  });
  it('dateTimeLabel en hora de México', () => {
    expect(dateTimeLabel('2026-12-10T20:30:00Z')).toBe('10 dic, 2:30 p. m.');
    expect(dateTimeLabel('2026-12-10T16:06:00Z')).toBe('10 dic, 10:06 a. m.');
    expect(dateTimeLabel('nope')).toBe('');
  });
});

describe('estado y avance', () => {
  it('progressTone', () => {
    expect(progressTone(null)).toBe('none');
    expect(progressTone(30)).toBe('low');
    expect(progressTone(70)).toBe('mid');
    expect(progressTone(95)).toBe('good');
  });
  it('statusText', () => {
    expect(statusText({ state: 'open' })).toBe('Abierto');
    expect(statusText({ state: 'closed' })).toBe('Cerrado');
    expect(statusText({ state: 'unlocked', until: null })).toMatch(/hasta que un administrador/);
    expect(statusText({ state: 'unlocked', until: '2026-12-10T16:06:00Z' })).toBe('Abierto para ti hasta 10 dic, 10:06 a. m.');
    expect(statusText({ state: 'open' }, { kind: 'week' })).toBe('Semana en curso · cierra el domingo 23:59');
    expect(statusText({ state: 'closed', reason: 'ended' })).toBe('Cerrado: el mes terminó');
  });
});

describe('filtros', () => {
  const clients = [
    { partnerId: 1, name: 'Agroindustrias del Bajío', linked: true, hasForecast: true },
    { partnerId: 2, name: 'Minera Sierra', linked: true, hasForecast: false },
    { partnerId: 3, name: 'Cementos', linked: true, hasForecast: false }
  ];
  it('filterClients por faltantes, capturados y búsqueda sin acentos', () => {
    expect(filterClients(clients, { filter: 'missing' }).map((c) => c.partnerId)).toEqual([2, 3]);
    expect(filterClients(clients, { filter: 'done' }).map((c) => c.partnerId)).toEqual([1]);
    expect(filterClients(clients, { search: 'bajio' }).map((c) => c.partnerId)).toEqual([1]);
  });
  it('searchPool limita lo que se pinta', () => {
    const pool = Array.from({ length: 50 }, (_, i) => ({ partnerId: i, name: `Cliente ${i}` }));
    expect(searchPool(pool, '', 30)).toMatchObject({ total: 50, hidden: 20 });
    expect(searchPool(pool, 'cliente 4', 30).total).toBe(11);
  });
});

describe('capturas', () => {
  it('parseAmount', () => {
    expect(parseAmount('')).toBeNull();
    expect(parseAmount('$ 12,500.50')).toBe(12500.5);
    expect(parseAmount('0')).toBe(0);
    expect(Number.isNaN(parseAmount('-5'))).toBe(true);
    expect(Number.isNaN(parseAmount('1.234'))).toBe(true);
    expect(Number.isNaN(parseAmount('abc'))).toBe(true);
  });
  it('dirtyEntries solo envía cambios válidos', () => {
    const clients = [
      { partnerId: 1, forecast: 100, hasForecast: true },
      { partnerId: 2, forecast: 0, hasForecast: false }
    ];
    const result = dirtyEntries({ 1: '100', 2: '0', 3: '', 4: 'x', 5: '250' }, clients);
    expect(result.entries).toEqual([{ partnerId: 2, amount: 0 }, { partnerId: 5, amount: 250 }]);
    expect(result.invalid).toEqual([4]);
  });
});

describe('gráficas y reaperturas', () => {
  it('barScale relativo al máximo', () => {
    const scale = barScale([{ forecast: 200, realMonth: 50 }, { forecast: 100 }]);
    expect(scale(200)).toBe(100);
    expect(scale(50)).toBe(25);
    expect(barScale([])(10)).toBe(0);
  });
  it('pastWeeks', () => {
    expect(pastWeeks('2026-12-07', 2)).toEqual(['2026-11-30', '2026-11-23']);
    expect(pastWeeks('', 2)).toEqual([]);
  });
});

describe('formato de montos y equipo', () => {
  it('formatAmountInput usa separadores es-MX', () => {
    expect(formatAmountInput(1185000)).toBe('1,185,000');
    expect(formatAmountInput(1234.5)).toBe('1,234.5');
    expect(formatAmountInput('')).toBe('');
  });
  it('el texto formateado se vuelve a leer igual', () => {
    expect(dirtyEntries({ 1: formatAmountInput(1185000) }, [{ partnerId: 1, forecast: 1185000, hasForecast: true }]).entries).toEqual([]);
  });
  const sellers = [
    { sellerUserId: 1, name: 'Ana', completeness: { captured: 7, total: 9 }, missingCount: 2, totals: { gapForecast: -100, realMonth: 1000 } },
    { sellerUserId: 2, name: 'Carlos', completeness: { captured: 5, total: 5 }, missingCount: 0, totals: { gapForecast: -500, realMonth: 0 } },
    { sellerUserId: 3, name: 'Jorge', completeness: { captured: 0, total: 4 }, missingCount: 4, totals: { gapForecast: 50, realMonth: 500 } }
  ];
  it('sortSellers: mayor Real por defecto, menos completos, brecha y nombre', () => {
    expect(sortSellers(sellers).map((s) => s.name)).toEqual(['Ana', 'Jorge', 'Carlos']);
    expect(sortSellers(sellers, 'completeness').map((s) => s.name)).toEqual(['Jorge', 'Ana', 'Carlos']);
    expect(sortSellers(sellers, 'gap').map((s) => s.name)).toEqual(['Carlos', 'Ana', 'Jorge']);
    expect(sortSellers(sellers, 'name').map((s) => s.name)).toEqual(['Ana', 'Carlos', 'Jorge']);
    expect(sellers[0].name).toBe('Ana');
  });
  it('ordena clientes por Real y sin asignación por forecast capturado', () => {
    const clients = [{ name: 'Cero', realMonth: 0, forecast: 20 }, { name: 'Mayor', realMonth: 900 }, { name: 'Medio', realMonth: 100 }];
    expect(sortClientsByReal(clients).map((c) => c.name)).toEqual(['Mayor', 'Medio', 'Cero']);
    const current = [
      { partnerId: 1, name: 'Mes', realMonth: 900, realWeek: 0 },
      { partnerId: 2, name: 'Semana', realMonth: 100, realWeek: 500 },
      { partnerId: 3, name: 'Sin venta', realMonth: 0, realWeek: 0 }
    ];
    expect(sortClientsByCurrentReal(current, 'forecast').map((c) => c.name)).toEqual(['Mes', 'Semana', 'Sin venta']);
    expect(sortClientsByCurrentReal(current, 'whatif').map((c) => c.name)).toEqual(['Semana', 'Mes', 'Sin venta']);
    const pool = [
      { name: 'Nada', capturedBy: [] },
      { name: 'Dos capturas', capturedBy: [{ amount: 300 }, { amount: 200 }] },
      { name: 'Una captura', capturedBy: [{ amount: 100 }] }
    ];
    expect(unassignedCapturedTotal(pool[1])).toBe(500);
    expect(sortUnassignedClients(pool).map((c) => c.name)).toEqual(['Dos capturas', 'Una captura', 'Nada']);
  });
  it('missingBySeller e incompleteLine', () => {
    expect(missingBySeller(sellers)).toEqual([{ sellerUserId: 3, name: 'Jorge', missing: 4 }, { sellerUserId: 1, name: 'Ana', missing: 2 }]);
    expect(incompleteLine(sellers)).toBe('2 de 3 vendedores sin completar');
    expect(incompleteLine([sellers[1]])).toBeNull();
  });
  it('pastWeeks ofrece 12 semanas por defecto', () => {
    expect(pastWeeks('2026-12-07')).toHaveLength(12);
  });
});

describe('dayLabel', () => {
  it('formatea una fecha ISO corta en es-MX', async () => {
    const { dayLabel } = await import('./forecastUtils');
    expect(dayLabel('2026-12-01')).toMatch(/^1 dic\.? 2026$/);
    expect(dayLabel('')).toBe('');
  });
});

describe('ronda 2 (R3, R5, X2, H1)', () => {
  it('R3: isClientMissing coincide con el conteo del backend', async () => {
    const { isClientMissing, countsForProgress, filterClients } = await import('./forecastUtils');
    const poolOnlyWhatIf = { partnerId: 1, linked: false, hasForecast: false, hasWhatIfWeek: true };
    const poolNothing = { partnerId: 2, linked: false, hasForecast: false, hasWhatIfWeek: false, whatIfMonth: 0 };
    const linked = { partnerId: 3, linked: true, hasForecast: false, hasWhatIfWeek: false };
    expect(countsForProgress(poolOnlyWhatIf)).toBe(true);
    expect(isClientMissing(poolOnlyWhatIf, 'hasForecast')).toBe(true);
    expect(isClientMissing(poolOnlyWhatIf, 'hasWhatIfWeek')).toBe(false);
    expect(isClientMissing(poolNothing, 'hasForecast')).toBe(false);
    expect(isClientMissing(linked, 'hasForecast')).toBe(true);
    expect(filterClients([poolOnlyWhatIf, poolNothing, linked], { filter: 'missing' }).map((c) => c.partnerId)).toEqual([1, 3]);
  });
  it('R5: borrar un monto guardado vuelve al valor guardado y no cuenta como cambio', async () => {
    const { settleDraft, dirtyEntries } = await import('./forecastUtils');
    const clients = [{ partnerId: 1, forecast: 100, hasForecast: true }];
    const drafts = { 1: '', 2: '50' };
    expect(dirtyEntries(drafts, clients).entries).toEqual([{ partnerId: 2, amount: 50 }]);
    expect(settleDraft(drafts, 1)).toEqual({ 2: '50' });
    expect(settleDraft(drafts, 2)).toBe(drafts);
    expect(settleDraft({ 3: 'abc' }, 3)).toEqual({ 3: 'abc' }); // inválido: se queda para mostrar el error
  });
  it('X2: weekRangeText', async () => {
    const { weekRangeText } = await import('./forecastUtils');
    expect(weekRangeText('2026-11-30')).toBe('del 30 nov al 6 dic');
  });
  it('H1: semanas del mes + la actual, y ventana de meses', async () => {
    const { weekOptionsFor, periodAllowed } = await import('./forecastUtils');
    expect(weekOptionsFor('2026-12-07', ['2026-12-07', '2026-12-14'])).toEqual(['2026-12-07']);
    expect(weekOptionsFor('2026-12-07', ['2026-11-02', '2026-11-09', '2026-11-16', '2026-11-23', '2026-11-30'])).toEqual(['2026-12-07', '2026-11-30', '2026-11-23', '2026-11-16', '2026-11-09', '2026-11-02']);
    expect(weekOptionsFor('2026-12-07', ['2024-12-02'])).toEqual(['2026-12-07']);
    expect(periodAllowed(2027, 1, '2026-12-09')).toBe(true);
    expect(periodAllowed(2027, 2, '2026-12-09')).toBe(false);
    expect(periodAllowed(2024, 12, '2026-12-09')).toBe(true);
    expect(periodAllowed(2024, 11, '2026-12-09')).toBe(false);
  });
});

describe('ronda final (G4, K2, K5)', () => {
  it('K2: vendedores sin clientes no cuentan como pendientes', async () => {
    const { incompleteLine } = await import('./forecastUtils');
    const s = [
      { completeness: { total: 4 }, missingCount: 2 },
      { completeness: { total: 0 }, missingCount: 0 },
      { completeness: { total: 3 }, missingCount: 0 }
    ];
    expect(incompleteLine(s)).toBe('1 de 2 vendedores sin completar');
    expect(incompleteLine([s[1]])).toBeNull();
  });
  it('G4: al salir del campo la cantidad queda con separadores; la vista previa también', async () => {
    const { settleDraft, amountPreview, dirtyEntries } = await import('./forecastUtils');
    expect(settleDraft({ 1: '1500000' }, 1)).toEqual({ 1: '1,500,000' });
    expect(settleDraft({ 1: 'abc' }, 1)).toEqual({ 1: 'abc' });
    expect(amountPreview('1500000.5')).toBe('= $1,500,000.5 MXN');
    expect(amountPreview('x')).toBe('');
    expect(dirtyEntries({ 1: '1,500,000' }, []).entries).toEqual([{ partnerId: 1, amount: 1500000 }]);
  });
  it('K5: signedMoney usa el signo menos tipográfico', async () => {
    const { signedMoney } = await import('./forecastUtils');
    expect(signedMoney(-1791044)).toMatch(/^−\$1,791,044$/);
    expect(signedMoney(1000)).toMatch(/^\+\$1,000$/);
  });
});

describe('ronda dueño (4)', () => {
  it('pctLabel limita a >999%', async () => {
    const { pctLabel } = await import('./forecastUtils');
    expect(pctLabel(45814.7)).toBe('>999%');
    expect(pctLabel(999)).toBe('999%');
    expect(pctLabel(Number.NaN)).toBe('—');
  });
});

describe('ronda dueño (1, 2): pestañas y alcance por cuenta', () => {
  it('admin sin vínculo (cuenta principal): solo Resumen, del equipo', async () => {
    const { forecastTabs, pickTab, summaryShowsTeam } = await import('./forecastUtils');
    const tabs = forecastTabs({ isSeller: false, canViewQuantities: true });
    expect(tabs).toEqual(['resumen', 'cantidades']);
    expect(pickTab(tabs, 'registrar')).toBe('resumen');
    expect(summaryShowsTeam({ canViewTeam: true, isSeller: false })).toBe(true);
  });
  it('admin con vínculo: abre Registrar; Resumen con Equipo por omisión o Solo lo mío', async () => {
    const { forecastTabs, pickTab, summaryShowsTeam } = await import('./forecastUtils');
    const tabs = forecastTabs({ isSeller: true });
    expect(pickTab(tabs, null)).toBe('registrar');
    expect(pickTab(tabs, 'resumen')).toBe('resumen');
    expect(summaryShowsTeam({ canViewTeam: true, isSeller: true })).toBe(true);
    expect(summaryShowsTeam({ canViewTeam: true, isSeller: true, scope: 'mio' })).toBe(false);
  });
  it('vendedor: Registrar por omisión; su Resumen nunca es del equipo', async () => {
    const { forecastTabs, pickTab, summaryShowsTeam } = await import('./forecastUtils');
    expect(pickTab(forecastTabs({ isSeller: true }), 'otra')).toBe('registrar');
    expect(summaryShowsTeam({ canViewTeam: false, isSeller: true, scope: 'equipo' })).toBe(false);
  });
  it('sesión cambiada en otra pestaña: los datos son de otra cuenta', async () => {
    const { sessionChangedFor } = await import('./forecastUtils');
    expect(sessionChangedFor(5, 7)).toBe(true);
    expect(sessionChangedFor(7, '7')).toBe(false);
    expect(sessionChangedFor(7, undefined)).toBe(false);
  });
  it('dos vendedores con el mismo cliente sin asignación: la lista de cada uno solo tiene lo suyo', async () => {
    const { dirtyEntries } = await import('./forecastUtils');
    // Lo que cada pantalla envía depende solo de sus propios borradores (estado por cuenta, sin llaves compartidas).
    expect(dirtyEntries({ 99: '100' }, [])).toEqual({ entries: [{ partnerId: 99, amount: 100 }], invalid: [] });
    expect(dirtyEntries({ 99: '300' }, [{ partnerId: 99, forecast: 100, hasForecast: false }]).entries).toEqual([{ partnerId: 99, amount: 300 }]);
  });
});

describe('pulido final (P5/P6)', () => {
  it('gapText dice «Falta» o «Superado por» con monto positivo, sin «brecha»', () => {
    expect(gapText(-254363, 'compromiso')).toMatchObject({ label: 'Falta para llegar al compromiso', good: false });
    expect(gapText(-254363).amount).toMatch(/254,363/);
    expect(gapText(-254363).amount).not.toMatch(/-|−/);
    expect(gapText(1000)).toMatchObject({ label: 'Superado por', good: true });
    expect(gapText(0).good).toBe(true);
  });
  it('weekWithoutCommitment: solo semanas sin what-if', () => {
    expect(weekWithoutCommitment({ whatIf: 0, real: 0 })).toBe(true);
    expect(weekWithoutCommitment({ whatIf: 0, real: 500 })).toBe(true);
    expect(weekWithoutCommitment({ whatIf: 10, real: 0 })).toBe(false);
  });
});

it('separa plantas y unidades sin duplicar la meta general ni el forecast', () => {
  const base = { plantCode: 'A', uomCode: 'm3', productKey: '1', target: 200, forecast: 100 };
  const rows = [base, { ...base, productKey: '2', target: 50, forecast: 20 },
    { ...base, plantCode: 'B', target: null }, { ...base, uomCode: 'kg', target: 0 }];
  expect(consolidatePlants(rows)).toMatchObject([
    { target: 250, forecast: 120 }, { target: null, forecast: 100 }, { target: 0, forecast: 100 }
  ]);
  expect(consolidatePlants([...rows, { ...base, productKey: null, target: 300, forecast: 120 }])[0])
    .toMatchObject({ target: 300, forecast: 120 });
});

it('agrupa productos por categoría y distingue metas faltantes de cero', () => {
  expect(plantCategories([
    { category: 'A', forecast: 100, target: 200 },
    { category: 'A', forecast: 50, target: null },
    { category: 'B', forecast: 1, target: 0 },
    { category: 'C', forecast: 0, target: null }
  ])).toMatchObject([
    { name: 'A', forecast: 150, target: 200, missing: 1 },
    { name: 'B', forecast: 1, target: 0, missing: 0 },
    { name: 'C', forecast: 0, target: null, missing: 1 }
  ]);
});
