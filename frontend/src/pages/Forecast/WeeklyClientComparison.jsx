import HorizontalScroll from './HorizontalScroll';
import { useEffect, useState } from 'react';
import { LuSearch } from 'react-icons/lu';
import { isoWeekLabel, money } from './forecastUtils';

const searchText = (value) => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

export default function WeeklyClientComparison({ clients = [], range, onRangeChange, disabled = false }) {
  const [conceptFilter, setConceptFilter] = useState('all');
  const [clientSearch, setClientSearch] = useState('');
  const [from, setFrom] = useState(range?.from || '');
  const [to, setTo] = useState(range?.to || '');
  useEffect(() => { setFrom(range?.from || ''); setTo(range?.to || ''); }, [range?.from, range?.to]);
  const rows = clients.filter((client) => client.weeklyComparison?.length);
  if (!rows.length) return null;
  const visibleRows = clientSearch ? rows.filter((client) => searchText(client.name).includes(searchText(clientSearch))) : rows;
  const weeks = range?.weeks || rows[0].weeklyComparison.map((week) => week.weekStart);
  return (
    <section className='fc-card fc-weekly-matrix' aria-labelledby='fc-weekly-matrix-title'>
      <header className='fc-card__head'>
        <div>
          <span className='fc-eyebrow'>Comparativo personalizado</span>
          <h2 id='fc-weekly-matrix-title'>Actual, forecast y what-if por semana</h2>
          <p className='fc-help'>{range?.from} a {range?.to}. Se incluye toda semana que toca el rango seleccionado.</p>
        </div>
      </header>
      {onRangeChange ? (
        <form className='fc-weekly-range' onSubmit={(event) => { event.preventDefault(); if (from && to && from <= to) onRangeChange(from, to); }}>
          <strong>Filtrar fechas y semanas:</strong>
          <label className='fc-field fc-field--inline fc-date-field'><span>Desde</span><input type='date' value={from} max={to || undefined} disabled={disabled} onChange={(event) => setFrom(event.target.value)} /></label>
          <label className='fc-field fc-field--inline fc-date-field'><span>Hasta</span><input type='date' value={to} min={from || undefined} disabled={disabled} onChange={(event) => setTo(event.target.value)} /></label>
          <button type='submit' className='fc-btn fc-btn--primary fc-btn--sm' disabled={disabled || !from || !to || from > to || (from === range?.from && to === range?.to)}>Aplicar rango</button>
        </form>
      ) : null}
      <div className='fc-weekly-tools'>
        <label className='fc-weekly-search'><span>Buscar cliente</span><span className='fc-weekly-search__box'><LuSearch aria-hidden='true' /><input type='search' value={clientSearch} onChange={(event) => setClientSearch(event.target.value)} placeholder='Nombre del cliente…' /></span></label>
        <div className='fc-weekly-filters' role='group' aria-label='Filtrar conceptos del comparativo semanal'>
          <span>Mostrar por semana:</span>
          {[['all', 'Todos'], ['actual', 'Actual'], ['forecast', 'Forecast'], ['whatIf', 'What-if']].map(([value, label]) => (
            <button key={value} type='button' aria-pressed={conceptFilter === value} onClick={() => setConceptFilter(value)}>{label}</button>
          ))}
        </div>
      </div>
      <HorizontalScroll label="Comparativo semanal por cliente">
        <table className='fc-table fc-weekly-table'>
          <thead><tr><th scope='col'>Cliente / concepto</th>{weeks.map((week) => <th key={week} scope='col' title={week}>{isoWeekLabel(week)}</th>)}</tr></thead>
          <tbody>
            {visibleRows.map((client) => {
              const byWeek = new Map(client.weeklyComparison.map((item) => [item.weekStart, item]));
              const concepts = conceptFilter === 'all' ? ['actual', 'forecast', 'whatIf'] : [conceptFilter];
              return concepts.map((concept, index) => (
                <tr key={`${client.partnerId}-${concept}`} className={index === 0 ? 'is-client-start' : ''}>
                  <th scope='row'>{index === 0 ? <strong>{client.name}</strong> : null}<span>{concept === 'actual' ? 'Actual' : concept === 'forecast' ? 'Forecast' : 'What-if'}</span></th>
                  {weeks.map((week) => <td key={week}>{money(byWeek.get(week)?.[concept] || 0)}</td>)}
                </tr>
              ));
            })}
            {!visibleRows.length ? <tr><td className='fc-weekly-no-results' colSpan={weeks.length + 1}>No encontramos clientes con “{clientSearch}”.</td></tr> : null}
          </tbody>
        </table>
      </HorizontalScroll>
    </section>
  );
}
