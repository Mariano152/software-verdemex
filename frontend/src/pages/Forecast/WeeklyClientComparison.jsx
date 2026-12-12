import { isoWeekLabel, money } from './forecastUtils';

export default function WeeklyClientComparison({ clients = [], range }) {
  const rows = clients.filter((client) => client.weeklyComparison?.length);
  if (!rows.length) return null;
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
      <div className='fc-table-wrap table-scroll' role='region' aria-label='Comparativo semanal por cliente' tabIndex={0}>
        <table className='fc-table fc-weekly-table'>
          <thead><tr><th scope='col'>Cliente / concepto</th>{weeks.map((week) => <th key={week} scope='col' title={week}>{isoWeekLabel(week)}</th>)}</tr></thead>
          <tbody>
            {rows.map((client) => {
              const byWeek = new Map(client.weeklyComparison.map((item) => [item.weekStart, item]));
              return ['actual', 'forecast', 'whatIf'].map((concept, index) => (
                <tr key={`${client.partnerId}-${concept}`} className={index === 0 ? 'is-client-start' : ''}>
                  <th scope='row'>{index === 0 ? <strong>{client.name}</strong> : null}<span>{concept === 'actual' ? 'Actual' : concept === 'forecast' ? 'Forecast' : 'What-if'}</span></th>
                  {weeks.map((week) => <td key={week}>{money(byWeek.get(week)?.[concept] || 0)}</td>)}
                </tr>
              ));
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
