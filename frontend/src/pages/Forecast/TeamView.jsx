import HorizontalScroll from './HorizontalScroll';
import { useEffect, useId, useMemo, useState } from 'react';
import { LuArrowLeft, LuChevronDown, LuCopy, LuLock, LuLockOpen, LuSearch, LuTimer, LuUsers, LuX } from 'react-icons/lu';
import ChartFrame from '../../components/ChartFrame/ChartFrame';
import { Completeness, Definitions, ProgressBar } from './ForecastBits';
import { CompletenessChart, SellersChart, WeeksChart } from './ForecastCharts';
import { BusinessUnitReportTable, SummaryBanner, SummaryKpis } from './ForecastSummary';
import WeeklyClientComparison from './WeeklyClientComparison';
import { compactQuantity, exactQuantity, manualProductKey } from './forecastUtils';
import { SORTS, gapText, dateTimeLabel, incompleteLine, isClientMissing, money, monthName, pctLabel, searchPool, signedMoney, sortClientsByReal, sortSellers, sortUnassignedClients, unassignedCapturedTotal, weekLabel } from './forecastUtils';

const noForecast = (seller) => !(Number(seller.totals.forecast) > 0);
const PAGE = 50;
const untilText = (expiresAt) => (expiresAt ? `hasta ${dateTimeLabel(expiresAt)}` : 'hasta que lo cierres');

/** Insignia de estado de captura de un vendedor. */
function CaptureBadge({ seller }) {
  const { captured, total } = seller.completeness;
  if (total === 0) return <em className='fc-badge fc-badge--neutral'>Sin clientes</em>; // K2
  if (captured === 0) return <em className='fc-badge fc-badge--none'>Sin captura</em>;
  if (seller.missingCount > 0) return <em className='fc-badge fc-badge--missing'>Faltan {seller.missingCount}</em>;
  return <em className='fc-badge fc-badge--done'>Completo</em>;
}

/**
 * Resumen del equipo (admin con forecast.view): totales del EQUIPO (suma de todos los vendedores, nunca la
 * captura propia), gráficas, controles del mes, avance por vendedor y detalle por cliente.
 */
