import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { LuArrowLeft, LuRoute } from 'react-icons/lu';
import { PageHeader, PageSkeleton, PageState } from '../../components/PageState/PageState';
import { fetchRouteById, fetchRouteDependencies, updateRoute } from './routeApi';
import {
  buildRoutePayload,
  formatRouteStatus,
  getRouteCode,
  getVehicleLabel,
  mapRouteToForm,
  ROUTE_STATUS_OPTIONS,
  ROUTE_TYPE_OPTIONS
} from './routeHelpers';
import './OrderEdit.css';

const OrderEdit = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [formData, setFormData] = useState(null);
  const [drivers, setDrivers] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    const loadPage = async () => {
      try {
        setLoading(true);
        const [route, dependencies] = await Promise.all([
          fetchRouteById(id),
          fetchRouteDependencies()
        ]);
        setFormData(mapRouteToForm(route));
        setDrivers(dependencies.drivers);
        setVehicles(dependencies.vehicles);
        setError(null);
      } catch (loadError) {
        setError(loadError.message);
      } finally {
        setLoading(false);
      }
    };

    loadPage();
  }, [id]);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setFormData((current) => ({
      ...current,
      [name]: value
    }));
  };

  const handleStatusSelect = (status) => {
    setFormData((current) => ({
      ...current,
      estatus: status
    }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    try {
      setSaving(true);
      await updateRoute(id, buildRoutePayload(formData));
      navigate(`/routes/${id}`);
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="order-edit"><PageSkeleton tiles={0} panels={2} rows={2} label="Cargando ruta…" /></div>;
  }

  if (!formData) {
    return (
      <div className="order-edit">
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
    <div className="order-edit">
      <PageHeader
        eyebrow="Rutas"
        title={`Editar ruta ${getRouteCode({ id })}`}
        caption="Actualiza estatus, asignaciones y datos operativos. Los campos con * son obligatorios."
        actions={(
          <Link to="/routes" className="btn btn-outline">
            <LuArrowLeft aria-hidden="true" />
            Volver
          </Link>
        )}
      />

      {error && <div className="alert alert-danger" role="alert">{error}</div>}

      <form onSubmit={handleSubmit} className="order-form">
        <section className="form-section">
          <h2 className="form-section-title"><span className="vx-step-num" aria-hidden="true">1</span>Asignación operativa</h2>
          <div className="form-row">
            <div className="form-group">
              <label htmlFor="order-edit-conductor-id">Conductor *</label>
              <select id="order-edit-conductor-id" name="conductor_id" value={formData.conductor_id} onChange={handleChange} required>
                <option value="">Selecciona un conductor</option>
                {drivers.map((driver) => (
                  <option key={driver.id} value={driver.id}>{driver.nombre}</option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label htmlFor="order-edit-vehiculo-id">Vehículo *</label>
              <select id="order-edit-vehiculo-id" name="vehiculo_id" value={formData.vehiculo_id} onChange={handleChange} required>
                <option value="">Selecciona un vehículo</option>
                {vehicles.map((vehicle) => (
                  <option key={vehicle.id} value={vehicle.id}>{getVehicleLabel(vehicle)}</option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <span className="form-label" id="order-edit-estatus-label">Estatus *</span>
              <div className="route-status-buttons" role="group" aria-labelledby="order-edit-estatus-label">
                {ROUTE_STATUS_OPTIONS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    className={`route-status-btn ${formData.estatus === option.value ? 'active' : ''}`}
                    onClick={() => handleStatusSelect(option.value)}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
              <select name="estatus" value={formData.estatus} onChange={handleChange}>
                {ROUTE_STATUS_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </div>
          </div>
        </section>

        <section className="form-section">
          <h2 className="form-section-title"><span className="vx-step-num" aria-hidden="true">2</span>Ruta y logística</h2>
          <div className="form-row">
            <div className="form-group">
              <label htmlFor="order-edit-origen">Origen *</label>
              <input id="order-edit-origen" type="text" name="origen" value={formData.origen} onChange={handleChange} required />
            </div>
            <div className="form-group">
              <label htmlFor="order-edit-destino">Destino *</label>
              <input id="order-edit-destino" type="text" name="destino" value={formData.destino} onChange={handleChange} required />
            </div>
            <div className="form-group">
              <label htmlFor="order-edit-tipo-unidad">Tipo de unidad *</label>
              <select id="order-edit-tipo-unidad" aria-required="true" name="tipo_unidad" value={formData.tipo_unidad} onChange={handleChange}>
                {ROUTE_TYPE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="form-row">
            <div className="form-group">
              <label htmlFor="order-edit-kilometros-programados">Kilómetros programados *</label>
              <input id="order-edit-kilometros-programados" type="number" min="0" step="0.01" name="kilometros_programados" value={formData.kilometros_programados} onChange={handleChange} required />
            </div>
            <div className="form-group">
              <label htmlFor="order-edit-metros-cubicos-enviados">Metros cúbicos enviados *</label>
              <input id="order-edit-metros-cubicos-enviados" type="number" min="0" step="0.01" name="metros_cubicos_enviados" value={formData.metros_cubicos_enviados} onChange={handleChange} required />
            </div>
            <div className="form-group">
              <label htmlFor="order-edit-valor-monetario">Valor monetario *</label>
              <input id="order-edit-valor-monetario" type="number" min="0" step="0.01" name="valor_monetario" value={formData.valor_monetario} onChange={handleChange} required />
            </div>
          </div>
        </section>

        <section className="form-section">
          <h2 className="form-section-title"><span className="vx-step-num" aria-hidden="true">3</span>Fechas y seguimiento</h2>
          <div className="form-row">
            <div className="form-group">
              <label htmlFor="order-edit-fecha-registro">Fecha de registro *</label>
              <input id="order-edit-fecha-registro" type="date" name="fecha_registro" value={formData.fecha_registro} onChange={handleChange} required />
            </div>
            <div className="form-group">
              <label htmlFor="order-edit-fecha-entrega">Fecha de entrega *</label>
              <input id="order-edit-fecha-entrega" type="date" name="fecha_entrega" value={formData.fecha_entrega} onChange={handleChange} required />
            </div>
            <div className="form-group">
              <label htmlFor="order-edit-estatus-actual">Estatus actual</label>
              <input id="order-edit-estatus-actual" type="text" value={formatRouteStatus(formData.estatus)} disabled />
            </div>
          </div>
          <div className="form-group">
            <label htmlFor="order-edit-descripcion">Descripción</label>
            <textarea id="order-edit-descripcion" name="descripcion" value={formData.descripcion} onChange={handleChange} rows="3"></textarea>
          </div>
          <div className="form-group">
            <label htmlFor="order-edit-observaciones">Observaciones</label>
            <textarea id="order-edit-observaciones" name="observaciones" value={formData.observaciones} onChange={handleChange} rows="3"></textarea>
          </div>
        </section>

        <div className="form-actions">
          <button type="button" onClick={() => navigate('/routes')} className="btn btn-outline">
            Cancelar
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Guardando…' : 'Guardar cambios'}
          </button>
        </div>
      </form>
    </div>
  );
};

export default OrderEdit;
