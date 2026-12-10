import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LuKanban, LuPlus, LuRoute, LuSearchX } from 'react-icons/lu';
import { PageHeader, PageSkeleton, PageState } from '../../components/PageState/PageState';
import FilterPanel from '../../components/FilterPanel/FilterPanel';
import { deleteRoute, fetchRoutes } from './routeApi';
import { useConfirmDialog } from '../../context/confirmDialogContext';
import { formatRouteStatus, formatRouteType, getRouteCode, getRouteStatusColor } from './routeHelpers';
import './OrdersList.css';

const STATUS_FILTERS = ['todos', 'programada', 'en_proceso', 'entregada', 'cancelada'];

const OrdersList = () => {
  const askConfirm = useConfirmDialog();
  const navigate = useNavigate();
  const [routes, setRoutes] = useState([]);
  const [filter, setFilter] = useState('todos');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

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

  useEffect(() => {
    loadRoutes();
  }, []);

  const filteredRoutes = useMemo(() => routes.filter((route) => {
    const matchesStatus = filter === 'todos' ? true : route.estatus === filter;
    const query = search.trim().toLowerCase();
    const searchable = [
      route.origen,
      route.destino,
      route.conductor_nombre,
      route.vehiculo_numero_economico,
      route.vehiculo_placa,
      route.tipo_unidad,
      route.descripcion
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    const matchesQuery = query ? searchable.includes(query) : true;
    return matchesStatus && matchesQuery;
  }), [routes, filter, search]);

  const handleDelete = async (routeId) => {
    const confirmed = await askConfirm({ title: 'Eliminar ruta', message: 'La ruta seleccionada se quitará del sistema.', note: 'Esta acción no se puede deshacer.', confirmLabel: 'Sí, eliminar' });
    if (!confirmed) return;

    try {
      await deleteRoute(routeId);
      await loadRoutes();
    } catch (deleteError) {
      setError(deleteError.message);
    }
  };

  const stats = [
    { label: 'Rutas totales', value: routes.length },
    { label: 'Programadas', value: routes.filter((route) => route.estatus === 'programada').length },
    { label: 'En proceso', value: routes.filter((route) => route.estatus === 'en_proceso').length },
    { label: 'Entregadas', value: routes.filter((route) => route.estatus === 'entregada').length }
  ];

  return (
    <div className="routes-page">
      <PageHeader
        eyebrow="Operación"
        title="Gestión de rutas"
        caption="Crea, asigna y da seguimiento a las rutas operativas de la flotilla."
        actions={(
          <>
            <Link to="/routes/board" className="btn btn-outline">
              <LuKanban aria-hidden="true" />
              Ver panel
            </Link>
            <Link to="/routes/create" className="btn btn-primary">
              <LuPlus aria-hidden="true" />
              Nueva ruta
            </Link>
          </>
        )}
      />

      <div className="routes-stats-grid">
        {stats.map((stat) => (
          <div key={stat.label} className="routes-stat-card">
            <span className="routes-stat-value vx-num">{stat.value.toLocaleString('es-MX')}</span>
            <span className="routes-stat-label">{stat.label}</span>
          </div>
        ))}
      </div>

      <div className="card mb-3">
        <div className="card-body">
          <FilterPanel activeCount={[search.trim(), filter !== 'todos'].filter(Boolean).length} className="routes-filter-panel">
          <div className="routes-toolbar">
            <div className="routes-search-block">
              <label htmlFor="route-search">Buscar ruta</label>
              <input
                id="route-search"
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Origen, destino, conductor, vehículo o descripción"
              />
            </div>
            <div className="routes-filter-block">
              <span className="routes-filter-label" id="routes-filter-status-label">Estatus</span>
              <div className="routes-filter-chips" role="group" aria-labelledby="routes-filter-status-label">
                {STATUS_FILTERS.map((status) => (
                  <button
                    key={status}
                    type="button"
                    className={`routes-filter-chip ${filter === status ? 'active' : ''}`}
                    aria-pressed={filter === status}
                    onClick={() => setFilter(status)}
                  >
                    {status === 'todos' ? 'Todos' : formatRouteStatus(status)}
                  </button>
                ))}
              </div>
            </div>
          </div>
          </FilterPanel>
        </div>
      </div>

      <div className="card">
        <div className="card-body">
          {loading ? (
            <PageSkeleton tiles={0} panels={0} rows={5} label="Cargando rutas…" />
          ) : error ? (
            <PageState
              variant="error"
              title="No pudimos cargar las rutas"
              text={error}
              action={<button type="button" className="btn btn-primary" onClick={loadRoutes}>Reintentar</button>}
            />
          ) : filteredRoutes.length > 0 ? (
            <div className="table-scroll" tabIndex={0} role="region" aria-label="Tabla de rutas">
              <table className="routes-table vx-card-table">
                <thead>
                  <tr>
                    <th scope="col">Ruta</th>
                    <th scope="col">Conductor</th>
                    <th scope="col">Vehículo</th>
                    <th scope="col">Trayecto</th>
                    <th scope="col">Operación</th>
                    <th scope="col">Estatus</th>
                    <th scope="col">Entrega</th>
                    <th scope="col">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRoutes.map((route) => (
                    <tr
                      key={route.id}
                      className="routes-row"
                      onClick={() => navigate(`/routes/${route.id}`)}
                    >
                      <td className="vx-card-table__lead">
                        <div className="routes-code">{getRouteCode(route)}</div>
                        <div className="routes-muted">{route.descripcion || 'Ruta operativa'}</div>
                      </td>
                      <td data-label="Conductor">
                        <div className="routes-primary">{route.conductor_nombre || '-'}</div>
                        <div className="routes-muted">{route.conductor_telefono || 'Sin teléfono'}</div>
                      </td>
                      <td data-label="Vehículo">
                        <div className="routes-primary">{route.vehiculo_numero_economico || route.vehiculo_placa || '-'}</div>
                        <div className="routes-muted">{route.vehiculo_tipo_carro || 'Unidad asignada'}</div>
                      </td>
                      <td data-label="Trayecto">
                        <div className="routes-primary">{route.origen}</div>
                        <div className="routes-muted">a {route.destino}</div>
                      </td>
                      <td data-label="Operación">
                        <div className="routes-primary">{formatRouteType(route.tipo_unidad)}</div>
                        <div className="routes-muted vx-num">
                          {Number(route.kilometros_programados || 0).toLocaleString('es-MX')} km · {Number(route.metros_cubicos_enviados || 0).toLocaleString('es-MX')} m³
                        </div>
                        <div className="routes-money vx-num">{Number(route.valor_monetario || 0).toLocaleString('es-MX', { style: 'currency', currency: 'MXN' })}</div>
                      </td>
                      <td data-label="Estatus">
                        <span
                          className="routes-status-chip"
                          style={{ backgroundColor: getRouteStatusColor(route.estatus) }}
                        >
                          {formatRouteStatus(route.estatus)}
                        </span>
                      </td>
                      <td data-label="Entrega" className="vx-num">{route.fecha_entrega ? new Date(route.fecha_entrega).toLocaleDateString('es-MX') : '-'}</td>
                      <td className="vx-card-table__actions">
                        <div className="routes-actions">
                          <button
                            type="button"
                            className="btn btn-outline"
                            aria-label={`Ver ruta ${getRouteCode(route)}`}
                            onClick={(event) => {
                              event.stopPropagation();
                              navigate(`/routes/${route.id}`);
                            }}
                          >
                            Ver
                          </button>
                          <button
                            type="button"
                            className="btn btn-primary"
                            aria-label={`Editar ruta ${getRouteCode(route)}`}
                            onClick={(event) => {
                              event.stopPropagation();
                              navigate(`/routes/${route.id}/edit`);
                            }}
                          >
                            Editar
                          </button>
                          <button
                            type="button"
                            className="btn btn-outline routes-delete-btn"
                            aria-label={`Eliminar ruta ${getRouteCode(route)}`}
                            onClick={(event) => {
                              event.stopPropagation();
                              handleDelete(route.id);
                            }}
                          >
                            Eliminar
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            routes.length === 0 ? (
              <PageState
                icon={LuRoute}
                title="Aún no hay rutas registradas"
                text="Crea la primera ruta para asignar conductor, vehículo y trayecto."
                action={<Link to="/routes/create" className="btn btn-primary">Crear la primera</Link>}
              />
            ) : (
              <PageState
                icon={LuSearchX}
                title="Sin coincidencias"
                text="No se encontraron rutas con los filtros actuales."
                action={(
                  <button type="button" className="btn btn-outline" onClick={() => { setFilter('todos'); setSearch(''); }}>
                    Limpiar filtros
                  </button>
                )}
              />
            )
          )}
        </div>
      </div>
    </div>
  );
};

export default OrdersList;
