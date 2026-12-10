import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LuArrowLeft } from 'react-icons/lu';
import { PageHeader } from '../../components/PageState/PageState';
import { createRoute, fetchRouteDependencies } from './routeApi';
import {
  buildRoutePayload,
  createEmptyRouteForm,
  getVehicleLabel,
  ROUTE_TYPE_OPTIONS
} from './routeHelpers';
import './OrderCreate.css';

const OrderCreate = () => {
  const navigate = useNavigate();
  const [formData, setFormData] = useState(createEmptyRouteForm);
  const [drivers, setDrivers] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [loadingDependencies, setLoadingDependencies] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    const loadDependencies = async () => {
      try {
        setLoadingDependencies(true);
        const data = await fetchRouteDependencies();
        setDrivers(data.drivers);
        setVehicles(data.vehicles);
        setError(null);
      } catch (loadError) {
        setError(loadError.message);
      } finally {
        setLoadingDependencies(false);
      }
    };

    loadDependencies();
  }, []);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setFormData((current) => ({
      ...current,
      [name]: value
    }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    try {
      setSaving(true);
      await createRoute(buildRoutePayload(formData));
      navigate('/routes');
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="order-create">
      <PageHeader
        eyebrow="Rutas"
        title="Crear nueva ruta"
        caption="Registra la ruta, unidad, conductor y valor monetario. Los campos con * son obligatorios."
        actions={(
          <Link to="/routes" className="btn btn-outline">
            <LuArrowLeft aria-hidden="true" />
            Volver
          </Link>
        )}
      />

      {error && (
        <div className="alert alert-danger" role="alert">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="order-form">
        <section className="form-section">
          <h2 className="form-section-title"><span className="vx-step-num" aria-hidden="true">1</span>Asignación operativa</h2>
          <div className="form-row">
            <div className="form-group">
              <label htmlFor="order-create-conductor-id">Conductor *</label>
              <select id="order-create-conductor-id" name="conductor_id" value={formData.conductor_id} onChange={handleChange} required disabled={loadingDependencies}>
                <option value="">Selecciona un conductor</option>
                {drivers.map((driver) => (
                  <option key={driver.id} value={driver.id}>
                    {driver.nombre}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label htmlFor="order-create-vehiculo-id">Vehículo *</label>
              <select id="order-create-vehiculo-id" name="vehiculo_id" value={formData.vehiculo_id} onChange={handleChange} required disabled={loadingDependencies}>
                <option value="">Selecciona un vehículo</option>
                {vehicles.map((vehicle) => (
                  <option key={vehicle.id} value={vehicle.id}>
                    {getVehicleLabel(vehicle)}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label htmlFor="order-create-tipo-unidad">Tipo de unidad *</label>
              <select id="order-create-tipo-unidad" aria-required="true" name="tipo_unidad" value={formData.tipo_unidad} onChange={handleChange}>
                {ROUTE_TYPE_OPTIONS.map((option) => (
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
              <label htmlFor="order-create-origen">Origen *</label>
              <input id="order-create-origen" type="text" name="origen" value={formData.origen} onChange={handleChange} required />
            </div>
            <div className="form-group">
              <label htmlFor="order-create-destino">Destino *</label>
              <input id="order-create-destino" type="text" name="destino" value={formData.destino} onChange={handleChange} required />
            </div>
          </div>
          <div className="form-row">
            <div className="form-group">
              <label htmlFor="order-create-kilometros-programados">Kilómetros programados *</label>
              <input id="order-create-kilometros-programados" type="number" min="0" step="0.01" name="kilometros_programados" value={formData.kilometros_programados} onChange={handleChange} required />
            </div>
            <div className="form-group">
              <label htmlFor="order-create-metros-cubicos-enviados">Metros cúbicos enviados *</label>
              <input id="order-create-metros-cubicos-enviados" type="number" min="0" step="0.01" name="metros_cubicos_enviados" value={formData.metros_cubicos_enviados} onChange={handleChange} required />
            </div>
            <div className="form-group">
              <label htmlFor="order-create-valor-monetario">Valor monetario *</label>
              <input id="order-create-valor-monetario" type="number" min="0" step="0.01" name="valor_monetario" value={formData.valor_monetario} onChange={handleChange} required />
            </div>
          </div>
        </section>

        <section className="form-section">
          <h2 className="form-section-title"><span className="vx-step-num" aria-hidden="true">3</span>Fechas y seguimiento</h2>
          <div className="form-row">
            <div className="form-group">
              <label htmlFor="order-create-fecha-registro">Fecha de registro *</label>
              <input id="order-create-fecha-registro" type="date" name="fecha_registro" value={formData.fecha_registro} onChange={handleChange} required />
            </div>
            <div className="form-group">
              <label htmlFor="order-create-fecha-entrega">Fecha de entrega *</label>
              <input id="order-create-fecha-entrega" type="date" name="fecha_entrega" value={formData.fecha_entrega} onChange={handleChange} required />
            </div>
          </div>
          <div className="form-group">
            <label htmlFor="order-create-descripcion">Descripción</label>
            <textarea id="order-create-descripcion" name="descripcion" value={formData.descripcion} onChange={handleChange} rows="3"></textarea>
          </div>
          <div className="form-group">
            <label htmlFor="order-create-observaciones">Observaciones</label>
            <textarea id="order-create-observaciones" name="observaciones" value={formData.observaciones} onChange={handleChange} rows="3"></textarea>
          </div>
        </section>

        <div className="form-actions">
          <button type="button" onClick={() => navigate('/routes')} className="btn btn-outline">
            Cancelar
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving || loadingDependencies}>
            {saving ? 'Guardando…' : 'Crear ruta'}
          </button>
        </div>
      </form>
    </div>
  );
};

export default OrderCreate;
