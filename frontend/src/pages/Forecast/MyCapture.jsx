import { memo, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { LuArrowDown, LuChevronDown, LuCircleCheck, LuLock, LuSave, LuSearch, LuUndo2, LuUsers } from 'react-icons/lu';
import { ProgressBar, StatusPill } from './ForecastBits';
import { amountPreview, dateTimeLabel, dirtyEntries, filterClients, formatAmountInput, isClientMissing, money, monthName, pctLabel, searchPool, settleDraft, sortClientsByCurrentReal, weekLabel } from './forecastUtils';

const MODES = {
  forecast: { field: 'forecast', has: 'hasForecast', label: 'Forecast del mes' },
  whatif: { field: 'whatIfWeek', has: 'hasWhatIfWeek', label: 'What-if semanal' }
};
const PAGE = 50;

/**
 * Captura propia del vendedor: resumen con lo que falta primero, forecast del mes y what-if de la semana,
 * clientes sin asignación (abiertos a todos) y una barra de guardado fija.
 */
export default function MyCapture({ data, mine, captureAs, week, weekOptions, onWeekChange, onSave, saving, mode, onModeChange, onDirtyChange }) {
  const [filter, setFilter] = useState(() => ((mine.clients || []).some((c) => isClientMissing(c, MODES[mode].has)) ? 'missing' : 'all'));
  const [search, setSearch] = useState('');
  const [drafts, setDrafts] = useState({ forecast: {}, whatif: {} });
  const [invalid, setInvalid] = useState([]);
  const [savedMsg, setSavedMsg] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const [poolKey, setPoolKey] = useState(0); // al cambiar, el bloque sin asignación se reinicia (sin búsqueda)
  const listRef = useRef(null);
  const poolRef = useRef(null);
  const statusRef = useRef(null);
  const config = MODES[mode];
  const status = mode === 'forecast' ? mine.forecastStatus : mine.weekStatus;
  const editable = Boolean(status?.editable);
  const searchId = useId();
  const weekHintId = useId();
  const { period } = data;
  const monthLabel = monthName(period.month);

  const clients = useMemo(() => mine.clients || [], [mine.clients]);
  const pool = useMemo(() => mine.unassignedAvailable || [], [mine.unassignedAvailable]);
  const modeDrafts = drafts[mode];
  // Semana cerrada o futura: no se puede capturar, así que no se marcan faltantes ni se filtra por ellos (X2).
  const hideStatus = mode === 'whatif' && !editable;
  const activeFilter = hideStatus ? 'all' : filter;
  const visible = useMemo(() => sortClientsByCurrentReal(
    filterClients(clients, { filter: activeFilter, search, field: config.has }), mode
  ), [clients, activeFilter, search, config.has, mode]);
  const counts = useMemo(() => ({
    missing: clients.filter((c) => isClientMissing(c, config.has)).length,
    done: clients.filter((c) => c[config.has]).length
  }), [clients, config.has]);
  const pending = useMemo(() => dirtyEntries(modeDrafts, [...clients, ...pool], config.field, config.has), [modeDrafts, clients, pool, config.field, config.has]);
  const changeCount = pending.entries.length + pending.invalid.length;

  // El tablero bloquea cambiar de periodo mientras haya cambios sin guardar.
  useEffect(() => { onDirtyChange?.(changeCount > 0); }, [changeCount, onDirtyChange]);
  useEffect(() => () => onDirtyChange?.(false), [onDirtyChange]);

  const onDraft = useCallback((partnerId, value) => {
    setSavedMsg(''); // K4: el «Guardado ✓» ya no aplica al empezar otro cambio
    setDrafts((current) => ({ ...current, [mode]: { ...current[mode], [partnerId]: value } }));
    setInvalid((list) => (list.includes(partnerId) ? list.filter((id) => id !== partnerId) : list));
  }, [mode]);

  // R5: al salir de un campo vacío vuelve el monto guardado (borrar no elimina la captura).
  const onSettle = useCallback((partnerId) => {
    setDrafts((current) => {
      const next = settleDraft(current[mode], partnerId);
      return next === current[mode] ? current : { ...current, [mode]: next };
    });
  }, [mode]);

  const savedText = (client) => (client?.[config.has] ? formatAmountInput(client[config.field]) : '');
  const discard = () => { setDrafts((current) => ({ ...current, [mode]: {} })); setInvalid([]); };

  const focusAfterSave = (partnerId) => {
    window.requestAnimationFrame(() => {
      const list = listRef.current;
      const target = list?.querySelector(`[data-partner="${partnerId}"] input`)
        || list?.querySelector('.fc-client.is-missing input')
        || list?.querySelector('.fc-client input')
        || statusRef.current;
      target?.focus({ preventScroll: false });
    });
  };

  const save = async () => {
    if (pending.invalid.length) {
      // R4: que el error siempre se vea: sin filtro ni búsqueda, con la fila dentro del límite y el bloque abierto.
      const order = clients.map((c) => c.partnerId);
      const inList = pending.invalid.filter((id) => order.includes(id)).sort((a, b) => order.indexOf(a) - order.indexOf(b));
      const first = inList[0] ?? pending.invalid[0];
      setInvalid(pending.invalid);
      setFilter('all');
      setSearch('');
      if (inList.length) setLimit((n) => Math.max(n, Math.ceil((order.indexOf(first) + 1) / PAGE) * PAGE));
      setPoolKey((k) => k + 1);
      window.requestAnimationFrame(() => window.requestAnimationFrame(() => {
        const input = document.querySelector(`[data-partner="${first}"] input`);
        input?.scrollIntoView({ block: 'center' });
        input?.focus({ preventScroll: true });
      }));
      return;
    }
    if (!pending.entries.length) return;
    const first = pending.entries[0].partnerId;
    const ok = await onSave(mode, pending.entries);
    if (ok) {
      discard();
      setSavedMsg(`Guardado ✓ ${pending.entries.length} cliente${pending.entries.length === 1 ? '' : 's'} · ${dateTimeLabel(new Date())}`);
      focusAfterSave(first);
    }
  };

  const switchMode = (next) => {
    setSavedMsg('');
    onModeChange(next);
    setFilter(clients.some((c) => isClientMissing(c, MODES[next].has)) ? 'missing' : 'all');
    setLimit(PAGE);
  };

  const goToMissing = () => {
    setFilter('missing');
    setSearch('');
    window.requestAnimationFrame(() => {
      const input = listRef.current?.querySelector('.fc-client.is-missing input');
      input?.scrollIntoView({ block: 'center' });
      input?.focus({ preventScroll: true });
    });
  };

  const goToUnassigned = () => {
    const details = poolRef.current?.querySelector('details');
    if (!details) return;
    details.open = true;
    window.requestAnimationFrame(() => {
      details.scrollIntoView({ block: 'start', behavior: 'smooth' });
      details.querySelector('input[type="search"]')?.focus({ preventScroll: true });
    });
  };

  // G1: no hay notificaciones; se dice a quién avisar (solo nombres, los manda el servidor).
  const managersText = mine.managers?.length ? ` Pueden reabrirlo: ${mine.managers.join(', ')}.` : '';
  const closedText = isForecastClosedText(mode, status) + managersText;
  // X1: el resumen sigue a la pestaña activa.
  const isForecast = mode === 'forecast';
  const summary = isForecast
    ? { captured: mine.completeness.captured, total: mine.completeness.total, missing: mine.missing || [], noun: 'con forecast' }
    : { captured: mine.completeness.weekCaptured, total: mine.completeness.total, missing: clients.filter((c) => isClientMissing(c, 'hasWhatIfWeek')), noun: 'con compromiso' };
  const missingCount = isForecast ? mine.missingCount : summary.missing.length;
  const summaryPct = summary.total ? Math.round((summary.captured / summary.total) * 1000) / 10 : null;
  return (
    <div className={`fc-mine ${changeCount ? 'has-changes' : ''}`}>
      <section className={`fc-card fc-summary ${missingCount && !hideStatus ? 'has-missing' : 'is-complete'}`} aria-labelledby={`${searchId}-sum`}>
        <h2 id={`${searchId}-sum`} className='sr-only'>Resumen de tu captura</h2>
        <p className='fc-capture-as'>Capturando como <strong>{captureAs}</strong>: solo tus clientes y tus cantidades.</p>
        <div className='fc-summary__pills'>
          <span><span className='fc-eyebrow'>Forecast de {monthLabel}</span><StatusPill status={mine.forecastStatus} /></span>
          <span><span className='fc-eyebrow'>What-if · semana {weekLabel(week.start)}</span><StatusPill status={mine.weekStatus} kind='week' /></span>
        </div>
        {!summary.total ? <p className='fc-summary__line'><strong>Aún no tienes clientes vinculados.</strong> Avisa a un administrador.</p> : <p className='fc-summary__line'>
          {isForecast
            ? <strong>Capturaste {summary.captured} de {summary.total}</strong>
            : <strong>{hideStatus ? 'Semana cerrada: ' : ''}{summary.captured} de {summary.total} {summary.noun}</strong>}
          {hideStatus ? null : missingCount ? <> · <span className='fc-missing-text'>faltan {missingCount}</span></> : <> · <span className='fc-done-text'>¡completo!</span></>}
        </p>}
        {summary.total ? <ProgressBar value={summaryPct} label={isForecast ? 'Clientes con forecast capturado' : 'Clientes con compromiso esta semana'} tone={missingCount && !hideStatus ? 'mid' : 'good'} /> : null}
        {missingCount && !hideStatus ? (
          <>
            <p className='fc-summary__missing'>Faltan: {summary.missing.slice(0, 3).map((m) => m.name).join(', ')}{missingCount > 3 ? ` y ${missingCount - 3} más` : ''}</p>
            {editable
              ? <button type='button' className='fc-btn fc-btn--primary fc-summary__go' onClick={goToMissing}><LuArrowDown aria-hidden='true' /> Ir a lo que falta</button>
              : <p className='fc-summary__closed' role='note'><LuLock aria-hidden='true' /> {closedText}</p>}
          </>
        ) : null}
      </section>

      <section className='fc-card fc-capture' aria-labelledby={`${searchId}-cap`}>
        <h2 id={`${searchId}-cap`} className='sr-only'>Capturar {config.label.toLowerCase()}</h2>
        <header className='fc-capture__head'>
          <div className='fc-segment' role='group' aria-label='Qué vas a capturar'>
            {Object.entries(MODES).map(([key, item]) => (
              <button key={key} type='button' aria-pressed={mode === key} onClick={() => switchMode(key)} disabled={changeCount > 0 && mode !== key}>{item.label}</button>
            ))}
          </div>
          {mode === 'whatif' ? (
            <label className='fc-field fc-field--inline'>
              <span>Semana</span>
              <select value={week.start} onChange={(e) => onWeekChange(e.target.value)} disabled={changeCount > 0} aria-describedby={changeCount > 0 ? weekHintId : undefined}>
                {weekOptions.map((option) => <option key={option} value={option}>{weekLabel(option)}{option === data.currentWeek ? ' (actual)' : ''}</option>)}
              </select>
            </label>
          ) : null}
        </header>
        {changeCount > 0 ? <p id={weekHintId} className='fc-help'>Guarda o descarta tus cambios para cambiar de pestaña, semana o mes.</p> : null}
        {mode === 'whatif' ? (
          <p className='fc-help'>Semana {weekLabel(week.start)}: {mine.completeness.weekCaptured} de {mine.completeness.total} clientes con compromiso.</p>
        ) : null}
        {!editable ? <p className='fc-locked-note' role='note'><LuLock aria-hidden='true' /> {status?.state === 'future' ? 'Esta semana todavía no empieza.' : closedText}</p> : null}

        <div className='fc-toolbar'>
          {hideStatus ? null : <div className='fc-filter' role='group' aria-label='Filtrar clientes'>
            <button type='button' aria-pressed={filter === 'missing'} className='is-missing' onClick={() => { setFilter('missing'); setLimit(PAGE); }}>Faltan <b className='fc-num'>{counts.missing}</b></button>
            <button type='button' aria-pressed={filter === 'done'} onClick={() => { setFilter('done'); setLimit(PAGE); }}>Capturados <b className='fc-num'>{counts.done}</b></button>
            <button type='button' aria-pressed={filter === 'all'} onClick={() => { setFilter('all'); setLimit(PAGE); }}>Todos <b className='fc-num'>{clients.length}</b></button>
          </div>}
          <label className='fc-search' htmlFor={searchId}>
            <LuSearch aria-hidden='true' />
            <span className='sr-only'>Buscar cliente</span>
            <input id={searchId} type='search' value={search} onChange={(e) => setSearch(e.target.value)} placeholder='Buscar cliente' />
          </label>
          {pool.length ? <button type='button' className='fc-btn fc-btn--ghost fc-unassigned-shortcut' onClick={goToUnassigned}><LuUsers aria-hidden='true' /> Sin asignar <b className='fc-num'>{pool.length}</b></button> : null}
        </div>
        <p ref={statusRef} tabIndex={-1} className={`fc-saved ${savedMsg ? 'is-visible' : ''}`} role='status' aria-live='polite'>{savedMsg}</p>

        {visible.length ? (
          <>
            <ul className='fc-client-list' ref={listRef}>
              {visible.slice(0, limit).map((client) => {
                const value = modeDrafts[client.partnerId];
                const saved = savedText(client);
                return (
                  <ClientRow key={client.partnerId} client={client} mode={mode} monthLabel={monthLabel}
                    value={value !== undefined ? value : saved} onDraft={onDraft} onSettle={onSettle} readOnly={!editable || saving} hideStatus={hideStatus}
                    invalid={invalid.includes(client.partnerId)} dirty={value !== undefined && value.trim() !== '' && value !== saved} />
                );
              })}
            </ul>
            {visible.length > limit ? (
              <button type='button' className='fc-btn fc-btn--ghost fc-more' onClick={() => setLimit((n) => n + PAGE)}>Ver más ({visible.length - limit})</button>
            ) : null}
          </>
        ) : (
          <div className='fc-empty' ref={listRef}>
            <LuCircleCheck aria-hidden='true' />
            <p>{activeFilter === 'missing' ? '¡No te falta ningún cliente!' : clients.length ? 'Ningún cliente coincide con la búsqueda.' : 'Todavía no tienes clientes vinculados en Odoo.'}</p>
            {activeFilter !== 'all' ? <button type='button' className='fc-btn fc-btn--ghost' onClick={() => setFilter('all')}>Ver todos</button> : null}
          </div>
        )}
      </section>

      {pool.length ? (
        <div ref={poolRef} className='fc-pool-anchor'>
          <UnassignedPool key={poolKey} pool={pool} mode={mode} drafts={modeDrafts} onDraft={onDraft} onSettle={onSettle}
            readOnly={!editable || saving} invalid={invalid} monthLabel={monthLabel} />
        </div>
      ) : null}

      <div className={`fc-savebar ${changeCount ? 'is-visible' : ''}`} role='region' aria-label='Cambios sin guardar' hidden={!changeCount}>
        <p>{changeCount} cambio{changeCount === 1 ? '' : 's'} sin guardar{pending.invalid.length ? ` · ${pending.invalid.length} con cantidad inválida` : ''}</p>
        <button type='button' className='fc-btn fc-btn--ghost' onClick={discard} disabled={saving}><LuUndo2 aria-hidden='true' /> Descartar</button>
        <button type='button' className='fc-btn fc-btn--primary' onClick={save} disabled={saving || !editable}><LuSave aria-hidden='true' /> {saving ? 'Guardando…' : 'Guardar'}</button>
      </div>
    </div>
  );
}

const ClientRow = memo(function ClientRow({ client, mode, monthLabel, value, onDraft, onSettle, readOnly, invalid, dirty, hideStatus }) {
  const rowId = useId();
  const inputId = `${rowId}-input`;
  const nameId = `${rowId}-name`;
  const labelId = `${rowId}-label`;
  const errorId = `${rowId}-error`;
  const has = mode === 'forecast' ? client.hasForecast : client.hasWhatIfWeek;
  const isMissing = !hideStatus && isClientMissing(client, mode === 'forecast' ? 'hasForecast' : 'hasWhatIfWeek');
  // P1: el aviso «borrar no elimina lo guardado» aparece justo bajo el campo, solo mientras está vacío.
  const keepsSaved = has && !readOnly && !String(value ?? '').trim();
  return (
    <li className={`fc-client ${isMissing ? 'is-missing' : 'is-done'} ${dirty ? 'is-dirty' : ''}`} data-partner={client.partnerId}>
      <div className='fc-client__name'>
        <strong id={nameId}>{client.name}</strong>
        <span className='fc-tags'>
          {isMissing ? <em className='fc-tag fc-tag--missing'>Falta</em> : has ? <em className='fc-tag fc-tag--done'>Capturado</em> : null}
          {client.unassigned ? <em className='fc-tag'>Sin asignación</em> : null}
          {!client.linked && !client.unassigned ? <em className='fc-tag'>Ya no vinculado</em> : null}
        </span>
      </div>
      <div className='fc-amount'>
        <label htmlFor={inputId} id={labelId}>{mode === 'forecast' ? `Forecast ${monthLabel.toLowerCase()} (MXN)` : 'Me comprometo a (MXN)'}</label>
        <span className='fc-amount__box'>
          <b aria-hidden='true'>$</b>
          <input id={inputId} inputMode='decimal' autoComplete='off' value={value} placeholder='Escribe monto'
            onChange={(e) => onDraft(client.partnerId, e.target.value)} onBlur={() => onSettle(client.partnerId)} readOnly={readOnly}
            aria-labelledby={`${nameId} ${labelId}`} aria-invalid={invalid || undefined} aria-describedby={invalid || keepsSaved ? errorId : undefined} />
          <span className='fc-amount__suffix' aria-hidden='true'>MXN</span>
        </span>
        {invalid ? <small id={errorId} className='fc-input-error'>Escribe una cantidad válida, por ejemplo 125,000</small>
          : keepsSaved ? <small id={errorId} className='fc-amount__hint'>Si lo dejas vacío se conserva lo guardado; escribe otra cantidad para cambiarlo.</small>
            : <AmountPreview value={value} dirty={dirty} />}
      </div>
      {mode === 'forecast' ? (
        <div className='fc-client__metric'>
          <span>Actual del mes <b className='fc-num'>{money(client.realMonth)}</b></span>
          <ProgressBar value={client.pctForecast} label={`% del forecast de ${client.name}`} size='sm' />
          <small className='fc-num'>{pctLabel(client.pctForecast)} del forecast</small>
        </div>
      ) : (
        <div className='fc-client__metric'>
          <span>Actual semana <b className='fc-num'>{money(client.realWeek)}</b></span>
          <ProgressBar value={client.pctWeek} label={`Real de la semana contra compromiso de ${client.name}`} size='sm' />
          <small>Forecast del mes: <b className='fc-num'>{money(client.forecast)}</b></small>
        </div>
      )}
    </li>
  );
});

function UnassignedPool({ pool, mode, drafts, onDraft, onSettle, readOnly, invalid, monthLabel }) {
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);
  const searchId = useId();
  const found = searchPool(pool, search, 30);
  // K1: los clientes con error siempre se pintan (aunque queden fuera de los primeros 30) para poder enfocarlos.
  const invalidRows = pool.filter((client) => invalid.includes(client.partnerId) && !found.items.includes(client));
  const items = [...invalidRows, ...found.items];
  const { total, hidden } = found;
  const hasInvalid = invalidRows.length > 0 || pool.some((client) => invalid.includes(client.partnerId));
  return (
    <details className='fc-card fc-pool' open={open || hasInvalid} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>
        <span className='fc-pool__icon' aria-hidden='true'><LuUsers /></span>
        <span><strong>Clientes sin asignación (todos pueden capturarlos)</strong>
          <small>{pool.length} cliente{pool.length === 1 ? '' : 's'} sin vendedor asignado en Odoo. Cualquier vendedor puede capturarlos; al guardar, el cliente pasa a tu lista y cuenta en tu avance.</small></span>
        <LuChevronDown className='fc-chevron' aria-hidden='true' />
      </summary>
      <label className='fc-search' htmlFor={searchId}>
        <LuSearch aria-hidden='true' />
        <span className='sr-only'>Buscar cliente sin asignación</span>
        <input id={searchId} type='search' value={search} onChange={(e) => setSearch(e.target.value)} placeholder='Buscar cliente sin asignación' />
      </label>
      <ul className='fc-pool__list'>
        {items.map((client) => (
          <PoolRow key={client.partnerId} client={client} value={drafts[client.partnerId] ?? ''} readOnly={readOnly}
            invalid={invalid.includes(client.partnerId)} onDraft={onDraft} onSettle={onSettle}
            label={mode === 'forecast' ? `Forecast ${monthLabel.toLowerCase()} (MXN)` : 'Compromiso semana (MXN)'} />
        ))}
      </ul>
      {hidden ? <p className='fc-help'>Mostrando {items.length} de {total}. Busca por nombre para encontrar otros.</p> : null}
      {!total ? <p className='fc-help'>Ningún cliente coincide con la búsqueda.</p> : null}
    </details>
  );
}

