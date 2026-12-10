import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { LuArrowLeft } from 'react-icons/lu';
import { PageHeader, PageState } from '../../components/PageState/PageState';
import { fetchRoutes } from '../Orders/routeApi';
import './Reports.css';

const formatStatus = (status) => {
  const statusLabels = {
    programada: 'Programada',
    en_proceso: 'En proceso',
    entregada: 'Entregada',
    cancelada: 'Cancelada'
  };

  return statusLabels[status] || status || 'Sin estatus';
};

const getStatusColor = (status) => {
  switch (status) {
    case 'programada':
      return '#b45309';
    case 'en_proceso':
      return '#2d7a3e';
    case 'entregada':
      return '#1f6b29';
    case 'cancelada':
      return '#6b7280';
    default:
      return '#6b7280';
  }
};

const OrderReports = () => {
  const [routes, setRoutes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const loadRoutes = async () => {
      try {
        setLoading(true);
        const data = await fetchRoutes();
        setRoutes(data);
        setError(null);
      } catch (loadError) {
        setRoutes([]);
        setError(loadError.message);
      } finally {
        setLoading(false);
      }
    };

    loadRoutes();
  }, []);

  const totalRoutes = routes.length;
  const deliveredRoutes = routes.filter((route) => route.estatus === 'entregada').length;
  const totalRevenue = routes.reduce((sum, route) => sum + Number(route.valor_monetario || 0), 0);
  const averageValue = totalRoutes > 0 ? totalRevenue / totalRoutes : 0;

  return (
    <div className="report-page">
      <PageHeader
        eyebrow="Reportes"
        title="Reporte de rutas"
        caption="Análisis de entregas, asignaciones y valor monetario."
        actions={(
          <Link to="/analytics" className="btn btn-outline">
            <LuArrowLeft aria-hidden="true" />
            Volver a Análisis
          </Link>
        )}
      />

      <div className="report-stats">
        <div className="stat-box">
          <span className="stat-label">Total de rutas</span>
          <p className="stat-value vx-num">{totalRoutes.toLocaleString('es-MX')}</p>
        </div>
        <div className="stat-box">
          <span className="stat-label">Entregadas</span>
          <p className="stat-value vx-num">{deliveredRoutes.toLocaleString('es-MX')}</p>
        </div>
        <div className="stat-box">
          <span className="stat-label">Valor total</span>
          <p className="stat-value vx-num" title={totalRevenue.toLocaleString('es-MX', { style: 'currency', currency: 'MXN' })}>
            {totalRevenue.toLocaleString('es-MX', { style: 'currency', currency: 'MXN', notation: 'compact', maximumFractionDigits: 1 })}
          </p>
        </div>
        <div className="stat-box">
          <span className="stat-label">Valor promedio</span>
          <p className="stat-value vx-num" title={averageValue.toLocaleString('es-MX', { style: 'currency', currency: 'MXN' })}>
            {averageValue.toLocaleString('es-MX', { style: 'currency', currency: 'MXN', notation: 'compact', maximumFractionDigits: 1 })}
          </p>
        </div>
      </div>

      <div className="report-table-container table-scroll" tabIndex={0} role="region" aria-label="Reporte de órdenes">
        {loading ? (
          <p role="status" className="report-loading">Cargando rutas…</p>
        ) : error ? (
          <PageState variant="error" title="No pudimos cargar el reporte" text={error} />
        ) : routes.length === 0 ? (
          <PageState title="Sin rutas para reportar" text="Cuando registres rutas aparecerán aquí." />
        ) : (
          <table className="report-table">
            <thead>
              <tr>
                <th scope="col">Ruta</th>
                <th scope="col">Conductor</th>
                <th scope="col">Vehículo</th>
                <th scope="col">Origen</th>
                <th scope="col">Destino</th>
                <th scope="col">Estatus</th>
                <th scope="col" className="vx-num-cell">m³</th>
                <th scope="col" className="vx-num-cell">Valor</th>
                <th scope="col">Entrega</th>
              </tr>
            </thead>
            <tbody>
              {routes.map((route) => (
                <tr key={route.id}>
                  <td><strong>{route.id.slice(0, 8).toUpperCase()}</strong></td>
                  <td>{route.conductor_nombre}</td>
                  <td>{route.vehiculo_numero_economico || route.vehiculo_placa || '-'}</td>
                  <td>{route.origen}</td>
                  <td>{route.destino}</td>
                  <td>
                    <span className="badge" style={{ backgroundColor: getStatusColor(route.estatus) }}>
                      {formatStatus(route.estatus)}
                    </span>
                  </td>
                  <td className="vx-num-cell">{Number(route.metros_cubicos_enviados || 0).toLocaleString('es-MX')}</td>
                  <td className="vx-num-cell">{Number(route.valor_monetario || 0).toLocaleString('es-MX', { style: 'currency', currency: 'MXN' })}</td>
                  <td className="vx-num">{route.fecha_entrega ? new Date(route.fecha_entrega).toLocaleDateString('es-MX') : '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};

export default OrderReports;
