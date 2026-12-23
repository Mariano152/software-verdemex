import { useState } from 'react';
import { PlantCapacityChart } from './ForecastCharts';
import { weekLabel } from './forecastUtils';

const format = new Intl.NumberFormat('es-MX', { maximumFractionDigits: 6 });
const display = (value) => value == null ? '—' : format.format(value);

export default function QuantitySummary({ scope, week, realAvailable }) {
  const [selectedUnit, setSelectedUnit] = useState('');
  const products = scope?.quantities || [];
  const plants = scope?.plantSummary || [];
  const units = new Map([
    ...products.map((row) => [row.unit, row.unitName]),
    ...plants.map((row) => [row.uomCode, row.uomName])
  ]);
  const unit = units.has(selectedUnit) ? selectedUnit : units.keys().next().value;
  const rows = products.filter((row) => row.unit === unit);
  const top = [...rows].filter((row) => row.forecast > 0 || row.actual > 0)
    .sort((a, b) => Math.max(b.forecast, b.actual) - Math.max(a.forecast, a.actual)).slice(0, 8);
  const max = Math.max(1, ...top.map((row) => Math.max(row.forecast, row.actual)));

  return <>
    <section className='fc-card fc-plant-targets'>
      <h2>Cantidades por producto</h2>
      <p className='fc-help'>Forecast y facturación del mes. What-if de la semana {weekLabel(week)}. Los productos manuales no se vinculan automáticamente con facturas.</p>
      {units.size ? <label className='fc-field fc-field--inline'>
        <span>Unidad de medida</span>
        <select value={unit} onChange={(event) => setSelectedUnit(event.target.value)}>
          {[...units].map(([code, label]) => <option key={code} value={code}>{label}</option>)}
        </select>
      </label> : null}
      {!realAvailable ? <p className='fc-help'>Facturación de Odoo no disponible para el periodo.</p> : null}
      {rows.length ? <div className='fc-table-wrap table-scroll' role='region' aria-label='Cantidades por producto' tabIndex={0}>
        <table className='fc-table'>
          <thead><tr><th scope='col'>Producto</th><th scope='col'>Forecast</th><th scope='col'>Real facturado</th><th scope='col'>What-if semanal</th></tr></thead>
          <tbody>{rows.map((row) => <tr key={row.key}><th scope='row'>{row.name}</th><td>{display(row.forecast)}</td><td>{display(realAvailable ? row.actual : null)}</td><td>{display(row.commitment)}</td></tr>)}</tbody>
        </table>
      </div> : <p className='fc-help'>Sin cantidades por producto para esta selección.</p>}
    </section>
    {top.length ? <section className='fc-card fc-chart'>
      <header className='fc-chart__head'><h3>Productos con mayor cantidad · {units.get(unit)}</h3></header>
      <div className='fc-plant-chart'>
        {top.map((row) => <div key={row.key} className='fc-plant-chart__row'>
          <strong>{row.name}</strong>
          {[['Forecast', row.forecast, 'is-forecast'], ['Real facturado', realAvailable ? row.actual : null, 'is-real']].map(([label, value, style]) =>
            <div key={label} className='fc-bars__line'>
              <i aria-hidden='true' className={style} style={{ width: `${Math.max(0, value ?? 0) / max * 100}%` }} />
              <small>{label} {display(value)}</small>
            </div>
          )}
        </div>)}
      </div>
    </section> : null}
    <PlantCapacityChart rows={plants.filter((row) => row.uomCode === unit)} />
  </>;
}
