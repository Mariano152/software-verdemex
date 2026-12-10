import { useId } from 'react';
import ChartFrame from '../../components/ChartFrame/ChartFrame';
import { Kpi } from './ForecastBits';
import { ForecastVsRealChart, TopClientsChart, WeeksChart } from './ForecastCharts';
import { executiveMetrics, gapText, money, monthName, pctLabel, signedMoney, sortClientsByReal } from './forecastUtils';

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
      <Kpi label='Actuales' value={money(totals.realMonth)} hint={`Venta real total sin IVA de ${who === 'equipo' ? 'los vendedores mostrados' : 'tu cuenta'}.`} />
      <Kpi label='What-if (compromiso)' value={money(totals.whatIfMonth)} hint='Suma de los compromisos semanales del mes.' />
      <Kpi label='Delta (Actuales − FCST)' value={signedMoney(metrics.delta)} tone={metrics.delta >= 0 ? 'positive' : 'negative'} hint='Diferencia entre venta real total y forecast.' />
    </section>
  );
}

function ClientReportTable({ clients = [] }) {
  const rows = sortClientsByReal(clients);
  const totals = rows.reduce((sum, row) => ({
    forecast: sum.forecast + (Number(row.forecast) || 0), real: sum.real + (Number(row.realMonth) || 0), whatIf: sum.whatIf + (Number(row.whatIfMonth) || 0)
  }), { forecast: 0, real: 0, whatIf: 0 });
  return (
    <section className='fc-report-table' aria-labelledby='fc-client-report-title'>
      <h3 id='fc-client-report-title'>Detalle por cliente</h3>
      <ChartFrame title='Detalle por cliente' designWidth={900} fitContent>
        <div className='fc-table-wrap table-scroll' role='region' aria-label='Detalle por cliente' tabIndex={0}>
          <table className='fc-table fc-report-data'>
            <thead><tr><th scope='col'>Cliente</th><th scope='col'>FCST</th><th scope='col'>Actuales</th><th scope='col'>% avance</th><th scope='col'>What-if</th><th scope='col'>Delta</th></tr></thead>
            <tbody>{rows.map((client) => {
              const delta = (Number(client.realMonth) || 0) - (Number(client.forecast) || 0);
              const pct = client.forecast > 0 ? (client.realMonth / client.forecast) * 100 : null;
              return <tr key={client.partnerId}><th scope='row'>{client.name}</th><td>{money(client.forecast)}</td><td>{money(client.realMonth)}</td><td>{pctLabel(pct)}</td><td>{money(client.whatIfMonth)}</td><td className={delta >= 0 ? 'is-good' : 'is-bad'}>{signedMoney(delta)}</td></tr>;
            })}</tbody>
            <tfoot><tr><th scope='row'>Total</th><td>{money(totals.forecast)}</td><td>{money(totals.real)}</td><td>{pctLabel(totals.forecast > 0 ? (totals.real / totals.forecast) * 100 : null)}</td><td>{money(totals.whatIf)}</td><td className={totals.real - totals.forecast >= 0 ? 'is-good' : 'is-bad'}>{signedMoney(totals.real - totals.forecast)}</td></tr></tfoot>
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
      <ClientReportTable clients={mine.clients} />
      <div className='fc-charts'><ForecastVsRealChart totals={mine.totals} /><WeeksChart weeks={mine.weeks} /><TopClientsChart clients={mine.clients} /></div>
    </div>
  );
}
