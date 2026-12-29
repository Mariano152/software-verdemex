import HorizontalScroll from './HorizontalScroll';
import { useState } from 'react';
import { PlantCapacityChart } from './ForecastCharts';
import { compactQuantity, exactQuantity, manualProductKey, weekLabel } from './forecastUtils';

const quantityCell = (value) => <span title={exactQuantity(value)}>{compactQuantity(value)}</span>;

export default function QuantitySummary({ scope, weeks = [], catalog }) {
  const [selectedUnit, setSelectedUnit] = useState('');
  const [selectedProduct, setSelectedProduct] = useState('');
  const captured = scope?.quantities || [];
  const plants = scope?.plantSummary || [];
  const capturedIds = new Set(captured.map((row) => JSON.parse(row.key)[0]));
  const catalogRows = [
    ...(catalog.products || []).map((product) => ({ id: Number(product.id), name: product.name, code: product.code, source: 'Odoo' })),
    ...(catalog.manualProducts || []).map((name) => ({ id: manualProductKey(name), name, source: 'Manual' }))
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
  const bars = weeks.map(week => ({ label: weekLabel(week), value: active?.weekly[week] }));
  const max = Math.max(0, ...bars.map(bar => bar.value ?? 0)) || 1;

  const productTable = (
    <section className='fc-card fc-plant-targets'>
      <h2>Cantidades por producto</h2>
      <p className='fc-help'>Forecast mensual y compromisos por semana. El guion indica que falta la captura.</p>
      {rows.length ? <HorizontalScroll label="Cantidades por producto">
        <table className='fc-table'>
          <thead><tr><th scope='col'>Producto</th><th scope='col'>UDM</th><th scope='col'>Forecast</th>
            {weeks.map((week) => <th scope='col' key={week} aria-label={`What-if del ${weekLabel(week)}`}>{weekLabel(week)}</th>)}</tr></thead>
          <tbody>{rows.map((row) => <tr key={row.key}><th scope='row'>{row.code ? `${row.code} · ` : ''}{row.name}{row.source === 'Manual' ? ' · Manual' : ''}</th>
            <td>{row.unit || '—'}</td><td>{quantityCell(row.forecast)}</td>
            {weeks.map((week) => <td key={week}>{quantityCell(row.weekly[week])}</td>)}</tr>)}</tbody>
        </table>
      </HorizontalScroll> : <p className='fc-help'>Sin productos para esta selección.</p>}
    </section>
  );
  return <>
    <section className='fc-card fc-plant-targets'>
      <label className='fc-field fc-field--inline'>
        <span>Unidad de medida</span>
        <select value={selectedUnit} onChange={(event) => setSelectedUnit(event.target.value)}>
          <option value=''>Todas</option>
          {[...units].map(([code, label]) => <option key={code} value={code}>{label}</option>)}
        </select>
      </label>
    </section>
    <PlantCapacityChart rows={plants.filter((row) => !selectedUnit || row.uomCode === selectedUnit)} />
    {active ? <section className='fc-card fc-chart'>
      <header className='fc-chart__head'><h3>Compromisos semanales por producto</h3></header>
      <label className='fc-field fc-field--inline'><span>Producto</span>
        <select value={active.key} onChange={(event) => setSelectedProduct(event.target.value)}>
          {rows.map((row) => <option key={row.key} value={row.key}>{row.code ? `${row.code} · ` : ''}{row.name}{row.unitName ? ` · ${row.unitName}` : ''}</option>)}
        </select>
      </label>
      <p className="fc-help">Forecast mensual: <strong>{exactQuantity(active.forecast)} {active.unitName}</strong></p>
      {bars.every(bar => bar.value == null) ? <p className="fc-help">Sin compromisos semanales para este producto.</p> :
        <>
          <p className="fc-help">Cada barra muestra la cantidad comprometida (What-if) esa semana. El guion indica que falta la captura.</p>
          <HorizontalScroll label="Compromisos semanales">
            <div className="fc-week-bars">
              {bars.map(({ label, value }, i) => <div key={weeks[i]}>
                <span>{label}</span>
                <div aria-hidden="true"><i style={{ height: (value ?? 0) / max * 100 + '%' }} /></div>
                <strong>{exactQuantity(value)}</strong>
              </div>)}
            </div>
          </HorizontalScroll>
        </>}
    </section> : null}
    {productTable}
  </>;
}
