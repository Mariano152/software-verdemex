import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { LuChartColumn, LuPencilLine, LuRefreshCw, LuTriangleAlert, LuUser, LuUsers } from 'react-icons/lu';
import { useAuth } from '../../hooks/useAuth';
import useDesktopViewport from '../../hooks/useDesktopViewport';
import { useConfirmDialog } from '../../context/confirmDialogContext';
import { PageHeader, PageSkeleton, PageState } from '../../components/PageState/PageState';
import { NotificationModal } from '../../components/Notifications/NotificationModal';
import { createClientProduct, getForecast, getForecastCatalog, grantUnlock, revokeUnlock, saveForecast, savePlantTarget, saveProductForecast, saveProductWhatIf, saveWhatIf, setClientProductPlant, setForecastLock } from './forecastApi';
import { READ_WINDOW, dateTimeLabel, forecastTabs, monthName, periodAllowed, pickTab, sessionChangedFor, summaryShowsTeam, weekLabel, weekOptionsFor } from './forecastUtils';
import MyCapture from './MyCapture';
import TeamView, { PlantTargetEditor } from './TeamView';
import QuantitySummary from './QuantitySummary';
import { SellerSummary } from './ForecastSummary';
import ReopenModal from './ReopenModal';
import CloseMonthDialog from './CloseMonthDialog';
import './ForecastDashboard.css';

const mexicoToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const captureInProgress = () => document.querySelector('.fc-mine input:focus, .fc-mine select:focus, .fc-mine.has-changes, .fc-mine [data-product-draft]');
const monthEnd = (isoDate) => {
  const year = Number(isoDate.slice(0, 4));
  const month = Number(isoDate.slice(5, 7));
  return new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
};