export default function TeamView({ data, onSelectSeller, onToggleLock, onOpenReopen, onRevoke, onRangeChange, rangeDisabled, busy }) {
  const { team, period, viewer } = data;
  const totals = team.totals;
  const filtered = team.filteredSellerId ? team.sellers[0] : null;
  const ordered = useMemo(() => sortSellers(team.sellers, 'real'), [team.sellers]);
  // P3: «Control del mes» va después de KPIs y gráficas; este atajo lo deja a un toque.
  const jumpToManage = (event) => {
    const target = document.getElementById('fc-manage-title');
    if (!target) return;
    event.preventDefault();
    target.scrollIntoView({ block: 'start' });
    target.focus({ preventScroll: true });
  };
  const jumpToUnassigned = (event) => {
    const target = document.getElementById('fc-unassigned');
    if (!target) return;
    event.preventDefault();
    target.open = true;
    target.scrollIntoView({ block: 'start' });
    target.querySelector('summary')?.focus({ preventScroll: true });
  };
  const jumpToSellers = (event) => {
    const target = document.getElementById('fc-sellers');
    if (!target) return;
    event.preventDefault();
    const button = target.querySelector('.fc-disclosure__btn');
    if (button?.getAttribute('aria-expanded') === 'false') button.click();
    target.scrollIntoView({ block: 'start' });
    button?.focus({ preventScroll: true });
  };
  return (
    <div className='fc-team'>
      <SummaryBanner period={period} scope={filtered ? filtered.name : `Equipo · ${totals.completeness.sellers} vendedores`} />
      <div className='fc-scope-row'>
        <p className='fc-scope-note'>{filtered ? `Números de ${filtered.name}` : `Totales del equipo (${totals.completeness.sellers} vendedores)`} · {monthName(period.month)} {period.year}</p>
        <span className='fc-scope-actions'>
          {!filtered ? <a className='fc-jump' href='#fc-sellers' onClick={jumpToSellers}><LuUsers aria-hidden='true' /> Vendedores ({team.sellers.length})</a> : null}
          {team.unassignedClients?.total ? <a className='fc-jump' href='#fc-unassigned' onClick={jumpToUnassigned}><LuUsers aria-hidden='true' /> Sin asignación del equipo ({team.unassignedClients.total})</a> : null}
          {viewer.canManage ? <a className='fc-jump' href='#fc-manage-title' onClick={jumpToManage}><LuLock aria-hidden='true' /> Control del mes</a> : null}
        </span>
      </div>
      <SummaryKpis totals={totals} completeness={totals.completeness} who='equipo' />

      <BusinessUnitReportTable rows={team.businessUnits} totals={{ ...totals, clients: totals.completeness.total }} />

      {!filtered ? (
        <SellerList sellers={team.sellers} onSelectSeller={onSelectSeller} onOpenReopen={viewer.canManage ? onOpenReopen : null} />
      ) : null}

      <p className='fc-report-method'><b>Comparables:</b> {money(totals.realMonthComparable)} reales de clientes con forecast · {pctLabel(totals.pctForecast)} del forecast comparable · {money(totals.realWithoutForecast)} vendido a clientes sin forecast.</p>
      <Definitions spans={data.spans} />

      {viewer.canManage ? <ManagePanel data={data} onToggleLock={onToggleLock} onOpenReopen={onOpenReopen} onRevoke={onRevoke} busy={busy} /> : null}

      {!filtered ? (
        <div className='fc-charts'>
          <SellersChart sellers={ordered} />
          <WeeksChart weeks={totals.weeks} scope='equipo' />
          <CompletenessChart sellers={ordered} />
        </div>
      ) : null}

      {team.unassignedClients ? <UnassignedClients summary={team.unassignedClients} /> : null}

      {team.clients?.length ? <WeeklyClientComparison clients={team.clients} range={data.comparisonRange} onRangeChange={onRangeChange} disabled={rangeDisabled} /> : null}
    </div>
  );
}

function TargetActions({ row, period, busy, onSave }) {
  const [mode, setMode] = useState('');
  const [value, setValue] = useState('');
  const deleting = mode === 'DELETE';
  const clean = value.trim().replace(',', '.');
  const valid = /^\d+(\.\d{1,6})?$/.test(clean) && Number(clean) <= 999999999999 && Number(clean) !== row.target;
  const submit = async event => {
    event.preventDefault();
    if (busy || (!deleting && !valid)) return;
    const ok = await onSave({
      method: mode, year: period.year, month: period.month, plantCode: row.plantCode,
      productKey: row.productKey, uomCode: row.uomCode, previous: row.target.toFixed(6),
      ...(deleting ? {} : { quantity: clean })
    });
    if (ok) setMode('');
  };
  return <form className="fc-target-actions" onSubmit={submit}
    aria-label={row.plantName + ' · ' + (row.productName || 'Meta general')}>
    {mode ? <>
      {deleting ? <strong>¿Eliminar la meta de {exactQuantity(row.target)} {row.uomName}?</strong> :
        <input aria-label="Nueva meta mensual" autoFocus inputMode="decimal" value={value}
          onChange={event => setValue(event.target.value)} disabled={busy} />}
      <button key="confirm" className={deleting ? 'fc-remove' : ''} type="submit" disabled={busy || (!deleting && !valid)}>
        {deleting ? 'Sí, eliminar' : 'Guardar'}
      </button>
      <button type="button" disabled={busy} onClick={() => setMode('')}>Cancelar</button>
    </> : <>
      <button type="button" disabled={busy} onClick={() => {
        setValue(row.target.toFixed(6).replace(/\.?0+$/, ''));
        setMode('PATCH');
      }}>Editar</button>
      <button key="delete" type="button" disabled={busy} className="fc-remove" onClick={() => setMode('DELETE')}>Eliminar</button>
    </>}
  </form>;
}

