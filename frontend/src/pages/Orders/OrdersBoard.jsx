import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LuList, LuPencil, LuPlus } from 'react-icons/lu';
import { PageHeader, PageSkeleton, PageState } from '../../components/PageState/PageState';
import { fetchRoutes, updateRoute } from './routeApi';
import { buildRoutePayload, getRouteCode, ROUTE_STATUS_OPTIONS } from './routeHelpers';
import './OrdersBoard.css';

const OrdersBoard = () => {
  const navigate = useNavigate();
  const [routes, setRoutes] = useState([]);
  const [draggedRoute, setDraggedRoute] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [movingRouteId, setMovingRouteId] = useState(null);
  const [statusMessage, setStatusMessage] = useState('');
  const [focusRouteId, setFocusRouteId] = useState(null);

  const loadRoutes = async () => {
    try {
      const data = await fetchRoutes();
      setRoutes(data);
      setError(null);
    } catch (loadError) {
      setError(loadError.message);
    }
  };

  useEffect(() => {
    let active = true;
    fetchRoutes()
      .then((data) => {
        if (!active) return;
        setRoutes(data);
        setError(null);
      })
      .catch((loadError) => {
        if (active) setError(loadError.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Tras usar «Mover a», la tarjeta cambia de columna y se vuelve a montar: se devuelve
  // el foco a su selector para que el usuario de teclado no pierda su posición.
  useEffect(() => {
    if (!focusRouteId || movingRouteId) return;
    document.getElementById(`move-route-${focusRouteId}`)?.focus();
    setFocusRouteId(null);
  }, [focusRouteId, movingRouteId, routes]);

  const getRoutesByStatus = (status) => routes.filter((route) => route.estatus === status);

  const handleDragStart = (event, route) => {
    setDraggedRoute(route);
    event.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (event) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
  };

  // Cambio de estado compartido por arrastrar y soltar (escritorio) y el selector "Mover a" (teclado y teléfono).
  const moveRoute = async (route, status) => {
    if (!route || route.estatus === status) return;

    try {
      setMovingRouteId(route.id);
      await updateRoute(route.id, buildRoutePayload({
        ...route,
        estatus: status
      }));
      await loadRoutes();
      const label = ROUTE_STATUS_OPTIONS.find((option) => option.value === status)?.label || status;
      setStatusMessage(`Ruta ${getRouteCode(route)} movida a ${label}.`);
    } catch (moveError) {
      setError(moveError.message);
    } finally {
      setMovingRouteId(null);
    }
  };

  const handleDrop = async (event, status) => {
    event.preventDefault();
    const route = draggedRoute;
    setDraggedRoute(null);
    await moveRoute(route, status);
  };

  const totalValue = routes.reduce((sum, route) => sum + Number(route.valor_monetario || 0), 0);
  const totalM3 = routes.reduce((sum, route) => sum + Number(route.metros_cubicos_enviados || 0), 0);
  const formatMoney = (value) => Number(value || 0).toLocaleString('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 0 });
  const formatCompactMoney = (value) => Number(value || 0).toLocaleString('es-MX', {
    style: 'currency',
    currency: 'MXN',
    notation: 'compact',
    maximumFractionDigits: 1
  });

  return (
    <div className="orders-board">
      <PageHeader
        eyebrow="Operación"
        title="Panel de rutas"
        caption="Vista Kanban para seguimiento operativo. Arrastra una tarjeta o usa «Mover a» para cambiar su estado."
        actions={(
          <>
            <Link to="/routes" className="btn btn-outline">
              <LuList aria-hidden="true" />
              Ver lista
            </Link>
            <Link to="/routes/create" className="btn btn-primary">
              <LuPlus aria-hidden="true" />
              Nueva ruta
            </Link>
          </>
        )}
      />

      {error && <div className="alert alert-danger" role="alert">{error}</div>}
      <p className="sr-only" role="status" aria-live="polite">{statusMessage}</p>

      {loading ? (
        <PageSkeleton tiles={4} panels={2} rows={0} label="Cargando rutas…" />
      ) : routes.length === 0 && !error ? (
        <PageState
          boxed
          title="Aún no hay rutas registradas"
          text="Crea la primera ruta para darle seguimiento en el panel."
          action={<Link to="/routes/create" className="btn btn-primary">Nueva ruta</Link>}
        />
      ) : null}

      {!loading ? (
      <>
      <p className="board-scroll-hint" aria-hidden="true">Desliza para ver todas las columnas →</p>
      <div className="kanban-board">
        {ROUTE_STATUS_OPTIONS.map((option) => (
          <div
            key={option.value}
            className="board-column"
            onDragOver={handleDragOver}
            onDrop={(event) => handleDrop(event, option.value)}
          >
            <div className="column-header">
              <div className="column-title">
                <h2 id={`board-col-${option.value}`}>{option.label}</h2>
              </div>
              <span className="column-count vx-num">
                {getRoutesByStatus(option.value).length}
                <span className="sr-only"> rutas</span>
              </span>
            </div>

            <div className="column-cards">
              {getRoutesByStatus(option.value).length > 0 ? (
                getRoutesByStatus(option.value).map((route) => (
                  <div
                    key={route.id}
                    className={`order-card ${movingRouteId === route.id ? 'is-moving' : ''}`}
                    aria-busy={movingRouteId === route.id}
                    draggable
                    onDragStart={(event) => handleDragStart(event, route)}
                  >
                    <div className="card-header">
                      {/* Enlace "estirado": toda la tarjeta abre el detalle; draggable={false} deja que el arrastre lo haga la tarjeta. */}
                      <Link to={`/routes/${route.id}`} className="card-id order-card-link" draggable={false}>
                        {getRouteCode(route)}
                        <span className="sr-only"> (ver detalle de la ruta)</span>
                      </Link>
                    </div>

                    <div className="card-customer">
                      <strong>{route.conductor_nombre}</strong>
                    </div>

                    <div className="card-route">
                      <span className="route-text">{route.origen} - {route.destino}</span>
                    </div>

                    <div className="card-meta">
                      <div className="meta-item">
                        <span className="meta-label">Vehículo</span>
                        <span className="meta-value">{route.vehiculo_numero_economico || route.vehiculo_placa || '-'}</span>
                      </div>
                      <div className="meta-item">
                        <span className="meta-label">Valor</span>
                        <span className="meta-value vx-num" title={formatMoney(route.valor_monetario)}>{formatCompactMoney(route.valor_monetario)}</span>
                      </div>
                    </div>

                    <div className="card-footer">
                      <span className="card-date vx-num">
                        {route.fecha_entrega ? new Date(route.fecha_entrega).toLocaleDateString('es-MX') : '-'}
                      </span>
                      <button
                        type="button"
                        className="card-btn"
                        onClick={() => navigate(`/routes/${route.id}/edit`)}
                        aria-label={`Editar ruta ${getRouteCode(route)}`}
                      >
                        <LuPencil aria-hidden="true" />
                        Editar
                      </button>
                    </div>

                    <div className="card-move">
                      <label htmlFor={`move-route-${route.id}`}>Mover a</label>
                      <select
                        id={`move-route-${route.id}`}
                        value={route.estatus}
                        disabled={movingRouteId === route.id}
                        onChange={(event) => {
                          setFocusRouteId(route.id);
                          moveRoute(route, event.target.value);
                        }}
                      >
                        {ROUTE_STATUS_OPTIONS.map((statusOption) => (
                          <option key={statusOption.value} value={statusOption.value}>{statusOption.label}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                ))
              ) : (
                <div className="empty-column">
                  <p>Sin rutas</p>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      <div className="board-summary">
        <div className="summary-card">
          <span className="summary-label">Total de rutas</span>
          <span className="summary-value vx-num">{routes.length.toLocaleString('es-MX')}</span>
        </div>
        <div className="summary-card">
          <span className="summary-label">Valor total</span>
          <span className="summary-value vx-num" title={formatMoney(totalValue)}>{formatCompactMoney(totalValue)}</span>
        </div>
        <div className="summary-card">
          <span className="summary-label">m³ totales</span>
          <span className="summary-value vx-num">{totalM3.toLocaleString('es-MX', { maximumFractionDigits: 2 })}</span>
        </div>
        <div className="summary-card">
          <span className="summary-label">En proceso</span>
          <span className="summary-value vx-num">{routes.filter((route) => route.estatus === 'en_proceso').length.toLocaleString('es-MX')}</span>
        </div>
      </div>
      </>
      ) : null}
    </div>
  );
};

export default OrdersBoard;