const PoolRow = memo(function PoolRow({ client, value, onDraft, onSettle, readOnly, invalid, label }) {
  const rowId = useId();
  const inputId = `${rowId}-input`;
  const nameId = `${rowId}-name`;
  const labelId = `${rowId}-label`;
  const errorId = `${rowId}-error`;
  return (
    <li className={`fc-pool__row ${value ? 'is-dirty' : ''}`} data-partner={client.partnerId}>
      <strong id={nameId}>{client.name}</strong>
      <div className='fc-amount fc-amount--compact'>
        <label htmlFor={inputId} id={labelId}>{label}</label>
        <span className='fc-amount__box'>
          <b aria-hidden='true'>$</b>
          <input id={inputId} inputMode='decimal' autoComplete='off' value={value} placeholder='Escribe monto'
            onChange={(e) => onDraft(client.partnerId, e.target.value)} onBlur={() => onSettle(client.partnerId)} readOnly={readOnly}
            aria-labelledby={`${nameId} ${labelId}`} aria-invalid={invalid || undefined} aria-describedby={invalid ? errorId : undefined} />
          <span className='fc-amount__suffix' aria-hidden='true'>MXN</span>
        </span>
        {invalid ? <small id={errorId} className='fc-input-error'>Escribe una cantidad válida, por ejemplo 125,000</small> : <AmountPreview value={value} dirty={Boolean(value)} />}
      </div>
    </li>
  );
});

/** G4: mientras se escribe, muestra la cantidad con separadores (sin mover el cursor del campo). */
function AmountPreview({ value, dirty }) {
  const text = dirty ? amountPreview(value) : '';
  return text ? <small className='fc-amount__preview' aria-hidden='true'>{text}</small> : null;
}

/** G1: texto de captura cerrada (sin botón: no hay sistema de avisos). */
function isForecastClosedText(mode, status) {
  if (mode === 'forecast') {
    return status?.reason === 'ended'
      ? 'Este mes ya terminó. Avisa a un administrador para que lo reabra para ti.'
      : 'Este mes está cerrado. Avisa a un administrador para que lo reabra para ti.';
  }
  return 'Esta semana ya terminó. Avisa a un administrador para que la reabra para ti.';
}

