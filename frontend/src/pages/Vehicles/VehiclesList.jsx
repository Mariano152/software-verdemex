import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LuImageOff, LuPlus, LuSearchX, LuTruck } from 'react-icons/lu';
import { getVehicleIdentifier, getVehicleSecondaryLabel } from '../../utils/vehicleLabels';
import { PageHeader, PageSkeleton, PageState } from '../../components/PageState/PageState';
import './VehiclesList.css';

const FILTER_OPTIONS = ['todos', 'activo', 'mantenimiento', 'inactivo'];

const normalizeStatus = (status) => {
  const normalizedStatus = String(status || '').trim().toLowerCase();
  if (normalizedStatus === 'en_mantenimiento') {
    return 'mantenimiento';
  }

  return normalizedStatus || 'desconocido';
};

const getStatusBadgeClass = (status) => {
  switch (normalizeStatus(status)) {
    case 'activo':
      return 'badge-success';
    case 'mantenimiento':
      return 'badge-warning';
    case 'inactivo':
      return 'badge-danger';
    default:
      return 'badge-primary';
  }
};

const formatStatus = (status) => {
  const normalizedStatus = normalizeStatus(status);
  const statusMap = {
    activo: 'Activo',
    mantenimiento: 'Mantenimiento',
    inactivo: 'Inactivo',
    desconocido: 'Sin estado'
  };

  return statusMap[normalizedStatus] || status || 'Sin estado';
};

export default function VehiclesList() {
  const [vehicles, setVehicles] = useState([]);
  const [filter, setFilter] = useState('todos');
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const navigate = useNavigate();

  useEffect(() => {
    const fetchVehicles = async () => {
      try {
        setLoading(true);
        const token = localStorage.getItem('authToken');
        const response = await fetch('/api/vehicles', {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json'
          }
        });

        if (!response.ok) {
          throw new Error('Error al obtener vehículos');
        }

        const data = await response.json();
        setVehicles(data.vehicles || []);
        setError(null);
      } catch (fetchError) {
        setError(fetchError.message);
        setVehicles([]);
      } finally {
        setLoading(false);
      }
    };

    fetchVehicles();
  }, []);

  const filteredVehicles = vehicles.filter((vehicle) => {
    const matchesFilter = filter === 'todos'
      ? true
      : normalizeStatus(vehicle.estado) === filter;

    const normalizedQuery = searchTerm.trim().toLowerCase();
    const searchableText = [
      vehicle.numero_economico,
      vehicle.tipo_carro,
      vehicle.placa,
      vehicle.propietario_nombre,
      vehicle.marca,
      vehicle.modelo,
      vehicle.color,
      formatStatus(vehicle.estado)
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    const matchesSearch = normalizedQuery ? searchableText.includes(normalizedQuery) : true;
    return matchesFilter && matchesSearch;
  });

  return (
    <div className="vehicles-list">
      <PageHeader
        eyebrow="Flotilla"
        title="Gestión de Vehículos"
        caption="Administra tu flotilla de transporte"
        actions={(
          <Link to="/vehicles/create" className="btn btn-primary">
            <LuPlus aria-hidden="true" /> Añadir Vehículo
          </Link>
        )}
      />

      <div className="card mb-3">
        <div className="card-body">
          <div className="vehicles-toolbar">
            <div className="filter-group">
              <span className="filter-group-label" id="vehicles-filter-status-label">Filtrar por estado:</span>
              <div className="filter-buttons" role="group" aria-labelledby="vehicles-filter-status-label">
                {FILTER_OPTIONS.map((status) => (
                  <button
                    type="button"
                    key={status}
                    className={`vehicles-filter-btn ${filter === status ? 'active' : ''}`}
                    aria-pressed={filter === status}
                    onClick={() => setFilter(status)}
                  >
                    {status === 'todos' ? 'Todos' : formatStatus(status)}
                    <span className="vehicles-filter-count vx-num">
                      {status === 'todos' ? vehicles.length : vehicles.filter((vehicle) => normalizeStatus(vehicle.estado) === status).length}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className="vehicles-search">
              <label htmlFor="vehicles-search">Buscar vehículo</label>
              <input
                id="vehicles-search"
                type="search"
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
                placeholder="Número económico, placa, tipo o propietario"
              />
            </div>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-body">
          {loading ? (
            <PageSkeleton tiles={0} panels={0} rows={6} label="Cargando vehículos…" />
          ) : error ? (
            <PageState
              variant="error"
              title="No pudimos cargar los vehículos"
              text={error}
              action={(
                <button type="button" onClick={() => window.location.reload()} className="btn btn-primary">
                  Reintentar
                </button>
              )}
            />
          ) : filteredVehicles.length > 0 ? (
            <div className="table-scroll" tabIndex={0} role="region" aria-label="Tabla de vehículos">
              <table className="vehicles-table">
                <thead>
                  <tr>
                    <th>Número Económico</th>
                    <th>Tipo</th>
                    <th>Placa</th>
                    <th>Propietario</th>
                    <th>Marca/Modelo</th>
                    <th>Color</th>
                    <th>Capacidad</th>
                    <th>Estado</th>
                    <th>Foto</th>
                    <th>Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredVehicles.map((vehicle) => (
                    <tr
                      key={vehicle.id}
                      className="clickable-row"
                      onClick={() => navigate(`/vehicles/${vehicle.id}/edit`)}
                    >
                      <td>
                        <strong className="plate">{getVehicleIdentifier(vehicle)}</strong>
                      </td>
                      <td>{vehicle.tipo_carro || '-'}</td>
                      <td>{vehicle.placa || '-'}</td>
                      <td>{vehicle.propietario_nombre || '-'}</td>
                      <td>{vehicle.marca}/{vehicle.modelo}</td>
                      <td>
                        <span className="color-name">{vehicle.color || '-'}</span>
                      </td>
                      <td className="vx-num">{vehicle.capacidad_kg ? `${Number(vehicle.capacidad_kg).toLocaleString('es-MX')} kg` : '-'}</td>
                      <td>
                        <span className={`badge vehicle-status-badge ${getStatusBadgeClass(vehicle.estado)}`}>
                          <span>{formatStatus(vehicle.estado)}</span>
                        </span>
                      </td>
                      <td>
                        {vehicle.imagen_url ? (
                          <img
                            src={vehicle.imagen_url}
                            alt={getVehicleSecondaryLabel(vehicle)}
                            className="vehicle-thumbnail"
                          />
                        ) : (
                          <span className="vehicle-thumbnail vehicle-thumbnail-placeholder" role="img" aria-label="Sin foto">
                            <LuImageOff aria-hidden="true" />
                          </span>
                        )}
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-outline"
                          aria-label={`Editar vehículo ${getVehicleIdentifier(vehicle)}`}
                          onClick={(event) => {
                            event.stopPropagation();
                            navigate(`/vehicles/${vehicle.id}/edit`);
                          }}
                        >
                          Editar
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            filter === 'todos' && !searchTerm.trim() ? (
              <PageState
                icon={LuTruck}
                title="No hay vehículos registrados"
                text="Registra la primera unidad de la flotilla para empezar a dar seguimiento a sus documentos, cargas y mantenimientos."
                action={(
                  <Link to="/vehicles/create" className="btn btn-primary">
                    Crear el primero
                  </Link>
                )}
              />
            ) : (
              <PageState
                icon={LuSearchX}
                title="Sin resultados"
                text="No se encontraron vehículos con los filtros actuales."
                action={(
                  <button
                    type="button"
                    className="btn btn-outline"
                    onClick={() => { setFilter('todos'); setSearchTerm(''); }}
                  >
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
}
