import { LuChartBar } from 'react-icons/lu';
import ChartFrame from '../../components/ChartFrame/ChartFrame';
import { barScale, money, pctLabel, weekLabel, weekWithoutCommitment } from './forecastUtils';

/**
 * Gráficas del Resumen. Barras horizontales en HTML/CSS dentro de ChartFrame (en móvil se ve la gráfica
 * completa y se puede ampliar). Cada serie tiene color, textura propia (sólida, rayada, con contorno) y su
 * nombre junto a la cantidad, así no depende solo del color.
 */
const SERIES = {
  forecast: { label: 'Forecast', className: 'is-forecast' },
  whatIf: { label: 'What-if', className: 'is-whatif' },
  real: { label: 'Real', className: 'is-real' }
};

function ChartCard({ id, title, help, legend, legendWide = false, children, empty }) {
  return (
    <section className='fc-card fc-chart' aria-labelledby={id}>
      <header className='fc-chart__head'>
        <h3 id={id}>{title}</h3>
        <p className='fc-help'>{help}</p>
        {legend && !empty ? (
          <ul className={`fc-legend ${legendWide ? 'fc-only-wide' : ''}`} aria-label='Leyenda'>
            {legend.map((key) => <li key={key}><i className={SERIES[key].className} aria-hidden='true' />{SERIES[key].label}</li>)}
          </ul>
        ) : null}
      </header>
      {empty ? (
        <div className='fc-chart__empty'><LuChartBar aria-hidden='true' /><p>{empty}</p></div>
      ) : children}
    </section>
  );
}

/** Grupo de barras horizontales con nombre de serie y cantidad (texto real, legible por lectores). */
function BarGroup({ values, scale }) {
  return (
    <div className='fc-bars__group'>
      {values.map(({ key, value, note }) => (
        <div className='fc-bars__line' key={key}>
          <i className={SERIES[key].className} style={{ width: `${scale(value)}%` }} />
          <small className='fc-num'><span className='fc-bars__label'>{SERIES[key].label}</span> {money(value)}{note ? ` · ${note}` : ''}</small>
        </div>
      ))}
    </div>
  );
}

/** a) Vendedor: forecast vs real del mes (gráfica de bala: barra de meta y avance). */
export function ForecastVsRealChart({ totals }) {
  const forecast = Number(totals.forecast) || 0;
  const real = Number(totals.realMonthComparable) || 0;
  const max = Math.max(forecast, real, 1);
  const pct = (value) => `${Math.min(100, (value / max) * 100)}%`;
  return (
    <ChartCard id='fc-ch-bullet' title='Forecast vs real del mes'
      help='La barra clara es tu forecast; la verde, lo facturado a esos mismos clientes.'
      empty={forecast <= 0 ? 'Todavía no capturas forecast este mes. Cuando lo hagas, aquí verás tu avance.' : null}>
      <ChartFrame title='Forecast vs real del mes' designWidth={380}>
        <div className='fc-bullet' role='img' aria-label={`Forecast ${money(forecast)}, real ${money(real)}, ${pctLabel(totals.pctForecast)} del forecast`}>
          <div className='fc-bullet__track'>
            <span className='fc-bullet__target' style={{ width: pct(forecast) }} />
            <span className='fc-bullet__real is-real' style={{ width: pct(real) }} />
          </div>
          <div className='fc-bullet__labels fc-num'>
            <span><b>Real</b> {money(real)}</span>
            <span><b>{pctLabel(totals.pctForecast)}</b> del forecast</span>
            <span><b>Forecast</b> {money(forecast)}</span>
          </div>
        </div>
      </ChartFrame>
    </ChartCard>
  );
}