export default function ForecastDashboard() {
  useDesktopViewport();
  const { user } = useAuth();
  const confirm = useConfirmDialog();
  const today = mexicoToday();
  const [year, setYear] = useState(Number(today.slice(0, 4)));
  const [month, setMonth] = useState(Number(today.slice(5, 7)));
  const [week, setWeek] = useState('');
  const [rangeFrom, setRangeFrom] = useState(`${today.slice(0, 7)}-01`);
  // El comparativo es una herramienta de planeación: por omisión incluye también
  // las semanas futuras del mes (el servidor deja el Actual en cero para esas fechas).
  const [rangeTo, setRangeTo] = useState(monthEnd(today));
  const [sellerFilter, setSellerFilter] = useState('');
  // Resumen del admin que también vende: «Equipo» (por omisión) o «Solo lo mío».
  const [summaryScope, setSummaryScope] = useState('equipo');
  const [searchParams, setSearchParams] = useSearchParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState(null);
  const [reopen, setReopen] = useState(null);
  const [closing, setClosing] = useState(false);
  // Cambios sin guardar en Mi captura: bloquea los controles que recargan la página (A3).
  const [dirty, setDirty] = useState(false);
  // Fuera de MyCapture: al cambiar de semana se vuelve a montar y no debe regresar a la pestaña de forecast.
  const [captureMode, setCaptureMode] = useState('forecast');
  const [productCatalog, setProductCatalog] = useState({ products: [], uoms: [], plants: [] });
  const requestRef = useRef(0);

  const load = useCallback(async (background = false) => {
    const requestId = ++requestRef.current;
    if (!background) setLoading(true);
    try {
      const result = await getForecast({ year, month, sellerUserId: sellerFilter, week, from: rangeFrom, to: rangeTo });
      if (requestId !== requestRef.current || (background && captureInProgress())) return;
      setData(result);
      setError('');
    } catch (loadError) {
      if (requestId === requestRef.current) setError(loadError.message);
    } finally {
      if (requestId === requestRef.current) setLoading(false);
    }
  }, [year, month, sellerFilter, week, rangeFrom, rangeTo]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { getForecastCatalog().then(setProductCatalog).catch(() => {}); }, []);
  useEffect(() => {
    // Los errores se quedan hasta que la persona los cierre; solo los avisos de éxito se van solos.
    if (!toast || toast.type === 'error') return undefined;
    const timer = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(timer);
  }, [toast]);

  const viewer = data?.viewer;
  const canTeam = Boolean(viewer?.canViewTeam);
  const isSeller = viewer ? viewer.isSeller : Boolean(user?.odooUserId) || user?.role === 'vendedor';
  // 1) Dos pestañas: «Registrar» (solo quien vende: cuenta vinculada con Odoo) y «Resumen» (ver información).
  // La pestaña va en la URL (?vista=registrar|resumen) para que recargar y «atrás» funcionen.
  const tabs = forecastTabs({ isSeller, canViewQuantities: user?.role === 'admin' && canTeam });
  const tab = pickTab(tabs, searchParams.get('vista'));
  const setTab = (next) => setSearchParams((params) => { const p = new URLSearchParams(params); p.set('vista', next); return p; });
  const onTabKey = (event) => {
    const index = tabs.indexOf(tab);
    const nextIndex = event.key === 'ArrowRight' ? (index + 1) % tabs.length : event.key === 'ArrowLeft' ? (index - 1 + tabs.length) % tabs.length
      : event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : -1;
    if (nextIndex < 0 || dirty) return;
    event.preventDefault();
    setTab(tabs[nextIndex]);
    document.getElementById(`fc-tab-${tabs[nextIndex]}`)?.focus();
  };
  const showTeam = tab !== 'registrar' && summaryShowsTeam({ canViewTeam: canTeam, isSeller, scope: summaryScope });
  // 2) Si otra pestaña cambió la sesión, los datos son de otra cuenta: se avisa y no se deja capturar.
  const sessionChanged = Boolean(data) && sessionChangedFor(data.viewer.userId, user?.id);
  useEffect(() => {
    if (loading || busy || dirty || sessionChanged || reopen || closing) return undefined;
    let pending = false;
    const refresh = async () => {
      if (pending || document.hidden || captureInProgress()) return;
      pending = true;
      try { await load(true); } finally { pending = false; }
    };
    const timer = window.setInterval(refresh, 30_000);
    return () => window.clearInterval(timer);
  }, [load, loading, busy, dirty, sessionChanged, reopen, closing]);

  const notify = (type, title, message) => setToast({ type, title, message });
  const changeComparisonRange = (from, to) => { setRangeFrom(from); setRangeTo(to); };

  const handleSave = async (mode, entries) => {
    setBusy(true);
    try {
      const expectedUserId = user?.id;
      if (mode === 'forecast') await saveForecast({ year, month, entries, expectedUserId });
      else await saveWhatIf({ weekStart: data.week.start, entries, expectedUserId });
      notify('success', 'Captura guardada', `${entries.length} cliente${entries.length === 1 ? '' : 's'} actualizado${entries.length === 1 ? '' : 's'}.`);
      await load();
      return true;
    } catch (saveError) {
      notify('error', 'No se guardó', saveError.message);
      return false;
    } finally { setBusy(false); }
  };

  const handleAddProduct = async (payload) => {
    setBusy(true);
    try {
      const result = await createClientProduct(payload);
      if (payload.source === 'manual' && !payload.reuseManual) {
        setProductCatalog((current) => ({ ...current, manualProducts: [...(current.manualProducts || []), payload.productName] }));
      }
      const unit = result?.product;
      notify('success', 'Producto agregado', unit?.uom_code && unit.uom_code !== payload.uomCode
        ? `Se restauró con su unidad original: ${unit.uom_name}.`
        : 'Ya puedes capturar su cantidad y costo unitario.');
      await load();
      return true;
    } catch (addError) {
      notify('error', 'No se agregó el producto', addError.message);
      return false;
    } finally { setBusy(false); }
  };

  const handleSaveProducts = async (mode, entries) => {
    setBusy(true);
    try {
      if (mode === 'forecast') await saveProductForecast({ year, month, entries });
      else await saveProductWhatIf({ weekStart: data.week.start, entries });
      if (entries.every((entry) => entry.remove)) notify('success', 'Producto retirado', 'Se recalculó el total del cliente.');
      else notify('success', 'Productos guardados', `${entries.length} producto${entries.length === 1 ? '' : 's'} actualizado${entries.length === 1 ? '' : 's'}.`);
      await load();
      return true;
    } catch (productError) {
      notify('error', 'No se guardaron los productos', productError.message);
      return false;
    } finally { setBusy(false); }
  };

  const handleSetProductPlant = async (id, plantCode) => {
    setBusy(true);
    try { await setClientProductPlant(id, { plantCode }); await load(); return true; }
    catch (plantError) { notify('error', 'No se guardó la planta', plantError.message); return false; }
    finally { setBusy(false); }
  };

  const handleSavePlantTarget = async (target) => {
    if (target.year !== year || target.month !== month || loading || busy) return false;
    setBusy(true);
    try {
      const result = await savePlantTarget(target);
      notify('success', result.title, `${monthName(target.month)} de ${target.year} · ${result.target.plant_name} · ${result.target.product_name || "Meta general"}`);
      await load();
      return true;
    }
    catch (targetError) { notify('error', 'No se aplicó el cambio', targetError.message); return false; }
    finally { setBusy(false); }
  };

  const applyLock = async (locking) => {
    setBusy(true);
    try {
      await setForecastLock({ year, month, locked: locking });
      notify('success', locking ? 'Mes cerrado' : 'Mes abierto', `Forecast de ${monthName(month)} ${locking ? 'cerrado' : 'abierto para todos'}.`);
      await load();
      return true;
    } catch (lockError) {
      notify('error', 'No se pudo cambiar el estado', lockError.message);
      return false;
    } finally { setBusy(false); }
  };

  const toggleLock = async () => {
    if (!data.period.is_locked) { setClosing(true); return; }
    const ok = await confirm({
      tone: 'success',
      eyebrow: 'Forecast del mes',
      title: `¿Abrir el forecast de ${monthName(month)} para todos?`,
      message: 'Todos los vendedores podrán volver a modificar su forecast de este mes.',
      note: null,
      confirmLabel: 'Abrir mes'
    });
    if (ok) await applyLock(false);
  };

  const confirmClose = async (reopenAfter) => {
    const ok = await applyLock(true);
    setClosing(false);
    if (ok && reopenAfter) setReopen({ sellerUserId: null, type: 'forecast', key: Date.now() });
  };

  const submitReopen = async (payload) => {
    setBusy(true);
    try {
      const result = await grantUnlock(payload);
      notify('success', 'Captura reabierta', result.title || 'Reapertura creada.');
      setReopen(null);
      await load();
    } finally { setBusy(false); }
  };

  const handleRevoke = async (unlock) => {
    const ok = await confirm({
      tone: 'danger',
      eyebrow: 'Reapertura',
      title: `¿Cerrar ahora la reapertura de ${unlock.sellerName}?`,
      message: unlock.type === 'forecast' ? `Ya no podrá modificar su forecast de ${monthName(month)}.` : `Ya no podrá modificar su what-if de la semana ${weekLabel(unlock.weekStart)}.`,
      note: null,
      confirmLabel: 'Cerrar ahora'
    });
    if (!ok) return;
    setBusy(true);
    try {
      await revokeUnlock(unlock.type, unlock.id);
      notify('success', 'Reapertura cerrada', `${unlock.sellerName} ya no puede modificar esa captura.`);
      await load();
    } catch (revokeError) {
      notify('error', 'No se pudo cerrar', revokeError.message);
      await load();
    } finally { setBusy(false); }
  };

  // Si el año elegido deja el mes fuera de la ventana de consulta, se ajusta al mes permitido más cercano.
  const changePeriod = (nextYear, nextMonth) => {
    let m = nextMonth;
    if (!periodAllowed(nextYear, m, today)) {
      const allowed = Array.from({ length: 12 }, (_, i) => i + 1).filter((candidate) => periodAllowed(nextYear, candidate, today));
      m = allowed.reduce((best, candidate) => (Math.abs(candidate - nextMonth) < Math.abs(best - nextMonth) ? candidate : best), allowed[0] || nextMonth);
    }
    const lastDay = new Date(Date.UTC(nextYear, m, 0)).toISOString().slice(0, 10);
    setYear(nextYear); setMonth(m); setWeek(''); setRangeFrom(`${nextYear}-${String(m).padStart(2, '0')}-01`); setRangeTo(lastDay);
  };
  // Solo la semana actual y las del periodo what-if del mes elegido (el servidor rechaza otras combinaciones).
  const weekOptions = data ? weekOptionsFor(data.currentWeek, data.monthWeeks, data.week.start) : [];
  const lockedByDraft = dirty ? 'Guarda o descarta tus cambios antes de cambiar de periodo' : undefined;
  const thisYear = Number(today.slice(0, 4));
  const years = Array.from({ length: 4 }, (_, i) => thisYear - Math.ceil(READ_WINDOW.before / 12) + i)
    .filter((y) => Array.from({ length: 12 }, (_, i) => i + 1).some((m) => periodAllowed(y, m, today)));

  return (
    <div className={`forecast-page fc ${dirty ? 'has-drafts' : ''}`}>
      <PageHeader
        eyebrow='Planeación comercial'
        title='Forecast y what-if'
        caption='Tu predicción del mes, tu compromiso semanal y lo facturado en Odoo.'
        actions={(
          <div className='fc-period'>
            <label className='fc-field fc-field--inline'>
              <span>Mes</span>
              <select value={month} disabled={dirty} title={lockedByDraft} onChange={(e) => changePeriod(year, Number(e.target.value))}>
                {Array.from({ length: 12 }, (_, i) => <option key={i + 1} value={i + 1} disabled={!periodAllowed(year, i + 1, today)}>{monthName(i + 1)}</option>)}
              </select>
            </label>
            <label className='fc-field fc-field--inline'>
              <span>Año</span>
              <select value={year} disabled={dirty} title={lockedByDraft} onChange={(e) => changePeriod(Number(e.target.value), month)}>
                {years.map((y) => <option key={y} value={y}>{y}</option>)}
              </select>
            </label>
            <label className='fc-field fc-field--inline fc-date-field'>
              <span>Desde</span>
              <input type='date' value={rangeFrom} disabled={dirty} max={rangeTo} onChange={(e) => setRangeFrom(e.target.value)} />
            </label>
            <label className='fc-field fc-field--inline fc-date-field'>
              <span>Hasta</span>
              <input type='date' value={rangeTo} disabled={dirty} min={rangeFrom} onChange={(e) => setRangeTo(e.target.value)} />
            </label>
            <button type='button' className='fc-icon-btn' onClick={() => load()} disabled={loading || dirty} title={lockedByDraft} aria-label='Actualizar datos'><LuRefreshCw aria-hidden='true' /></button>
          </div>
        )}
      />
      {dirty ? <p className='fc-draft-hint' role='note'>Tienes cambios sin guardar: guarda o descarta antes de cambiar de mes o de vista.</p> : null}
      {data?.odoo.realFetchedAt && data.odoo.realAvailable && data.odoo.comparisonAvailable ? <p className='fc-help'>Última sincronización de facturación: {dateTimeLabel(data.odoo.realFetchedAt)}</p> : null}
      {data?.odoo.comparisonAvailable === false ? <p className='fc-warning' role='status'>No se pudo consultar la facturación del periodo comparativo.</p> : null}
      {tab === 'registrar' && data?.odoo.productHistoryAvailable === false ? <p className='fc-warning' role='status'>Odoo no devolvió el historial reciente para completar los productos de los clientes.</p> : null}
      {tab === 'registrar' && data?.odoo.productHistoryTruncated ? <p className='fc-warning' role='status'>Odoo devolvió un historial parcial. Es posible que falten productos de algunos clientes.</p> : null}
      {data?.odoo.realStale ? <p className='fc-warning' role='status'>La facturación lleva más de 5 minutos sin actualizarse. Se muestra la última copia disponible.</p> : null}

      <div className='fc-tabs' role='tablist' aria-label='Forecast'>
        {tabs.map((key) => (
          <button key={key} type='button' role='tab' id={`fc-tab-${key}`} aria-selected={tab === key} aria-controls='fc-tabpanel'
            tabIndex={tab === key ? 0 : -1} disabled={dirty && tab !== key} onKeyDown={onTabKey} onClick={() => setTab(key)}>
            {key === 'registrar' ? <><LuPencilLine aria-hidden='true' /> Registrar</> : <><LuChartColumn aria-hidden='true' /> {key === 'cantidades' ? 'Cantidades' : 'Resumen'}</>}
          </button>
        ))}
      </div>

      {tab !== 'registrar' && canTeam && isSeller ? (
        <div className='fc-scope-switch' role='group' aria-labelledby='fc-scope-label'>
          <span id='fc-scope-label'>Ver:</span>
          <span className='fc-scope-switch__seg'>
            <button type='button' aria-pressed={summaryScope === 'equipo'} onClick={() => setSummaryScope('equipo')}><LuUsers aria-hidden='true' /> Equipo</button>
            <button type='button' aria-pressed={summaryScope === 'mio'} onClick={() => setSummaryScope('mio')}><LuUser aria-hidden='true' /> Solo lo mío</button>
          </span>
        </div>
      ) : null}

      {showTeam && data ? (
        <label className='fc-field fc-field--inline fc-seller-filter'>
          <span>Vendedor</span>
          <select value={sellerFilter} onChange={(e) => setSellerFilter(e.target.value)}>
            <option value=''>Todo el equipo</option>
            {data.sellers.map((s) => <option key={s.id} value={s.id}>{s.name}{s.role === 'admin' ? ' (admin)' : ''}</option>)}
          </select>
        </label>
      ) : null}

      {sessionChanged ? (
        <p className='fc-warning' role='alert'><LuTriangleAlert aria-hidden='true' /> Entraste con otra cuenta en otra pestaña. Recarga la página para ver y capturar con la cuenta correcta.
          <button type='button' className='fc-btn fc-btn--ghost fc-btn--sm' onClick={() => window.location.reload()}>Recargar</button></p>
      ) : null}

      {data && (!data.odoo.linksAvailable || !data.odoo.realAvailable || data.odoo.linksStale || data.odoo.realTruncated) ? (
        <p className='fc-warning' role='status'><LuTriangleAlert aria-hidden='true' />
          {!data.odoo.linksAvailable
            ? 'No pudimos consultar Odoo: solo se muestran los clientes que ya tienen captura. Intenta actualizar en unos minutos.'
            : !data.odoo.realAvailable ? 'No pudimos traer lo facturado desde Odoo; el real aparece en cero por ahora.'
              : data.odoo.linksStale ? 'Odoo no respondió; mostramos la última lista de clientes disponible.'
                : 'Los totales de Real pueden estar incompletos: Odoo devolvió más facturas de las que podemos leer de una vez.'}
        </p>
      ) : null}

      {!data && loading ? <PageSkeleton tiles={4} panels={2} label='Cargando forecast…' /> : null}
      {!data && !loading && error ? (
        <PageState variant='error' boxed title='No pudimos cargar el forecast' text={error}
          action={<button type='button' className='fc-btn fc-btn--primary' onClick={() => load()}>Reintentar</button>} />
      ) : null}

      {data ? (
        <div className={loading ? 'fc-is-loading' : ''} aria-busy={loading || undefined}>
          {error ? <p className='fc-warning' role='alert'>{error}</p> : null}
          <div id='fc-tabpanel' role='tabpanel' aria-labelledby={`fc-tab-${tab}`}>
            {tab === 'registrar' && data.mine && !sessionChanged ? (
              <MyCapture key={`${data.period.year}-${data.period.month}-${data.week.start}`} data={data} mine={data.mine} captureAs={data.mine.name} week={data.week}
                weekOptions={weekOptions} onWeekChange={setWeek} onSave={handleSave} saving={busy} mode={captureMode} onModeChange={setCaptureMode} onDirtyChange={setDirty}
                productCatalog={productCatalog} onAddProduct={handleAddProduct} onSetProductPlant={handleSetProductPlant} onSaveProducts={handleSaveProducts} />
            ) : null}
            {tab === 'registrar' && !data.mine ? (
              <PageState boxed title='Tu cuenta no tiene clientes para capturar' text='Pide a un administrador que vincule tu cuenta con tu usuario de vendedor en Odoo.' />
            ) : null}
            {tab === 'resumen' && showTeam && data.team ? (
              <TeamView data={data} onSelectSeller={setSellerFilter} onToggleLock={toggleLock} busy={busy} onRangeChange={changeComparisonRange} rangeDisabled={dirty || loading}
                onOpenReopen={(preset) => setReopen({ sellerUserId: preset.sellerUserId, type: preset.type, key: Date.now() })} onRevoke={handleRevoke} />
            ) : null}
            {tab === 'resumen' && !showTeam && data.mine ? <SellerSummary data={data} mine={data.mine} onRangeChange={changeComparisonRange} rangeDisabled={dirty || loading} /> : null}
            {tab === 'cantidades' && !sessionChanged ? (
              <div className='fc-summary-view'>
                <QuantitySummary scope={showTeam ? data.team : data.mine} weeks={data.comparisonRange.weeks} catalog={productCatalog}>
                  {viewer.canManage ? <PlantTargetEditor key={`${data.period.year}-${data.period.month}`} catalog={productCatalog} period={data.period}
                    rows={(showTeam ? data.team : data.mine)?.plantSummary || []} onSave={handleSavePlantTarget}
                    busy={busy || loading || data.period.year !== year || data.period.month !== month} /> : null}
                </QuantitySummary>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      {reopen && data ? (
        <ReopenModal key={reopen.key} isOpen onClose={() => setReopen(null)} onSubmit={submitReopen} saving={busy}
          sellers={data.sellers} defaultSellerId={reopen.sellerUserId} defaultType={reopen.type} period={data.period} currentWeek={data.currentWeek} />
      ) : null}

      {closing && data?.team ? (
        <CloseMonthDialog isOpen onClose={() => setClosing(false)} onConfirm={confirmClose} saving={busy}
          period={data.period} sellers={data.team.sellers} partial={Boolean(data.team.filteredSellerId)} />
      ) : null}

      <NotificationModal isOpen={Boolean(toast)} type={toast?.type} title={toast?.title} message={toast?.message} onClose={() => setToast(null)} />
    </div>
  );
}
