import { useId } from 'react';
import ChartFrame from '../../components/ChartFrame/ChartFrame';
import { Kpi } from './ForecastBits';
import { ForecastVsRealChart, TopClientsChart, WeeksChart } from './ForecastCharts';
import WeeklyClientComparison from './WeeklyClientComparison';
import { executiveMetrics, gapText, isoWeekLabel, money, monthName, pctLabel, signedMoney, sortClientsByReal } from './forecastUtils';

export function SummaryBanner({ period, scope }) {
  return (
    <header className='fc-report-banner'>
      <span>GRUPO VERDEMEX · COMERCIAL</span>
      <h2>Forecast · Resumen de ventas</h2>
      <p>{monthName(period.month)} {period.year} · {scope}</p>
    </header>
  );
}

export function GapLine({ gap, goal }) {
  const g = gapText(gap, goal);
  return <small className={`fc-kpi__gap ${g.good ? 'is-good' : 'is-bad'}`}>{g.label}: <b className='fc-num'>{g.amount}</b></small>;
}

export function SummaryKpis({ totals, completeness, who = 'tu' }) {
  const id = useId();
  const partial = completeness && completeness.total > 0 && completeness.captured < completeness.total;
  const metrics = executiveMetrics(totals);
  return (
    <section className='fc-kpis fc-kpis--summary' aria-labelledby={id}>
      <h2 id={id} className='sr-only'>{who === 'equipo' ? 'Totales del equipo' : 'Tus números'}</h2>
      <Kpi label='Forecast (FCST)' value={money(totals.forecast)} hint={partial ? `Capturado para ${completeness.captured} de ${completeness.total} clientes.` : 'Lo que se espera vender este mes.'} />
      <Kpi label='Actual del mes' value={money(totals.realMonth)} hint={`Venta actual total sin IVA de ${who === 'equipo' ? 'los vendedores mostrados' : 'tu cuenta'}.`} />
      <Kpi label='What-if (compromiso)' value={money(totals.latestWhatIf)} hint='Último compromiso semanal capturado por cliente.' />
      <Kpi label='Delta (Actual − FCST)' value={signedMoney(metrics.delta)} tone={metrics.delta >= 0 ? 'positive' : 'negative'} hint='Diferencia entre la venta actual del mes y el forecast.' />
    </section>
  );
}

export function BusinessUnitReportTable({ rows = [], totals }) {
  const reportRows = rows.filter((row) => (row.unit || row.name) !== 'Sin clasificar');
  const unclassified = rows.find((row) => (row.unit || row.name) === 'Sin clasificar');
  return (
    <section className='fc-report-table' aria-labelledby='fc-unit-report-title'>
      <h3 id='fc-unit-report-title'>Indicadores por unidad de negocio</h3>
      <ChartFrame title='Indicadores por unidad de negocio' designWidth={940} fitContent>
        <div className='fc-table-wrap table-scroll' role='region' aria-label='Indicadores por unidad de negocio' tabIndex={0}>
          <table className='fc-table fc-report-data'>
            <thead><tr><th scope='col'>Unidad de negocio</th><th scope='col'>Clientes</th><th scope='col'>FCST</th><th scope='col'>Actuales</th><th scope='col'>% avance</th><th scope='col'>What-if</th><th scope='col'>What-if % del FCST</th><th scope='col'>Delta</th></tr></thead>
            <tbody>{reportRows.map((row) => {
              const unit = row.unit || row.name;
              const delta = row.actual - row.forecast;
              return <tr key={unit}><th scope='row'>{unit}</th><td>{row.clients}</td><td>{money(row.forecast)}</td><td>{money(row.actual)}</td><td>{pctLabel(row.forecast > 0 ? (row.actual / row.forecast) * 100 : null)}</td><td>{money(row.whatIf)}</td><td>{pctLabel(row.forecast > 0 ? (row.whatIf / row.forecast) * 100 : null)}</td><td className={delta >= 0 ? 'is-good' : 'is-bad'}>{signedMoney(delta)}</td></tr>;
            })}</tbody>
            <tfoot><tr><th scope='row'>Total</th><td>{totals?.clients ?? rows.reduce((sum, row) => sum + row.clients, 0)}</td><td>{money(totals?.forecast)}</td><td>{money(totals?.realMonth)}</td><td>{pctLabel(totals?.forecast > 0 ? (totals.realMonth / totals.forecast) * 100 : null)}</td><td>{money(totals?.latestWhatIf)}</td><td>{pctLabel(totals?.forecast > 0 ? (totals.latestWhatIf / totals.forecast) * 100 : null)}</td><td className={(totals?.realMonth || 0) - (totals?.forecast || 0) >= 0 ? 'is-good' : 'is-bad'}>{signedMoney((totals?.realMonth || 0) - (totals?.forecast || 0))}</td></tr></tfoot>
          </table>
        </div>
      </ChartFrame>
      {unclassified && (unclassified.forecast > 0 || unclassified.actual > 0 || unclassified.whatIf > 0) ? <p className='fc-report-warning'>Sin clasificar en Odoo: {money(unclassified.actual)} actuales · {money(unclassified.forecast)} FCST · {money(unclassified.whatIf)} What-if. Se conserva fuera de las cinco unidades para no inventar una clasificación.</p> : null}
    </section>
  );
}

