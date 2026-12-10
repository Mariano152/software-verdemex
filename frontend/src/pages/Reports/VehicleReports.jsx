import React from 'react';
import { LuArrowLeft, LuTruck } from 'react-icons/lu';
import { Link } from 'react-router-dom';
import { mockVehicles } from '../../data/mockData';
import './Reports.css';

const VehicleReports = () => {
  const totalCapacity = mockVehicles.reduce((sum, v) => sum + v.capacity, 0);
  const totalMileage = mockVehicles.reduce((sum, v) => sum + v.mileage, 0);
  const averageMileage = mockVehicles.length > 0 ? (totalMileage / mockVehicles.length).toFixed(0) : 0;

  return (
    <div className="report-page">
      <div className="report-header">
        <div>
          <h1><LuTruck aria-hidden="true" className="report-title-icon" /> Reporte de Vehículos</h1>
          <p className="subtitle">Análisis detallado de la flota</p>
        </div>
        <Link to="/analytics" className="btn btn-secondary">
          <LuArrowLeft aria-hidden="true" /> Volver a Análisis
        </Link>
      </div>

      {/* STATS */}
      <div className="report-stats">
        <div className="stat-box">
          <span className="stat-label">Total Vehículos</span>
          <p className="stat-value vx-num">{mockVehicles.length.toLocaleString('es-MX')}</p>
        </div>
        <div className="stat-box">
          <span className="stat-label">Capac. Combinada</span>
          <p className="stat-value">{(totalCapacity / 1000).toFixed(0)}T</p>
        </div>
        <div className="stat-box">
          <span className="stat-label">Km Acumulados</span>
          <p className="stat-value">{(totalMileage / 1000).toFixed(0)}k</p>
        </div>
        <div className="stat-box">
          <span className="stat-label">Km Promedio</span>
          <p className="stat-value">{(averageMileage / 1000).toFixed(0)}k</p>
        </div>
      </div>

      {/* TABLE */}
      <div className="report-table-container table-scroll" tabIndex={0} role="region" aria-label="Reporte de vehículos">
        <table className="report-table">
          <thead>
            <tr>
              <th>Placa</th>
              <th>Modelo</th>
              <th>Tipo</th>
              <th>Estado</th>
              <th>Km</th>
              <th>Combustible</th>
              <th>Capacidad</th>
              <th>Año</th>
            </tr>
          </thead>
          <tbody>
            {mockVehicles.map(vehicle => (
              <tr key={vehicle.id}>
                <td><strong>{vehicle.plate}</strong></td>
                <td>{vehicle.model}</td>
                <td>{vehicle.type}</td>
                <td>
                  <span className={`badge ${vehicle.status === 'En ruta' ? 'badge-success' : 'badge-primary'}`}>
                    {vehicle.status}
                  </span>
                </td>
                <td className="vx-num">{Number(vehicle.mileage || 0).toLocaleString('es-MX')}</td>
                <td>{vehicle.fuelLevel}%</td>
                <td className="vx-num">{Number(vehicle.capacity || 0).toLocaleString('es-MX')} kg</td>
                <td>{vehicle.year}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default VehicleReports;
