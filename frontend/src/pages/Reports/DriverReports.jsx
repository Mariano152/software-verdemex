import React from 'react';
import { Link } from 'react-router-dom';
import { LuArrowLeft } from 'react-icons/lu';
import { PageHeader } from '../../components/PageState/PageState';
import { mockDrivers } from '../../data/mockData';
import DriverStars from '../Drivers/DriverStars';
import './Reports.css';

const DriverReports = () => {
  const averageRating = mockDrivers.length > 0 
    ? (mockDrivers.reduce((sum, d) => sum + d.rating, 0) / mockDrivers.length).toFixed(1)
    : 0;
  const totalTrips = mockDrivers.reduce((sum, d) => sum + d.totalTrips, 0);
  const averageTrips = mockDrivers.length > 0 ? (totalTrips / mockDrivers.length).toFixed(0) : 0;

  return (
    <div className="report-page">
      <PageHeader
        eyebrow="Reportes"
        title="Reporte de conductores"
        caption="Desempeño y estadísticas de conductores."
        actions={(
          <Link to="/analytics" className="btn btn-outline">
            <LuArrowLeft aria-hidden="true" />
            Volver a Análisis
          </Link>
        )}
      />

      {/* STATS */}
      <div className="report-stats">
        <div className="stat-box">
          <span className="stat-label">Total de conductores</span>
          <p className="stat-value vx-num">{mockDrivers.length}</p>
        </div>
        <div className="stat-box">
          <span className="stat-label">Rating promedio</span>
          <p className="stat-value vx-num">{averageRating}</p>
        </div>
        <div className="stat-box">
          <span className="stat-label">Viajes totales</span>
          <p className="stat-value vx-num">{totalTrips.toLocaleString('es-MX')}</p>
        </div>
        <div className="stat-box">
          <span className="stat-label">Viajes promedio</span>
          <p className="stat-value vx-num">{averageTrips}</p>
        </div>
      </div>

      {/* TABLE */}
      <div className="report-table-container table-scroll" tabIndex={0} role="region" aria-label="Reporte de conductores">
        <table className="report-table">
          <thead>
            <tr>
              <th scope="col">Nombre</th>
              <th scope="col">Correo</th>
              <th scope="col">Teléfono</th>
              <th scope="col">Estado</th>
              <th scope="col" className="vx-num-cell">Rating</th>
              <th scope="col" className="vx-num-cell">Viajes</th>
              <th scope="col" className="vx-num-cell">Experiencia</th>
              <th scope="col">Vencimiento de licencia</th>
            </tr>
          </thead>
          <tbody>
            {mockDrivers.map(driver => (
              <tr key={driver.id}>
                <td><strong>{driver.name}</strong></td>
                <td>{driver.email}</td>
                <td>{driver.phone}</td>
                <td>
                  <span className="badge" style={{backgroundColor: driver.status === 'Activo' ? '#2d7a3e' : '#6b7280'}}>
                    {driver.status}
                  </span>
                </td>
                <td className="vx-num-cell">{driver.rating.toFixed(1)} <DriverStars rating={driver.rating * 2} /></td>
                <td className="vx-num-cell">{driver.totalTrips.toLocaleString('es-MX')}</td>
                <td className="vx-num-cell">{driver.experience} años</td>
                <td>{driver.licenseExpiry}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default DriverReports;