export function PlantTargetEditor({ catalog = {}, period, rows, onSave, busy }) {
  const [productKey, setProductKey] = useState('');
  const [plantCode, setPlantCode] = useState('');
  const [uomCode, setUomCode] = useState('');
  const [quantity, setQuantity] = useState('');
  const [error, setError] = useState('');
  const periodLabel = `${monthName(period.month).toLowerCase()} de ${period.year}`;
  const submit = async (event) => {
    event.preventDefault();
    if (busy) return;
    const clean = String(quantity).trim().replace(',', '.');
    if (!productKey || !plantCode || !uomCode || !/^\d+(\.\d{1,6})?$/.test(clean)) { setError('Selecciona producto, planta y UDM, y captura una meta válida.'); return; }
    const ok = await onSave({ year: period.year, month: period.month, plantCode, productKey, uomCode, quantity: clean });
    if (ok) { setQuantity(''); setError(''); }
  };
  return <section className='fc-card fc-plant-targets' aria-labelledby='fc-plant-target-title'>
    <header><div><span className='fc-eyebrow'>Planeación de producción</span><h3 id='fc-plant-target-title'>Metas por planta · {monthName(period.month)} {period.year}</h3></div></header>
    <p className='fc-help'>La meta aplica a todo <strong>{periodLabel}</strong> y se compara con el Forecast de ese mes.</p>
    <form onSubmit={submit} className='fc-plant-target-form'>
      <label><span>Producto</span><select value={productKey} onChange={(event) => setProductKey(event.target.value)}>
        <option value=''>Seleccionar…</option>
        <optgroup label='Odoo'>{(catalog.products || []).map((product) => <option key={product.id} value={`odoo:${product.id}`}>{product.code ? `${product.code} · ` : ''}{product.name}</option>)}</optgroup>
        <optgroup label='Manuales'>{(catalog.manualProducts || []).map((name) => <option key={manualProductKey(name)} value={manualProductKey(name)}>{name}</option>)}</optgroup>
      </select></label>
      <label><span>Planta de Odoo</span><select value={plantCode} onChange={(event) => setPlantCode(event.target.value)}><option value=''>Seleccionar…</option>{(catalog.plants || []).map((plant) => <option key={plant.code} value={plant.code}>{plant.name}</option>)}</select></label>
      <label><span>UDM</span><select value={uomCode} onChange={(event) => setUomCode(event.target.value)}><option value=''>Seleccionar…</option>{(catalog.uoms || []).map((uom) => <option key={uom.code} value={uom.code}>{uom.name}</option>)}</select></label>
      <label><span>Meta mensual</span><input inputMode='decimal' value={quantity} onChange={(event) => setQuantity(event.target.value)} placeholder='Ej. 1000' /></label>
      <button type='submit' className='fc-btn fc-btn--primary' disabled={busy}>Guardar meta de {periodLabel}</button>
    </form>
    {error ? <p className='fc-input-error' role='alert'>{error}</p> : null}
    {rows.some(row => row.target != null) ? <HorizontalScroll label="Metas por planta"><table className='fc-table'>
      <caption className='sr-only'>Metas por planta de {periodLabel}</caption>
      <thead><tr><th>Planta</th><th>Producto</th><th>UDM</th><th>Meta</th><th>Forecast</th><th>Saldo</th><th>Acciones</th></tr></thead>
      <tbody>{rows.filter(row => row.target != null).map((row) => <tr key={row.key}><th scope="row">{row.plantName}</th><td>{row.productName || 'Meta general'}</td><td>{row.uomName}</td>
        {[row.target, row.forecast, row.available].map((value, index) => <td key={index} title={exactQuantity(value)}>{compactQuantity(value)}</td>)}
        <td><TargetActions key={row.target} row={row} period={period} busy={busy} onSave={onSave} /></td>
      </tr>)}</tbody>
    </table></HorizontalScroll> : null}
  </section>;
}

