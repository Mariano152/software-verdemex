import { useState } from 'react';
import { PlantCapacityChart } from './ForecastCharts';
import { weekLabel } from './forecastUtils';

const format = new Intl.NumberFormat('es-MX', { maximumFractionDigits: 6 });
const display = (value) => value == null ? '—' : format.format(value);
const manualKey = (name) => name.trim().normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/\s+/g, ' ');

export default function QuantitySummary({ scope, weeks = [], catalog }) {
  const [selectedUnit, setSelectedUnit] = useState('');
  const [selectedProduct, setSelectedProduct] = useState('');
  const captured = scope?.quantities || [];
  const plants = scope?.plantSummary || [];
  const capturedIds = new Set(captured.map((row) => JSON.parse(row.key)[0]));
  const catalogRows = [
    ...(catalog.products || []).map((product) => ({ id: Number(product.id), name: product.name, code: product.code, source: 'Odoo' })),
    ...(catalog.manualProducts || []).map((name) => ({ id: `manual:${manualKey(name)}`, name, source: 'Manual' }))
  ];
  const products = [
    ...captured.map((row) => ({ ...row, ...catalogRows.find((item) => item.id === JSON.parse(row.key)[0]), key: row.key })),
    ...catalogRows.filter((row) => !capturedIds.has(row.id)).map((row) => ({ ...row, key: String(row.id), weekly: {} }))
  ].sort((a, b) => a.name.localeCompare(b.name, 'es'));
  const units = new Map([
    ...captured.map((row) => [row.unit, row.unitName]),
    ...plants.map((row) => [row.uomCode, row.uomName])
  ]);
  const rows = products.filter((row) => !selectedUnit || row.unit === selectedUnit);
  const active = rows.find((row) => row.key === selectedProduct) || rows.find((row) => row.unit) || rows[0];
  const bars = active ? [
    { label: 'Forecast mensual', value: active.forecast },
    ...weeks.map((week) => ({ label: `What-if · ${weekLabel(week)}`, value: active.weekly[week] }))
  ] : [];
  const max = Math.max(1, ...bars.map((bar) => bar.value ?? 0));

  return <>
    <section className='fc-card fc-plant-targets'>
      <h2>Cantidades por producto</h2>
      <p className='fc-help'>El Forecast corresponde al mes seleccionado. Cada columna de What-if corresponde a una semana del rango Desde / Hasta.</p>
      <label className='fc-field fc-field--inline'>
        <span>Unidad de medida</span>
        <select value={selectedUnit} onChange={(event) => setSelectedUnit(event.target.value)}>
          <option value=''>Todas</option>
          {[...units].map(([code, label]) => <option key={code} value={code}>{label}</option>)}
        </select>
      </label>
      {rows.length ? <div className='fc-table-wrap table-scroll' style={{ overflowX: 'auto' }} role='region' aria-label='Cantidades por producto' tabIndex={0}>
        <table className='fc-table'>
          <thead><tr><th scope='col'>Producto</th><th scope='col'>UDM</th><th scope='col'>Forecast mensual</th>
            {weeks.map((week) => <th scope='col' key={week}>What-if · {weekLabel(week)}</th>)}</tr></thead>
          <tbody>{rows.map((row) => <tr key={row.key}><th scope='row'>{row.code ? `${row.code} · ` : ''}{row.name}{row.source === 'Manual' ? ' · Manual' : ''}</th>
            <td>{row.unitName || '—'}</td><td>{display(row.forecast)}</td>
            {weeks.map((week) => <td key={week}>{display(row.weekly[week])}</td>)}</tr>)}</tbody>
        </table>
      </div> : <p className='fc-help'>Sin productos para esta selección.</p>}
    </section>
    {active ? <section className='fc-card fc-chart'>
      <header className='fc-chart__head'><h3>Forecast y What-if por producto</h3></header>
      <label className='fc-field fc-field--inline'><span>Producto</span>
        <select value={active.key} onChange={(event) => setSelectedProduct(event.target.value)}>
          {rows.map((row) => <option key={row.key} value={row.key}>{row.code ? `${row.code} · ` : ''}{row.name}{row.unitName ? ` · ${row.unitName}` : ''}</option>)}
        </select>
      </label>
      {bars.every(({ value }) => value == null) ? <p className='fc-help'>Sin captura para este producto en el periodo.</p> :
        <div className='fc-plant-chart'>
          {bars.map(({ label, value }, index) => <div key={label} className='fc-bars__line'>
            <i aria-hidden='true' className={index ? 'is-whatif' : 'is-forecast'} style={{ width: `${(value ?? 0) / max * 100}%` }} />
            <small>{label} · {display(value)} {active.unitName}</small>
          </div>)}
        </div>}
    </section> : null}
    <PlantCapacityChart rows={plants.filter((row) => !selectedUnit || row.uomCode === selectedUnit)} />
  </>;
}
