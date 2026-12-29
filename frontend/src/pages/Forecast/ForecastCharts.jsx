import HorizontalScroll from './HorizontalScroll';
import { useState } from 'react';
import { LuChartBar } from 'react-icons/lu';
import ChartFrame from '../../components/ChartFrame/ChartFrame';
import { barScale, consolidatePlants, plantCategories, exactQuantity as quantity, money, pctLabel, signedMoney, sortClientsByReal, weekLabel, weekWithoutCommitment } from './forecastUtils';

/**
 * Gráficas del Resumen. Barras horizontales en HTML/CSS dentro de ChartFrame (en móvil se ve la gráfica
 * completa y se puede ampliar). Cada serie tiene color, textura propia (sólida, rayada, con contorno) y su
 * nombre junto a la cantidad, así no depende solo del color.
 */
const SERIES = {
  target: { label: 'Meta', className: 'is-target' },
  forecast: { label: 'Forecast', className: 'is-forecast' },
  whatIf: { label: 'What-if', className: 'is-whatif' },
  real: { label: 'Actual', className: 'is-real' }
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

/** a) Comparación principal: forecast mensual, suma de what-if semanal y real total. */
export function ForecastVsRealChart({ totals }) {
  const forecast = Number(totals.forecast) || 0;
  const whatIf = Number(totals.latestWhatIf ?? totals.whatIfMonth) || 0;
  const real = Number(totals.realMonth) || 0;
  const max = Math.max(forecast, whatIf, real, 1);
  const columns = [
    { key: 'forecast', label: 'Forecast', value: forecast },
    { key: 'real', label: 'Actual', value: real },
    { key: 'whatIf', label: 'What-if', value: whatIf }
  ];
  const delta = real - forecast;
  const pctActual = forecast > 0 ? (real / forecast) * 100 : null;
  return (
    <ChartCard id='fc-ch-bullet' title='Comparativo general'
      help='Forecast mensual, venta actual del mes y último compromiso semanal capturado por cliente.'
      legend={['forecast', 'whatIf', 'real']}
      empty={forecast <= 0 && whatIf <= 0 && real <= 0 ? 'Todavía no hay forecast, compromisos ni facturación para comparar.' : null}>
      <ChartFrame title='Forecast, actual y what-if' designWidth={620}>
        <div className='fc-comparison' role='img' aria-label={`Forecast ${money(forecast)}, actual del mes ${money(real)}, what-if ${money(whatIf)}, diferencia actual menos forecast ${signedMoney(delta)}`}>
          <div className='fc-comparison__plot' aria-hidden='true'>
            {columns.map((column) => (
              <div className='fc-comparison__column' key={column.key}>
                <strong className='fc-num'>{money(column.value)}</strong>
                <span className='fc-comparison__track'><i className={SERIES[column.key].className} style={{ height: `${Math.max(column.value > 0 ? 5 : 0, (column.value / max) * 100)}%` }} /></span>
                <b>{column.label}</b>
              </div>
            ))}
          </div>
          <div className={`fc-comparison__delta ${delta >= 0 ? 'is-good' : 'is-bad'}`}>
            <span>Delta real − forecast</span><strong className='fc-num'>{signedMoney(delta)}</strong>
            <small>{pctActual !== null ? `${pctLabel(pctActual)} de avance` : 'Sin forecast capturado'}</small>
          </div>
        </div>
      </ChartFrame>
    </ChartCard>
  );
}


function PlantValues({ row }) {
  const { target, forecast } = row;
  const delta = target == null ? null : Number((forecast - target).toFixed(6));
  return <>
    <td>{quantity(target)}</td>
    <td>{quantity(forecast)}</td>
    <td className={delta > 0 ? 'is-bad' : ''}>
      {delta == null ? '—' : delta === 0 ? 'En meta' :
        (delta > 0 ? 'Excede ' : 'Faltan ') + quantity(Math.abs(delta))}
      {target > 0 && delta !== 0 && <small>{pctLabel(Math.abs(delta) / target * 100)}</small>}
    </td>
    <td>{target > 0 ? <>
      {pctLabel(100 * forecast / target)}
      <span className="fc-progress-track" aria-hidden="true">
        <i style={{ width: Math.min(100, 100 * forecast / target) + '%' }} />
      </span>
    </> : target === 0 ? 'Meta cero' : 'Sin meta'}</td>
  </>;
}

function CategoryRows({ category }) {
  const [open, setOpen] = useState(true);
  return <>
    <tr className="fc-category">
      <th scope="row">
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? '▾ ' : '▸ '}{category.name}
          <small>{category.products.length} prod.</small>
          {category.missing > 0 && <small>{category.missing} sin meta</small>}
        </button>
      </th>
      <PlantValues row={category} />
    </tr>
    {open && category.products.map(product => <tr key={product.key}>
      <th scope="row">{product.productName}{!product.captured && <small>Sin captura</small>}</th>
      <PlantValues row={product} />
    </tr>)}
  </>;
}

