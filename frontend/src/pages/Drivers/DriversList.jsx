import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { fetchDrivers } from './driverApi';
import { LuPlus, LuSearchX, LuStar, LuUsers } from 'react-icons/lu';
import { PageHeader, PageSkeleton, PageState } from '../../components/PageState/PageState';
import FilterPanel from '../../components/FilterPanel/FilterPanel';
import { formatDriverRating } from './driverFormatting';
import DriverStars from './DriverStars';
import './DriversList.css';

export default function DriversList() {
  const [drivers, setDrivers] = useState([]);
  const [filters, setFilters] = useState({
    nombre: '',
    telefono: '',
    numero: '',
    ratingMinimo: '0'
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const navigate = useNavigate();

  useEffect(() => {
    const loadDrivers = async () => {
      try {
        setLoading(true);
        const data = await fetchDrivers();
        setDrivers(data);
        setError(null);
      } catch (loadError) {
        setDrivers([]);
        setError(loadError.message);
      } finally {
        setLoading(false);
      }
    };

    loadDrivers();
  }, []);

  const handleFilterChange = (event) => {
    const { name, value } = event.target;
    setFilters((current) => ({ ...current, [name]: value }));
  };

  const filteredDrivers = drivers.filter((driver) => {
    const nombre = filters.nombre.trim().toLowerCase();
    const telefono = filters.telefono.trim().toLowerCase();
    const numero = filters.numero.trim().toLowerCase();
    const ratingMinimo = Number(filters.ratingMinimo || 0);

    const matchesNombre = nombre ? driver.nombre?.toLowerCase().includes(nombre) : true;
    const matchesTelefono = telefono ? driver.telefono?.toLowerCase().includes(telefono) : true;
    const matchesNumero = numero ? driver.numero_seguro_social?.toLowerCase().includes(numero) : true;
    const matchesRating = Number(driver.rating || 0) >= ratingMinimo;

    return matchesNombre && matchesTelefono && matchesNumero && matchesRating;
  });

  const activeFilterCount = [
    filters.nombre.trim(),
    filters.telefono.trim(),
    filters.numero.trim(),
    filters.ratingMinimo !== '0'
  ].filter(Boolean).length;

  const clearFilters = () => setFilters({ nombre: '', telefono: '', numero: '', ratingMinimo: '0' });

  return (
    <div className="drivers-page">
      <PageHeader
        eyebrow="Personas"
        title="Gestión de conductores"
        caption="Alta, consulta y seguimiento base de tus conductores."
        actions={(
          <>
            <Link to="/calificar" className="btn btn-outline">
              <LuStar aria-hidden="true" />
              Calificar
            </Link>
            <Link to="/drivers/create" className="btn btn-primary">
              <LuPlus aria-hidden="true" />
              Añadir conductor
            </Link>
          </>
        )}
      />

      <div className="card">
        <div className="card-body">
          <FilterPanel activeCount={activeFilterCount} className="drivers-filter-panel">
          <div className="driver-toolbar">
            <div className="driver-filter">
              <label htmlFor="driver-filter-name">Nombre</label>
              <input
                id="driver-filter-name"
                name="nombre"
                type="search"
                value={filters.nombre}
                onChange={handleFilterChange}
                placeholder="Buscar por nombre"
              />
            </div>
            <div className="driver-filter">
              <label htmlFor="driver-filter-phone">Teléfono</label>
              <input
                id="driver-filter-phone"
                name="telefono"
                type="search"
                inputMode="tel"
                value={filters.telefono}
                onChange={handleFilterChange}
                placeholder="+52 55..."
              />
            </div>
            <div className="driver-filter">
              <label htmlFor="driver-filter-nss">Número de seguro social</label>
              <input
                id="driver-filter-nss"
                name="numero"
                type="search"
                value={filters.numero}
                onChange={handleFilterChange}
                placeholder="NSS o identificador"
              />
            </div>
            <div className="driver-filter">
              <label htmlFor="driver-filter-rating">Rating mínimo</label>
              <select
                id="driver-filter-rating"
                name="ratingMinimo"
                value={filters.ratingMinimo}
                onChange={handleFilterChange}
              >
                <option value="0">Todos</option>
                <option value="3">3.0 o más</option>
                <option value="4">4.0 o más</option>
                <option value="4.5">4.5 o más</option>
              </select>
            </div>
          </div>
          {activeFilterCount > 0 ? (
            <div className="drivers-filter-footer">
              <span className="vx-num">{filteredDrivers.length} de {drivers.length} conductores</span>
              <button type="button" className="btn btn-outline btn-sm" onClick={clearFilters}>Limpiar filtros</button>
            </div>
          ) : null}
          </FilterPanel>
        </div>
      </div>

      <div className="card">
        <div className="card-body">
          {loading ? (
            <PageSkeleton tiles={0} panels={0} rows={5} label="Cargando conductores…" />
          ) : error ? (
            <PageState
              variant="error"
              title="No pudimos cargar los conductores"
              text={error}
              action={(
                <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
                  Reintentar
                </button>
              )}
            />
          ) : filteredDrivers.length > 0 ? (
            <div className="table-scroll drivers-table-wrap" tabIndex={0} role="region" aria-label="Tabla de conductores">
              <table className="driver-table vx-card-table">
                <thead>
                  <tr>
                    <th scope="col">Nombre</th>
                    <th scope="col">Teléfono</th>
                    <th scope="col">Número Seguro Social</th>
                    <th scope="col">Rating</th>
                    <th scope="col">Imagen</th>
                    <th scope="col">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredDrivers.map((driver) => (
                    <tr
                      key={driver.id}
                      className="driver-row"
                      onClick={() => navigate(`/drivers/${driver.id}`)}
                    >
                      <td className="vx-card-table__lead">
                        <div className="driver-lead">
                          {driver.imagen_url ? (
                            <img src={driver.imagen_url} alt="" className="driver-list-image driver-lead-avatar" />
                          ) : (
                            <div className="driver-list-image driver-list-image-placeholder driver-lead-avatar" aria-hidden="true">
                              {driver.nombre?.charAt(0) || 'C'}
                            </div>
                          )}
                          <div>
                            <div className="driver-name">{driver.nombre}</div>
                            <div className="driver-muted">{driver.descripcion || 'Sin descripción capturada'}</div>
                          </div>
                        </div>
                      </td>
                      <td data-label="Teléfono" className="vx-num">{driver.telefono}</td>
                      <td data-label="NSS" className="vx-num">{driver.numero_seguro_social}</td>
                      <td data-label="Rating">
                        <span className="driver-rating-chip">
                          <DriverStars rating={driver.rating} />
                          <span className="vx-num">{formatDriverRating(driver.rating)}</span>
                        </span>
                      </td>
                      <td data-label="Imagen" className="driver-image-cell">
                        {driver.imagen_url ? (
                          <img
                            src={driver.imagen_url}
                            alt={driver.nombre}
                            className="driver-list-image"
                          />
                        ) : (
                          <div className="driver-list-image driver-list-image-placeholder">
                            {driver.nombre?.charAt(0) || 'C'}
                          </div>
                        )}
                      </td>
                      <td className="vx-card-table__actions">
                        <div className="driver-actions">
                          <button
                            type="button"
                            className="btn btn-outline"
                            aria-label={`Ver a ${driver.nombre}`}
                            onClick={(event) => {
                              event.stopPropagation();
                              navigate(`/drivers/${driver.id}`);
                            }}
                          >
                            Ver
                          </button>
                          <button
                            type="button"
                            className="btn btn-primary"
                            aria-label={`Editar a ${driver.nombre}`}
                            onClick={(event) => {
                              event.stopPropagation();
                              navigate(`/drivers/${driver.id}/edit`);
                            }}
                          >
                            Editar
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : drivers.length === 0 ? (
            <PageState
              icon={LuUsers}
              title="Aún no hay conductores registrados"
              text="Da de alta al primer conductor para asignarle unidades, documentos y ratings."
              action={<Link to="/drivers/create" className="btn btn-primary">Crear el primero</Link>}
            />
          ) : (
            <PageState
              icon={LuSearchX}
              title="Sin coincidencias"
              text="No se encontraron conductores con los filtros actuales."
              action={(
                <>
                  <button type="button" className="btn btn-outline" onClick={clearFilters}>Limpiar filtros</button>
                  <Link to="/drivers/create" className="btn btn-primary">Añadir conductor</Link>
                </>
              )}
            />
          )}
        </div>
      </div>
    </div>
  );
}