function SellerList({ sellers, onSelectSeller, onOpenReopen }) {
  const [sort, setSort] = useState('real');
  const sortId = useId();
  const ordered = useMemo(() => sortSellers(sellers, sort), [sellers, sort]);
  const totals = useMemo(() => sellers.reduce((sum, seller) => ({
    clients: sum.clients + (Number(seller.completeness.total) || 0),
    forecast: sum.forecast + (Number(seller.totals.forecast) || 0),
    real: sum.real + (Number(seller.totals.realMonth) || 0),
    whatIf: sum.whatIf + (Number(seller.totals.whatIfMonth) || 0)
  }), { clients: 0, forecast: 0, real: 0, whatIf: 0 }), [sellers]);
  const pendingLine = incompleteLine(sellers);
  // P3: plegado por omisión (botón de divulgación real); el resumen ya dice cuántos faltan.
  const [open, setOpen] = useState(true);
  const bodyId = `${sortId}-body`;
  return (
    <section id='fc-sellers' className={`fc-card fc-disclosure ${open ? 'is-open' : ''}`} aria-labelledby={`${sortId}-title`}>
      <h2 id={`${sortId}-title`} className='fc-disclosure__title'>
        <button type='button' className='fc-disclosure__btn' aria-expanded={open} aria-controls={bodyId} onClick={() => setOpen((v) => !v)}>
          <span className='fc-pool__icon' aria-hidden='true'><LuUsers /></span>
          <span className='fc-disclosure__text'>
            <strong>Avance por vendedor <span className='fc-num'>({sellers.length})</span></strong>
            <small className={`fc-pending-line ${pendingLine ? '' : 'is-done'}`}>{pendingLine || 'Todos los vendedores completaron su forecast'}</small>
          </span>
          <LuChevronDown className='fc-chevron' aria-hidden='true' />
        </button>
      </h2>
      <div id={bodyId} hidden={!open}>
      <header className='fc-card__head fc-disclosure__tools'>
        <p className='fc-help fc-only-xl'>Toca el nombre de un vendedor para ver sus clientes.</p>
        <label className='fc-field fc-field--inline' htmlFor={sortId}>
          <span>Ordenar</span>
          <select id={sortId} value={sort} onChange={(e) => setSort(e.target.value)}>
            {SORTS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </label>
      </header>

      <div className='fc-table-wrap fc-only-xl table-scroll' role='region' aria-label='Tabla de avance por vendedor' tabIndex={0}>
        <table className='fc-table fc-table--sellers'>
          <thead><tr><th scope='col'>Vendedor</th><th scope='col'>Clientes</th><th scope='col'>Estado</th><th scope='col'>FCST</th><th scope='col'>Actual del mes</th><th scope='col'>% avance</th><th scope='col'>What-if</th><th scope='col'>What-if % del FCST</th><th scope='col'>Delta</th>{onOpenReopen ? <th scope='col'><span className='sr-only'>Reabrir</span></th> : null}</tr></thead>
          <tbody>
            {ordered.map((seller) => (
              <tr key={seller.sellerUserId} className={seller.missingCount ? 'is-missing' : ''}>
                <th scope='row'><button type='button' className='fc-link-btn fc-name-link' onClick={() => onSelectSeller(String(seller.sellerUserId))} aria-label={`Ver clientes de ${seller.name}`}>{seller.name}</button>{seller.role === 'admin' ? <em className='fc-tag'>Admin</em> : null}</th>
                <td className='fc-num'>{seller.completeness.total}</td>
                <td><CaptureBadge seller={seller} /></td>
                <td>{money(seller.totals.forecast)}</td>
                <td>{money(seller.totals.realMonth)}</td>
                <td className='fc-num'>{pctLabel(seller.totals.forecast > 0 ? (seller.totals.realMonth / seller.totals.forecast) * 100 : null)}</td>
                <td>{money(seller.totals.latestWhatIf)}</td>
                <td className='fc-num'>{pctLabel(seller.totals.forecast > 0 ? (seller.totals.latestWhatIf / seller.totals.forecast) * 100 : null)}</td>
                <td className={`fc-num ${seller.totals.realMonth - seller.totals.forecast >= 0 ? 'is-good' : 'is-bad'}`}>{signedMoney(seller.totals.realMonth - seller.totals.forecast)}</td>
                {onOpenReopen ? <td className='fc-table__actions'><button type='button' className='fc-btn fc-btn--ghost fc-btn--sm' onClick={() => onOpenReopen({ sellerUserId: seller.sellerUserId })} aria-label={`Reabrir para ${seller.name}`}><LuLockOpen aria-hidden='true' /> Reabrir</button></td> : null}
              </tr>
            ))}
          </tbody>
          <tfoot><tr><th scope='row'>Total</th><td>{totals.clients}</td><td>—</td><td>{money(totals.forecast)}</td><td>{money(totals.real)}</td><td>{pctLabel(totals.forecast > 0 ? (totals.real / totals.forecast) * 100 : null)}</td><td>{money(sellers.reduce((sum, seller) => sum + (Number(seller.totals.latestWhatIf) || 0), 0))}</td><td>{pctLabel(totals.forecast > 0 ? (sellers.reduce((sum, seller) => sum + (Number(seller.totals.latestWhatIf) || 0), 0) / totals.forecast) * 100 : null)}</td><td className={totals.real - totals.forecast >= 0 ? 'is-good' : 'is-bad'}>{signedMoney(totals.real - totals.forecast)}</td>{onOpenReopen ? <td /> : null}</tr></tfoot>
        </table>
      </div>

      <ul className='fc-seller-list fc-hide-xl'>
        {ordered.map((seller) => {
          const t = seller.totals;
          return (
            <li key={seller.sellerUserId} className={`fc-seller ${seller.missingCount ? 'has-missing' : 'is-complete'}`}>
              <div className='fc-seller__top'>
                <div>
                  <h3 className='fc-seller__name'>{seller.name}</h3>
                  {seller.role === 'admin' ? <em className='fc-tag'>Admin · vendedor</em> : null}
                </div>
                <span className='fc-seller__badges'><Completeness captured={seller.completeness.captured} total={seller.completeness.total} compact /><CaptureBadge seller={seller} /></span>
              </div>
              {seller.missingCount ? (
                <p className='fc-seller__missing'>Faltan {seller.missingCount}: {seller.missing.map((m) => m.name).join(', ')}{seller.missingCount > seller.missing.length ? '…' : ''}</p>
              ) : null}
              <dl className='fc-seller__nums'>
                <div><dt>Forecast</dt><dd className='fc-num'>{money(t.forecast)}</dd></div>
                <div><dt>What-if</dt><dd className='fc-num'>{money(t.whatIfMonth)}</dd></div>
                <div><dt>Actual del mes</dt><dd className='fc-num'>{money(t.realMonth)}</dd></div>
                {noForecast(seller)
                  ? <div><dt>Vs forecast</dt><dd className='fc-num'>—</dd></div>
                  : <div><dt>{gapText(t.gapForecast).short} comparable</dt><dd className={`fc-num ${t.gapForecast >= 0 ? 'is-good' : 'is-bad'}`}>{gapText(t.gapForecast).amount}</dd></div>}
              </dl>
              <div className='fc-seller__bars'>
                <span>% del forecast <b className='fc-num'>{pctLabel(t.pctForecast)}</b></span>
                <ProgressBar value={t.pctForecast} label={`${seller.name}: % del forecast`} size='sm' />
                <span>% del compromiso <b className='fc-num'>{pctLabel(t.pctWhatIf)}</b></span>
                <ProgressBar value={t.pctWhatIf} label={`${seller.name}: % del compromiso`} size='sm' />
              </div>
              {seller.activeUnlocks?.forecast || seller.activeUnlocks?.weeks?.length ? (
                <p className='fc-seller__unlock'><LuTimer aria-hidden='true' /> Reabierto: {[
                  seller.activeUnlocks.forecast ? `forecast ${untilText(seller.activeUnlocks.forecast.expiresAt)}` : null,
                  ...seller.activeUnlocks.weeks.map((w) => `semana ${weekLabel(w.weekStart)} ${untilText(w.expiresAt)}`)
                ].filter(Boolean).join(' · ')}</p>
              ) : null}
              <div className='fc-seller__actions'>
                <button type='button' className='fc-btn fc-btn--ghost' onClick={() => onSelectSeller(String(seller.sellerUserId))}>Ver clientes</button>
                {onOpenReopen ? <button type='button' className='fc-btn fc-btn--ghost' onClick={() => onOpenReopen({ sellerUserId: seller.sellerUserId })}><LuLockOpen aria-hidden='true' /> Reabrir</button> : null}
              </div>
            </li>
          );
        })}
      </ul>
      </div>
    </section>
  );
}

function SellerDetail({ seller, onBack, onOpenReopen }) {
  const clients = useMemo(() => sortClientsByReal(seller.clients || []), [seller.clients]);
  const [limit, setLimit] = useState(PAGE);
  const shown = clients.slice(0, limit);
  const isMissing = (c) => isClientMissing(c, 'hasForecast');
  useEffect(() => {
    const title = document.getElementById('fc-detail-title');
    title?.scrollIntoView({ block: 'start' });
    title?.focus({ preventScroll: true });
  }, [seller.sellerUserId]);
  return (
    <section className='fc-card' aria-labelledby='fc-detail-title'>
      <header className='fc-card__head'>
        <div>
          <button type='button' className='fc-link-btn' onClick={onBack}><LuArrowLeft aria-hidden='true' /> Todo el equipo</button>
          <span className='fc-eyebrow'>Detalle por cliente</span>
          <h2 id='fc-detail-title' tabIndex={-1}>{seller.name}</h2>
        </div>
        <div className='fc-card__head-actions'>
          <Completeness captured={seller.completeness.captured} total={seller.completeness.total} />
          {onOpenReopen ? <button type='button' className='fc-btn fc-btn--ghost' onClick={() => onOpenReopen({ sellerUserId: seller.sellerUserId })}><LuLockOpen aria-hidden='true' /> Reabrir</button> : null}
        </div>
      </header>
      {clients.length ? (
        <>
          <div className='fc-only-wide'>
            <ChartFrame title={`Clientes de ${seller.name}`} designWidth={860} fitContent>
              <div className='fc-table-wrap table-scroll' role='region' aria-label={`Clientes de ${seller.name}`} tabIndex={0}>
                <table className='fc-table'>
                  <thead><tr><th scope='col'>Cliente</th><th scope='col'>Forecast</th><th scope='col'>What-if mes</th><th scope='col'>Actual del mes</th><th scope='col'>% del forecast</th><th scope='col'>What-if semana</th><th scope='col'>Actual semana</th></tr></thead>
                  <tbody>
                    {shown.map((c) => (
                      <tr key={c.partnerId} className={isMissing(c) ? 'is-missing' : ''}>
                        <th scope='row'>{c.name}{isMissing(c) ? <em className='fc-tag fc-tag--missing'>Falta</em> : null}{c.unassigned ? <em className='fc-tag'>Sin asignación</em> : null}</th>
                        <td>{c.hasForecast ? money(c.forecast) : '—'}</td>
                        <td>{money(c.whatIfMonth)}</td>
                        <td>{money(c.realMonth)}</td>
                        <td><span className='fc-cell-progress'><ProgressBar value={c.pctForecast} label={`% del forecast de ${c.name}`} size='sm' /><b>{pctLabel(c.pctForecast)}</b></span></td>
                        <td>{c.hasWhatIfWeek ? money(c.whatIfWeek) : '—'}</td>
                        <td>{money(c.realWeek)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </ChartFrame>
          </div>
          <ul className='fc-detail-cards fc-only-narrow'>
            {shown.map((c) => (
              <li key={c.partnerId} className={`fc-client ${isMissing(c) ? 'is-missing' : 'is-done'}`}>
                <div className='fc-client__name'>
                  <h3 className='fc-client__title'>{c.name}</h3>
                  <span className='fc-tags'>{isMissing(c) ? <em className='fc-tag fc-tag--missing'>Falta</em> : null}{c.unassigned ? <em className='fc-tag'>Sin asignación</em> : null}</span>
                </div>
                <dl className='fc-seller__nums'>
                  <div><dt>Forecast</dt><dd className='fc-num'>{c.hasForecast ? money(c.forecast) : '—'}</dd></div>
                  <div><dt>Actual del mes</dt><dd className='fc-num'>{money(c.realMonth)}</dd></div>
                  <div><dt>What-if mes</dt><dd className='fc-num'>{money(c.whatIfMonth)}</dd></div>
                  <div><dt>Actual semana</dt><dd className='fc-num'>{money(c.realWeek)}</dd></div>
                </dl>
                <ProgressBar value={c.pctForecast} label={`% del forecast de ${c.name}`} size='sm' />
                <small className='fc-num'>{pctLabel(c.pctForecast)} del forecast</small>
              </li>
            ))}
          </ul>
          {clients.length > limit ? <button type='button' className='fc-btn fc-btn--ghost fc-more' onClick={() => setLimit((n) => n + PAGE)}>Ver más ({clients.length - limit})</button> : null}
        </>
      ) : <p className='fc-help'>Este vendedor no tiene clientes vinculados en Odoo.</p>}
    </section>
  );
}

function ManagePanel({ data, onToggleLock, onOpenReopen, onRevoke, busy }) {
  const { period, unlocks } = data;
  const closed = period.is_locked || period.ended;
  return (
    <section className='fc-card fc-manage' aria-labelledby='fc-manage-title'>
      <header className='fc-card__head'>
        <div><span className='fc-eyebrow'>Control del mes</span><h2 id='fc-manage-title' tabIndex={-1}>Forecast de {monthName(period.month)} {period.year}</h2></div>
        <span className={`fc-pill fc-pill--${closed ? 'closed' : 'open'}`}>{closed ? <LuLock aria-hidden='true' /> : <LuLockOpen aria-hidden='true' />} {period.is_locked ? 'Cerrado' : period.ended ? 'Cerrado: el mes terminó' : 'Abierto'}</span>
      </header>
      <div className='fc-manage__actions'>
        {!period.ended ? (
          <button type='button' className={`fc-btn ${period.is_locked ? 'fc-btn--ghost' : 'fc-btn--primary'}`} onClick={onToggleLock} disabled={busy}>
            {period.is_locked ? <><LuLockOpen aria-hidden='true' /> Abrir mes para todos</> : <><LuLock aria-hidden='true' /> Cerrar mes</>}
          </button>
        ) : null}
        <button type='button' className='fc-btn fc-btn--ghost' onClick={() => onOpenReopen({})} disabled={busy}><LuTimer aria-hidden='true' /> Reabrir a un vendedor</button>
      </div>
      <h3 className='fc-subtitle'>Reaperturas activas <span className='fc-num'>({unlocks.length})</span></h3>
      {unlocks.length ? (
        <ul className='fc-unlocks'>
          {unlocks.map((u) => (
            <li key={`${u.type}-${u.id}`}>
              <div>
                <strong>{u.sellerName}</strong>
                <span>{u.type === 'forecast' ? `Forecast de ${monthName(period.month)}` : `What-if semana ${weekLabel(u.weekStart)}`} · {untilText(u.expiresAt)}</span>
                {u.grantedByName ? <small>Reabrió {u.grantedByName} · {dateTimeLabel(u.grantedAt)}</small> : null}
              </div>
              <button type='button' className='fc-btn fc-btn--danger-ghost' onClick={() => onRevoke(u)} disabled={busy} aria-label={`Cerrar ahora la reapertura de ${u.sellerName}`}><LuX aria-hidden='true' /> Cerrar ahora</button>
            </li>
          ))}
        </ul>
      ) : <p className='fc-help'>No hay reaperturas activas. Las que vencen se cierran solas.</p>}
    </section>
  );
}

function UnassignedClients({ summary }) {
  const [search, setSearch] = useState('');
  // P3: plegado por omisión; el resumen muestra total, capturados y la alerta «Varios» si hay duplicados.
  const [open, setOpen] = useState(false);
  const searchId = useId();
  const ordered = useMemo(() => sortUnassignedClients(summary.clients), [summary.clients]);
  const { items, total, hidden } = searchPool(ordered, search, 40);
  return (
    <details id='fc-unassigned' className='fc-card fc-pool' open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary tabIndex={0}>
        <span className='fc-pool__icon' aria-hidden='true'><LuUsers /></span>
        <span><strong>Clientes sin asignación <span className='fc-num'>({summary.total})</span>{summary.duplicateCount ? <em className='fc-tag fc-tag--warn'>Varios ({summary.duplicateCount})</em> : null}</strong>
          <small>Sin vendedor asignado en Odoo; ordenados por forecast capturado. {summary.capturedCount} con captura{summary.duplicateCount ? ` · ${summary.duplicateCount} capturados por varios vendedores` : ''}.</small></span>
        <LuChevronDown className='fc-chevron' aria-hidden='true' />
      </summary>
      {summary.duplicateCount ? <p className='fc-dup-note'><LuCopy aria-hidden='true' /> Los marcados «Varios» tienen forecast de más de un vendedor; cada cantidad cuenta por separado en los totales. Revisa si hay duplicados.</p> : null}
      <label className='fc-search' htmlFor={searchId}>
        <LuSearch aria-hidden='true' />
        <span className='sr-only'>Buscar cliente sin asignación</span>
        <input id={searchId} type='search' value={search} onChange={(e) => setSearch(e.target.value)} placeholder='Buscar cliente sin asignación' />
      </label>
      <ul className='fc-pool__list'>
        {items.map((client) => (
          <li key={client.partnerId} className={`fc-pool__row ${client.duplicate ? 'is-duplicate' : ''}`}>
            <strong>{client.name}{client.duplicate ? <em className='fc-tag fc-tag--warn'>Varios ({client.capturedBy.length})</em> : null}<span className='fc-pool__amount fc-num'>{money(unassignedCapturedTotal(client))}</span></strong>
            <span className='fc-pool__who'>{client.capturedBy.length
              ? client.capturedBy.map((c) => `${c.name} (${money(c.amount)})`).join(' · ')
              : 'Nadie lo ha capturado'}</span>
          </li>
        ))}
      </ul>
      {hidden ? <p className='fc-help'>Mostrando {items.length} de {total}. Usa la búsqueda para filtrar los clientes cargados.</p> : null}
      {summary.truncated ? <p className='fc-help'>La lista del servidor está limitada a 300 clientes; la búsqueda solo revisa esos resultados.</p> : null}
      {!total ? <p className='fc-help'>Ningún cliente coincide con la búsqueda.</p> : null}
    </details>
  );
}