/** b) Vendedor: clientes principales, forecast vs what-if vs real (barras agrupadas horizontales). */
export function TopClientsChart({ clients = [], limit = 8 }) {
  const top = [...clients]
    .filter((c) => c.forecast > 0 || c.realMonth > 0 || c.whatIfMonth > 0)
    .sort((a, b) => Math.max(b.forecast, b.realMonth) - Math.max(a.forecast, a.realMonth))
    .slice(0, limit);
  const scale = barScale(top.map((c) => ({ forecast: c.forecast, whatIf: c.whatIfMonth, real: c.realMonth })), ['forecast', 'whatIf', 'real']);
  return (
    <ChartCard id='fc-ch-clients' title={top.length ? `Tus ${top.length} clientes principales` : 'Tus clientes principales'}
      help='Por cliente: lo que esperas vender (forecast), lo que te comprometiste (what-if) y lo facturado.'
      legend={['forecast', 'whatIf', 'real']}
      empty={top.length ? null : 'Aún no hay forecast ni facturas de tus clientes este mes.'}>
      <ChartFrame title='Clientes principales' designWidth={460}>
        <div className='fc-bars' role='img' aria-label={top.map((c) => `${c.name}: forecast ${money(c.forecast)}, what-if ${money(c.whatIfMonth)}, real ${money(c.realMonth)}`).join('. ')}>
          {top.map((c) => (
            <div className='fc-bars__row' key={c.partnerId}>
              <span className='fc-bars__name'>{c.name}</span>
              <BarGroup scale={scale} values={[
                { key: 'forecast', value: c.forecast }, { key: 'whatIf', value: c.whatIfMonth }, { key: 'real', value: c.realMonth }
              ]} />
            </div>
          ))}
        </div>
      </ChartFrame>
    </ChartCard>
  );
}

/** c) Semanas del mes: what-if vs real (de los clientes con compromiso esa semana). P6: semanas sin
 * compromiso se muestran atenuadas («Aún sin compromiso») en lugar de barras en $0. */
export function WeeksChart({ weeks = [], scope = 'tu' }) {
  const hasData = weeks.some((w) => w.whatIf > 0 || w.real > 0);
  const scale = barScale(weeks.map((w) => ({ whatIf: w.whatIf, real: w.realCommitted })), ['whatIf', 'real']);
  const describe = (w) => (weekWithoutCommitment(w)
    ? `Semana ${weekLabel(w.weekStart)}: aún sin compromiso${w.real > 0 ? `, ${money(w.real)} facturado a otros clientes` : ''}`
    : `Semana ${weekLabel(w.weekStart)}: what-if ${money(w.whatIf)}, real ${money(w.realCommitted)}`);
  return (
    <ChartCard id={`fc-ch-weeks-${scope}`} title='Semana por semana: compromiso vs real'
      help={`What-if comprometido ${scope === 'equipo' ? 'por el equipo' : 'por ti'} y lo facturado a esos mismos clientes cada semana.`}
      legend={['whatIf', 'real']}
      empty={hasData ? null : 'Todavía no hay compromisos (what-if) en las semanas de este mes.'}>
      <ChartFrame title='Semana por semana' designWidth={420}>
        <div className='fc-bars' role='img' aria-label={weeks.map(describe).join('. ')}>
          {weeks.map((w) => (weekWithoutCommitment(w) ? (
            <div className='fc-bars__row fc-week-empty' key={w.weekStart}>
              <span className='fc-bars__name'>{weekLabel(w.weekStart)}</span>
              <small>Aún sin compromiso{w.real > 0 ? ` · ${money(w.real)} a otros clientes` : ''}</small>
            </div>
          ) : (
            <div className='fc-bars__row' key={w.weekStart}>
              <span className='fc-bars__name'>{weekLabel(w.weekStart)}</span>
              <BarGroup scale={scale} values={[
                { key: 'whatIf', value: w.whatIf },
                { key: 'real', value: w.realCommitted, note: w.real > w.realCommitted ? `+${money(w.real - w.realCommitted)} a otros clientes` : null }
              ]} />
            </div>
          )))}
        </div>
      </ChartFrame>
    </ChartCard>
  );
}

/** Equipo a) por vendedor. Móvil (<640px): tarjetas en orden con UNA barra clara (real vs forecast) y textos
 * legibles; desde 640px: barras agrupadas forecast / what-if / real. Mismo orden recibido (menos completos primero). */