function PlantRows({ group, expanded }) {
  const [open, setOpen] = useState(expanded);
  return <tbody>
    <tr>
      <th scope="row">
        <button type="button" disabled={!group.products.length} aria-expanded={open} onClick={() => setOpen(!open)}>
          {group.products.length ? (open ? '▾ ' : '▸ ') : ''}{group.name}
          <small>{group.unit}{group.general != null && ' · Meta general'}</small>
        </button>
      </th>
      <PlantValues row={group} />
    </tr>
    {open && plantCategories(group.products).map(category =>
      <CategoryRows key={category.name} category={category} />)}
  </tbody>;
}

export function PlantCapacityChart({ rows = [], expanded }) {
  const groups = consolidatePlants(rows);
  return <ChartCard id="fc-ch-plants" title="Volumen por planta"
    help="Elige una planta para filtrar todo el detalle. Cada categoría suma las metas registradas y el Forecast de todos sus productos."
    empty={!groups.length && 'Sin metas ni cantidades para esta selección.'}>
    <HorizontalScroll label="Volumen por planta">
      <table className="fc-volume">
        <thead><tr><th>Planta / Categoría / Producto</th><th>Meta</th><th>Forecast</th><th>Diferencia</th><th>Avance de la meta</th></tr></thead>
        {groups.map(group => <PlantRows key={group.key + expanded} expanded={expanded} group={group} />)}
      </table>
    </HorizontalScroll>
  </ChartCard>;
}

/** b) Vendedor: clientes principales, forecast vs what-if vs real (barras agrupadas horizontales). */
export function TopClientsChart({ clients = [], limit = 8 }) {
  const top = sortClientsByReal(clients)
    .filter((c) => c.forecast > 0 || c.realMonth > 0 || c.latestWhatIf > 0)
    .slice(0, limit);
  const scale = barScale(top.map((c) => ({ forecast: c.forecast, whatIf: c.latestWhatIf, real: c.realMonth })), ['forecast', 'whatIf', 'real']);
  return (
    <ChartCard id='fc-ch-clients' title={top.length ? `Tus ${top.length} clientes principales` : 'Tus clientes principales'}
      help='Por cliente: lo que esperas vender (forecast), lo que te comprometiste (what-if) y lo facturado.'
      legend={['forecast', 'whatIf', 'real']}
      empty={top.length ? null : 'Aún no hay forecast ni facturas de tus clientes este mes.'}>
      <ChartFrame title='Clientes principales' designWidth={460}>
        <div className='fc-bars' role='img' aria-label={top.map((c) => `${c.name}: forecast ${money(c.forecast)}, what-if ${money(c.latestWhatIf)}, real ${money(c.realMonth)}`).join('. ')}>
          {top.map((c) => (
            <div className='fc-bars__row' key={c.partnerId}>
              <span className='fc-bars__name'>{c.name}</span>
              <BarGroup scale={scale} values={[
                { key: 'forecast', value: c.forecast }, { key: 'whatIf', value: c.latestWhatIf }, { key: 'real', value: c.realMonth }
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

/** Equipo a) por vendedor: barras agrupadas forecast / what-if / real en móvil y escritorio.
 * El Real dibuja el total de Odoo y anota la parte comparable cuando hubo ventas a clientes sin forecast. */
export function SellersChart({ sellers = [] }) {
  const scale = barScale(sellers.map((s) => ({ forecast: s.totals.forecast, whatIf: s.totals.whatIfMonth, real: s.totals.realMonth })), ['forecast', 'whatIf', 'real']);
  const hasData = sellers.some((s) => s.totals.forecast > 0 || s.totals.realMonth > 0 || s.totals.whatIfMonth > 0);
  return (
    <ChartCard id='fc-ch-sellers' title='Por vendedor: forecast, what-if y real'
      help='Real = todo lo facturado en Odoo por cada vendedor. La etiqueta aclara cuánto corresponde a clientes con forecast.'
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
                <b className='fc-num'>{has ? `${pctLabel(t.pctForecast)} del forecast comparable` : 'Sin forecast'}</b>
              </div>
              <BarGroup scale={scale} values={[
                { key: 'forecast', value: t.forecast },
                { key: 'whatIf', value: t.whatIfMonth },
                { key: 'real', value: t.realMonth, note: t.realWithoutForecast > 0 ? `${money(t.realMonthComparable)} de clientes con forecast` : null }
              ]} />
            </li>
          );
        })}
      </ol>
      <div className='fc-only-wide'>
        <ChartFrame title='Por vendedor' designWidth={460}>
          <div className='fc-bars fc-bars--sellers' role='img' aria-label={sellers.map((s) => `${s.name}: forecast ${money(s.totals.forecast)}, what-if ${money(s.totals.whatIfMonth)}, actual del mes ${money(s.totals.realMonth)}, actual de clientes con forecast ${money(s.totals.realMonthComparable)}`).join('. ')}>
            {sellers.map((s) => (
              <div className='fc-bars__row' key={s.sellerUserId}>
                <span className='fc-bars__name'>{s.name}</span>
                <BarGroup scale={scale} values={[
                  { key: 'forecast', value: s.totals.forecast },
                  { key: 'whatIf', value: s.totals.whatIfMonth },
                  { key: 'real', value: s.totals.realMonth, note: s.totals.realWithoutForecast > 0 ? `${money(s.totals.realMonthComparable)} de clientes con forecast` : null }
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