export function ClientReportTable({ clients = [] }) {
  const rows = sortClientsByReal(clients);
  const totals = rows.reduce((sum, row) => ({
    forecast: sum.forecast + (Number(row.forecast) || 0), real: sum.real + (Number(row.realMonth) || 0), whatIf: sum.whatIf + (Number(row.whatIfMonth) || 0)
  }), { forecast: 0, real: 0, whatIf: 0 });
  return (
    <section className='fc-report-table' aria-labelledby='fc-client-report-title'>
      <h3 id='fc-client-report-title'>Detalle por cliente</h3>
      <ChartFrame title='Detalle por cliente' designWidth={900} fitContent>
        <div className='fc-table-wrap table-scroll' role='region' aria-label='Detalle por cliente' tabIndex={0}>
          <table className='fc-table fc-report-data fc-report-data--clients'>
            <thead><tr><th scope='col'>Cliente</th><th scope='col'>Unidad de negocio</th><th scope='col'>Vendedor</th><th scope='col'>FCST</th><th scope='col'>Actuales</th><th scope='col'>What-if</th><th scope='col'>Semana</th><th scope='col'>Cambio vs semana anterior</th><th scope='col'>Delta</th></tr></thead>
            <tbody>{rows.map((client) => {
              const delta = (Number(client.realMonth) || 0) - (Number(client.forecast) || 0);
              return <tr key={`${client.sellerUserId || 'mine'}-${client.partnerId}`}><th scope='row'>{client.name}</th><td>{client.businessUnit || 'Sin clasificar'}</td><td>{client.sellerName || '—'}</td><td>{money(client.forecast)}</td><td>{money(client.realMonth)}</td><td>{money(client.latestWhatIf)}</td><td>{isoWeekLabel(client.latestWhatIfWeek)}</td><td className={(client.whatIfChange || 0) >= 0 ? 'is-good' : 'is-bad'}>{client.hasPreviousWhatIf ? signedMoney(client.whatIfChange) : '—'}</td><td className={delta >= 0 ? 'is-good' : 'is-bad'}>{signedMoney(delta)}</td></tr>;
            })}</tbody>
            <tfoot><tr><th scope='row'>Total</th><td>—</td><td>—</td><td>{money(totals.forecast)}</td><td>{money(totals.real)}</td><td>{money(rows.reduce((sum, row) => sum + (Number(row.latestWhatIf) || 0), 0))}</td><td>—</td><td>—</td><td className={totals.real - totals.forecast >= 0 ? 'is-good' : 'is-bad'}>{signedMoney(totals.real - totals.forecast)}</td></tr></tfoot>
          </table>
        </div>
      </ChartFrame>
    </section>
  );
}

export function SellerSummary({ data, mine }) {
  const { period } = data;
  return (
    <div className='fc-summary-view'>
      <SummaryBanner period={period} scope='Solo tu información' />
      <SummaryKpis totals={mine.totals} completeness={mine.completeness} />
      <p className='fc-report-method'><b>Comparables:</b> {money(mine.totals.realMonthComparable)} reales de clientes con forecast · {pctLabel(mine.totals.pctForecast)} del forecast comparable · {money(mine.totals.realWithoutForecast)} vendido a clientes sin forecast.</p>
      <BusinessUnitReportTable rows={mine.businessUnits} totals={{ ...mine.totals, clients: mine.completeness.total }} />
      <div className='fc-charts'><ForecastVsRealChart totals={mine.totals} /><WeeksChart weeks={mine.weeks} /><TopClientsChart clients={mine.clients} /></div>
      <WeeklyClientComparison clients={mine.clients} range={data.comparisonRange} />
      <ClientReportTable clients={mine.clients} />
    </div>
  );
}