export function SellersChart({ sellers = [] }) {
  const scale = barScale(sellers.map((s) => ({ forecast: s.totals.forecast, whatIf: s.totals.whatIfMonth, real: s.totals.realMonthComparable })), ['forecast', 'whatIf', 'real']);
  const hasData = sellers.some((s) => s.totals.forecast > 0 || s.totals.realMonth > 0 || s.totals.whatIfMonth > 0);
  return (
    <ChartCard id='fc-ch-sellers' title='Por vendedor: forecast, what-if y real'
      help='Real = facturado a los clientes con forecast de cada vendedor. Ordenado de menos a más completo.'
      legend={['forecast', 'whatIf', 'real']} legendWide
      empty={hasData ? null : 'Ningún vendedor ha capturado ni facturado este mes.'}>
      <ol className='fc-rank fc-only-narrow'>
        {sellers.map((s) => {
          const t = s.totals;
          const has = Number(t.forecast) > 0;
          return (
            <li key={s.sellerUserId} className='fc-rank__item'>
              <div className='fc-rank__top'>
                <strong>{s.name}</strong>
                <b className='fc-num'>{has ? pctLabel(t.pctForecast) : 'Sin forecast'}</b>
              </div>
              <span className='fc-rank__track' role='img' aria-label={has ? `${s.name}: real ${money(t.realMonthComparable)} de ${money(t.forecast)} de forecast` : `${s.name}: sin forecast`}>
                <i className='is-real' style={{ width: `${has ? Math.min(100, (t.realMonthComparable / t.forecast) * 100) : 0}%` }} />
              </span>
              <p className='fc-rank__nums fc-num'>
                <span>{has ? <>Real <b>{money(t.realMonthComparable)}</b> de <b>{money(t.forecast)}</b></> : <>Real {money(t.realMonth)}</>}</span>
                <span>What-if {money(t.whatIfMonth)}</span>
              </p>
            </li>
          );
        })}
      </ol>
      <div className='fc-only-wide'>
        <ChartFrame title='Por vendedor' designWidth={460}>
          <div className='fc-bars' role='img' aria-label={sellers.map((s) => `${s.name}: forecast ${money(s.totals.forecast)}, what-if ${money(s.totals.whatIfMonth)}, real ${money(s.totals.realMonthComparable)}`).join('. ')}>
            {sellers.map((s) => (
              <div className='fc-bars__row' key={s.sellerUserId}>
                <span className='fc-bars__name'>{s.name}</span>
                <BarGroup scale={scale} values={[
                  { key: 'forecast', value: s.totals.forecast }, { key: 'whatIf', value: s.totals.whatIfMonth }, { key: 'real', value: s.totals.realMonthComparable }
                ]} />
              </div>
            ))}
          </div>
        </ChartFrame>
      </div>
    </ChartCard>
  );
}

/** Equipo c) avance de captura (n/m clientes) por vendedor. */
export function CompletenessChart({ sellers = [] }) {
  const withClients = sellers.filter((s) => s.completeness.total > 0);
  return (
    <ChartCard id='fc-ch-complete' title='Avance de captura por vendedor'
      help='Clientes con forecast capturado de cada vendedor (capturados / total).'
      empty={withClients.length ? null : 'Ningún vendedor tiene clientes vinculados todavía.'}>
      <ChartFrame title='Avance de captura' designWidth={400}>
        <div className='fc-complete-chart' role='img' aria-label={withClients.map((s) => `${s.name}: ${s.completeness.captured} de ${s.completeness.total}`).join('. ')}>
          {withClients.map((s) => {
            const pct = s.completeness.total ? (s.completeness.captured / s.completeness.total) * 100 : 0;
            return (
              <div className='fc-complete-chart__row' key={s.sellerUserId}>
                <span className='fc-bars__name'>{s.name}</span>
                <span className='fc-complete-chart__track'><i className={pct >= 100 ? 'is-done' : 'is-partial'} style={{ width: `${pct}%` }} /></span>
                <b className='fc-num'>{s.completeness.captured}/{s.completeness.total}</b>
              </div>
            );
          })}
        </div>
      </ChartFrame>
    </ChartCard>
  );
}
