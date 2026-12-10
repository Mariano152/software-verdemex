import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { LuArrowLeft, LuMapPin, LuMapPinned, LuPencil, LuRoute, LuTrash2 } from 'react-icons/lu';
import { PageSkeleton, PageState } from '../../components/PageState/PageState';
import { deleteRoute, fetchRouteById } from './routeApi';
import { useConfirmDialog } from '../../context/confirmDialogContext';
import {
  formatRouteStatus,
  formatRouteType,
  getRouteCode,
  getRouteStatusColor
} from './routeHelpers';
import './OrderDetail.css';

const OrderDetail = () => {
  const askConfirm = useConfirmDialog();
  const { id } = useParams();
  const navigate = useNavigate();
  const [route, setRoute] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const loadRoute = async () => {
      try {
        setLoading(true);
        const data = await fetchRouteById(id);
        setRoute(data);
        setError(null);
      } catch (loadError) {
        setRoute(null);
        setError(loadError.message);
      } finally {
        setLoading(false);
      }
    };

    loadRoute();
  }, [id]);

  const handleDelete = async () => {
    const confirmed = await askConfirm({ title: 'Eliminar ruta', message: 'La ruta se quitará definitivamente del sistema.', note: 'Esta acción no se puede deshacer.', confirmLabel: 'Sí, eliminar' });
    if (!confirmed) return;

    try {
      await deleteRoute(id);
      navigate('/routes');
    } catch (deleteError) {
      setError(deleteError.message);
    }
  };

  if (loading) {
    return <div className="order-detail"><PageSkeleton tiles={3} panels={2} rows={0} label="Cargando ruta…" /></div>;
  }

  if (!route) {
    return (
      <div className="order-detail">
        <PageState
          variant={error ? 'error' : 'empty'}
          icon={error ? undefined : LuRoute}
          boxed
          title={error ? 'No pudimos cargar la ruta' : 'Ruta no encontrada'}
          text={error || 'Es posible que se haya eliminado o que el enlace no sea correcto.'}
          action={<Link to="/routes" className="btn btn-primary">Volver a la lista</Link>}
        />
      </div>
    );
  }

  return (
    <div className="order-detail">
      <section className="detail-hero">
        <div className="hero-content">
          <div className="order-badge" aria-hidden="true"><LuRoute /></div>
          <div className="hero-info">
            <h1>{getRouteCode(route)}</h1>
            <p className="hero-subtitle">{route.conductor_nombre}</p>
            <span
              className="status-large"
              style={{ backgroundColor: getRouteStatusColor(route.estatus) }}
            >
              {formatRouteStatus(route.estatus)}
            </span>
          </div>
        </div>
        <div className="hero-actions">
          <button type="button" className="btn btn-primary" onClick={() => navigate(`/routes/${id}/edit`)}>
            <LuPencil aria-hidden="true" />
            Editar
          </button>
        </div>
      </section>

      {error && <div className="alert alert-danger" role="alert">{error}</div>}

      <div className="detail-grid">
        <section className="detail-card routes-card">
          <h2>Trayecto</h2>
          <div className="route-visual">
            <div className="location-box origin">
              <div className="location-icon" aria-hidden="true"><LuMapPin /></div>
              <div className="location-info">
                <span className="location-label">Origen</span>
                <span className="location-name">{route.origen}</span>
              </div>
            </div>
            <div className="route-line"></div>
            <div className="location-box destination">
              <div className="location-icon" aria-hidden="true"><LuMapPinned /></div>
              <div className="location-info">
                <span className="location-label">Destino</span>
                <span className="location-name">{route.destino}</span>
              </div>
            </div>
          </div>
        </section>

        <section className="detail-card">
          <h2>Detalle operativo</h2>
          <div className="info-rows">
            <div className="info-row"><span className="label">Ruta</span><span className="value">{getRouteCode(route)}</span></div>
            <div className="info-row"><span className="label">Vehículo</span><span className="value">{route.vehiculo_numero_economico || route.vehiculo_placa || '-'}</span></div>
            <div className="info-row"><span className="label">Tipo de unidad</span><span className="value">{formatRouteType(route.tipo_unidad)}</span></div>
            <div className="info-row"><span className="label">Kilómetros</span><span className="value vx-num">{Number(route.kilometros_programados || 0).toLocaleString('es-MX')} km</span></div>
            <div className="info-row"><span className="label">Metros cúbicos</span><span className="value vx-num">{Number(route.metros_cubicos_enviados || 0).toLocaleString('es-MX')} m³</span></div>
            <div className="info-row"><span className="label">Valor monetario</span><span className="value vx-num">{Number(route.valor_monetario || 0).toLocaleString('es-MX', { style: 'currency', currency: 'MXN' })}</span></div>
          </div>
        </section>

        <section className="detail-card">
          <h2>Seguimiento</h2>
          <div className="info-rows">
            <div className="info-row"><span className="label">Conductor</span><span className="value">{route.conductor_nombre}</span></div>
            <div className="info-row"><span className="label">Teléfono</span><span className="value">{route.conductor_telefono || '-'}</span></div>
            <div className="info-row"><span className="label">Fecha de registro</span><span className="value">{route.fecha_registro ? new Date(route.fecha_registro).toLocaleDateString('es-MX') : '-'}</span></div>
            <div className="info-row"><span className="label">Fecha de entrega</span><span className="value">{route.fecha_entrega ? new Date(route.fecha_entrega).toLocaleDateString('es-MX') : '-'}</span></div>
            <div className="info-row"><span className="label">Descripción</span><span className="value">{route.descripcion || 'Sin descripción'}</span></div>
            <div className="info-row"><span className="label">Observaciones</span><span className="value">{route.observaciones || 'Sin observaciones'}</span></div>
          </div>
        </section>
      </div>

      <section className="detail-card timeline-card">
        <h2>Línea de tiempo</h2>
        <div className="timeline">
          <div className="timeline-event completed">
            <div className="timeline-marker"></div>
            <div className="timeline-text">
              <span className="event-title">Ruta registrada</span>
              <span className="event-date">{route.fecha_registro ? new Date(route.fecha_registro).toLocaleDateString('es-MX') : '-'}</span>
            </div>
          </div>
          <div className={`timeline-event ${route.estatus !== 'programada' ? 'completed' : ''}`}>
            <div className="timeline-marker"></div>
            <div className="timeline-text">
              <span className="event-title">Ruta en proceso</span>
              <span className="event-date">{route.estatus === 'programada' ? 'Pendiente' : formatRouteStatus(route.estatus)}</span>
            </div>
          </div>
          <div className={`timeline-event ${route.estatus === 'entregada' ? 'completed' : ''}`}>
            <div className="timeline-marker"></div>
            <div className="timeline-text">
              <span className="event-title">Entrega final</span>
              <span className="event-date">{route.fecha_entrega ? new Date(route.fecha_entrega).toLocaleDateString('es-MX') : '-'}</span>
            </div>
          </div>
        </div>
      </section>

      <div className="detail-actions">
        <button type="button" className="btn btn-outline" onClick={() => navigate('/routes')}>
          <LuArrowLeft aria-hidden="true" />
          Volver a rutas
        </button>
        <button type="button" className="btn btn-danger" onClick={handleDelete}>
          <LuTrash2 aria-hidden="true" />
          Eliminar ruta
        </button>
      </div>
    </div>
  );
};

export default OrderDetail;
