import { useId } from 'react';
import { Kpi, ProgressBar } from './ForecastBits';
import { ForecastVsRealChart, TopClientsChart, WeeksChart } from './ForecastCharts';
import { gapText, money, monthName, pctLabel, weekRangeText } from './forecastUtils';

export function SummaryBanner({ period, scope }) {
  return (
    <header className='fc-report-banner'>
      <span>GRUPO VERDEMEX · COMERCIAL</span>
      <h2>Forecast · Resumen de ventas</h2>
      <p>{monthName(period.month)} {period.year} · {scope}</p>
    </header>
  );
}

/** P5: lo facturado fuera de la comparación, en una línea corta y solo si existe. */
function Extra({ amount, who }) {
  return amount > 0 ? <small className='fc-kpi__extra fc-num'>+{money(amount)} a clientes {who}</small> : null;
}

/** P5: «Falta para llegar al …» o «Superado por …», en lugar de «brecha». */
export function GapLine({ gap, goal }) {
  const g = gapText(gap, goal);
  return <small className={`fc-kpi__gap ${g.good ? 'is-good' : 'is-bad'}`}>{g.label}: <b className='fc-num'>{g.amount}</b></small>;
}

/**
 * 4) KPIs comparables: cada porcentaje compara solo clientes que tienen el dato capturado
 * (forecast o compromiso); lo facturado a los demás se muestra aparte. Una línea dice qué compara cada uno.
 */
export function SummaryKpis({ totals, completeness, week, who = 'tu', extra = null }) {
  const id = useId();
  const partial = completeness && completeness.total > 0 && completeness.captured < completeness.total;
  const weekTitle = week?.isCurrent ? 'Esta semana' : `Semana ${weekRangeText(week?.start)}`;
  return (
    <section className='fc-kpis fc-kpis--summary' aria-labelledby={id}>
      <h2 id={id} className='sr-only'>{who === 'equipo' ? 'Totales del equipo' : 'Tus números'}</h2>
      <Kpi label='Forecast del mes' value={money(totals.forecast)}
        hint={partial ? `Capturado para ${completeness.captured} de ${completeness.total} clientes.` : 'Lo que se espera vender este mes.'} />
      <article className='fc-kpi'>
        <span>Real total del alcance</span>
        <strong className='fc-num'>{money(totals.realMonth)}</strong>
        <small>Facturas publicadas sin IVA de {who === 'equipo' ? 'los vendedores vinculados mostrados' : 'tu cuenta'}, con o sin forecast.</small>
      </article>
      <article className='fc-kpi'>
        <span>Real de clientes con forecast</span>
        <strong className='fc-num'>{money(totals.realMonthComparable)}</strong>
        <small>Parte del Real total que sí tiene forecast capturado.</small>
        <Extra amount={totals.realWithoutForecast} who='sin forecast' />
      </article>
      <article className='fc-kpi fc-kpi--progress'>
        <span>% del forecast</span>
        <strong className='fc-num'>{pctLabel(totals.pctForecast)}</strong>
        <ProgressBar value={totals.pctForecast} label='Porcentaje del forecast' />
        {totals.forecast > 0 ? <GapLine gap={totals.gapForecast} goal='forecast' /> : null}
        <small>Real ÷ forecast, solo de clientes con forecast.</small>
      </article>
      <article className='fc-kpi fc-kpi--progress'>
        <span>{weekTitle}</span>
        {totals.whatIfWeek > 0 ? (
          <>
            <strong className='fc-num'>{money(totals.realWeekCommitted)} <small>/ {money(totals.whatIfWeek)}</small></strong>
            <ProgressBar value={totals.pctWeek} label='Real de la semana contra el compromiso' />
            <small>Real vs compromiso ({pctLabel(totals.pctWeek)}).</small>
          </>
        ) : (
          <>
            <strong className='fc-num'>{money(0)}</strong>
            <small>Aún sin compromiso esta semana.</small>
          </>
        )}
        <Extra amount={totals.realWeekUncommitted} who='sin compromiso' />
      </article>
      {extra}
    </section>
  );
}

/** Resumen de UN vendedor (vendedor, o admin-vendedor en «Solo lo mío»): solo sus datos. */
export function SellerSummary({ data, mine }) {
  const { period, week } = data;
  return (
    <div className='fc-summary-view'>
      <SummaryBanner period={period} scope='Solo tu información' />
      <p className='fc-scope-note'>Tus números de {monthName(period.month)} {period.year}. Solo tu información.</p>
      <SummaryKpis totals={mine.totals} completeness={mine.completeness} week={week} />
      <div className='fc-charts'>
        <ForecastVsRealChart totals={mine.totals} />
        <WeeksChart weeks={mine.weeks} />
        <TopClientsChart clients={mine.clients} />
      </div>
    </div>
  );
}
