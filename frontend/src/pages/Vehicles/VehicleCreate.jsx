import { useRef, useState } from 'react';
import { LuArrowLeft, LuImagePlus, LuX } from 'react-icons/lu';
import { Link, useNavigate } from 'react-router-dom';
import NotificationModal from '@components/Notifications/NotificationModal';
import { VEHICLE_TYPE_OPTIONS } from '../../constants/vehicleTypes';
import './VehicleCreate.css';

export default function VehicleCreate() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [notification, setNotification] = useState(null);
  const [errors, setErrors] = useState({});
  const formRef = useRef(null);
  const [formData, setFormData] = useState({
    numeroEconomico: '',
    tipoCarro: '',
    propietarioNombre: '',
    placa: '',
    numeroSerie: '',
    marca: '',
    modelo: '',
    color: '',
    capacidadKg: '',
    descripcion: '',
    imagen: null,
    imagenPreview: null
  });

  const handleChange = (event) => {
    const { name, value } = event.target;
    setFormData((current) => ({ ...current, [name]: value }));
    if (errors[name]) {
      setErrors((current) => {
        const next = { ...current };
        delete next[name];
        return next;
      });
    }
  };

  // Props de accesibilidad para un campo: marca de inválido y enlace al mensaje de error.
  const fieldProps = (name) => (errors[name]
    ? { 'aria-invalid': true, 'aria-describedby': `${name}-error` }
    : {});

  const renderError = (name) => (errors[name]
    ? <p id={`${name}-error`} className="vx-field-error">{errors[name]}</p>
    : null);

  const handleImageChange = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onloadend = () => {
      setFormData((current) => ({
        ...current,
        imagen: file,
        imagenPreview: reader.result
      }));
      setErrors((current) => {
        const next = { ...current };
        delete next.imagen;
        return next;
      });
    };
    reader.readAsDataURL(file);
  };

  const removeImage = () => {
    setFormData((current) => ({ ...current, imagen: null, imagenPreview: null }));
  };

  const REQUIRED_MESSAGES = {
    numeroEconomico: 'Escribe el número económico.',
    tipoCarro: 'Selecciona el tipo de carro.',
    propietarioNombre: 'Escribe el nombre del propietario.',
    placa: 'Escribe la placa.',
    numeroSerie: 'Escribe el número de serie.',
    marca: 'Escribe la marca.',
    modelo: 'Escribe el año del modelo.'
  };

  const validate = () => {
    const nextErrors = {};
    Object.entries(REQUIRED_MESSAGES).forEach(([name, message]) => {
      if (!String(formData[name] || '').trim()) nextErrors[name] = message;
    });

    const year = Number(formData.modelo);
    if (formData.modelo && (!Number.isInteger(year) || year < 1900 || year > 2100)) {
      nextErrors.modelo = 'El año del modelo debe estar entre 1900 y 2100.';
    }

    if (formData.capacidadKg !== '' && Number(formData.capacidadKg) < 0) {
      nextErrors.capacidadKg = 'La capacidad no puede ser negativa.';
    } else if (formData.capacidadKg !== '' && !Number.isInteger(Number(formData.capacidadKg))) {
      nextErrors.capacidadKg = 'La capacidad debe ser un número entero.';
    }

    const missingFields = Object.keys(nextErrors).length > 0;
    if (!formData.imagen) {
      nextErrors.imagen = 'Sube una fotografía del vehículo.';
    }

    setErrors(nextErrors);

    if (Object.keys(nextErrors).length === 0) return true;

    // Lleva el foco al primer campo con error para que se corrija de inmediato.
    window.requestAnimationFrame(() => {
      formRef.current?.querySelector('[aria-invalid="true"]')?.focus();
    });

    setNotification(missingFields
      ? {
        type: 'error',
        title: 'Campos requeridos',
        message: 'Completa todos los campos obligatorios (*).'
      }
      : {
        type: 'error',
        title: 'Imagen requerida',
        message: 'Debes subir una imagen del vehículo.'
      });
    return false;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!validate()) return;

    setLoading(true);
    setNotification(null);

    try {
      const token = localStorage.getItem('authToken');
      if (!token) {
        throw new Error('No estás autenticado. Por favor inicia sesión.');
      }

      const submitData = new FormData();
      submitData.append('numero_economico', formData.numeroEconomico);
      submitData.append('tipo_carro', formData.tipoCarro);
      submitData.append('propietario_nombre', formData.propietarioNombre);
      submitData.append('placa', formData.placa.toUpperCase());
      submitData.append('numero_serie', formData.numeroSerie);
      submitData.append('marca', formData.marca);
      submitData.append('modelo', parseInt(formData.modelo, 10));
      submitData.append('color', formData.color || '');
      submitData.append('capacidad_kg', formData.capacidadKg ? parseInt(formData.capacidadKg, 10) : '');
      submitData.append('descripcion', formData.descripcion || '');

      if (formData.imagen) {
        submitData.append('imagen', formData.imagen);
      }

      const response = await fetch('/api/vehicles', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`
        },
        body: submitData
      });

      const responseData = await response.json();
      if (!response.ok) {
        throw new Error(responseData.message || 'Error al registrar el vehículo.');
      }

      setNotification({
        type: 'success',
        title: 'Vehículo registrado',
        message: `${formData.numeroEconomico} - Placa: ${formData.placa.toUpperCase()}`
      });

      setTimeout(() => navigate('/vehicles'), 1500);
    } catch (error) {
      setNotification({
        type: 'error',
        title: 'Error al registrar',
        message: error.message || 'Ocurrió un error al registrar el vehículo.'
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="vehicle-create">
      <div className="form-header">
        <Link to="/vehicles" className="btn btn-outline">
          <LuArrowLeft aria-hidden="true" /> Volver
        </Link>
        <div className="entity-create-tabs" aria-label="Tipo de alta">
          <span className="entity-create-tab active">Vehículo</span>
          <Link to="/drivers/create" className="entity-create-tab">Conductor</Link>
        </div>
        <div>
          <h1>Registro de Nuevo Vehículo</h1>
          <p className="subtitle">Información básica del vehículo</p>
        </div>
      </div>

      {notification && (
        <NotificationModal
          type={notification.type}
          title={notification.title}
          message={notification.message}
          onClose={() => setNotification(null)}
        />
      )}

      <div className="card">
        <form onSubmit={handleSubmit} noValidate ref={formRef}>
          <p className="vx-form-note">Los campos marcados con <span className="vx-required" aria-hidden="true">*</span> son obligatorios.</p>
          <div className="form-section">
            <h2 className="form-section-title"><span className="vx-step-num" aria-hidden="true">1</span>Información Básica del Vehículo</h2>

            <div className="form-row">
              <div className="form-group">
                <label htmlFor="numeroEconomico">Número Económico <span className="vx-required" aria-hidden="true">*</span></label>
                <input
                  id="numeroEconomico"
                  type="text"
                  name="numeroEconomico"
                  {...fieldProps('numeroEconomico')}
                  value={formData.numeroEconomico}
                  onChange={handleChange}
                  placeholder="VEH-001"
                  required
                />
                {renderError('numeroEconomico')}
              </div>

              <div className="form-group">
                <label htmlFor="tipoCarro">Tipo de Carro <span className="vx-required" aria-hidden="true">*</span></label>
                <select
                  id="tipoCarro"
                  name="tipoCarro"
                  {...fieldProps('tipoCarro')}
                  value={formData.tipoCarro}
                  onChange={handleChange}
                  required
                >
                  <option value="">Selecciona un tipo</option>
                  {VEHICLE_TYPE_OPTIONS.map((option) => (
                    <option key={option} value={option}>{option}</option>
                  ))}
                </select>
                {renderError('tipoCarro')}
              </div>

              <div className="form-group">
                <label htmlFor="propietarioNombre">Nombre del Propietario <span className="vx-required" aria-hidden="true">*</span></label>
                <input
                  id="propietarioNombre"
                  type="text"
                  name="propietarioNombre"
                  {...fieldProps('propietarioNombre')}
                  value={formData.propietarioNombre}
                  onChange={handleChange}
                  placeholder="Juan Rodriguez"
                  required
                />
                {renderError('propietarioNombre')}
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label htmlFor="placa">Placa <span className="vx-required" aria-hidden="true">*</span></label>
                <input
                  id="placa"
                  type="text"
                  name="placa"
                  {...fieldProps('placa')}
                  value={formData.placa}
                  onChange={handleChange}
                  placeholder="ABC-1234"
                  required
                />
                {renderError('placa')}
              </div>

              <div className="form-group">
                <label htmlFor="numeroSerie">Número de Serie <span className="vx-required" aria-hidden="true">*</span></label>
                <input
                  id="numeroSerie"
                  type="text"
                  name="numeroSerie"
                  {...fieldProps('numeroSerie')}
                  value={formData.numeroSerie}
                  onChange={handleChange}
                  placeholder="1G1FB1S52D1234567"
                  required
                />
                {renderError('numeroSerie')}
              </div>

              <div className="form-group">
                <label htmlFor="marca">Marca <span className="vx-required" aria-hidden="true">*</span></label>
                <input
                  id="marca"
                  type="text"
                  name="marca"
                  {...fieldProps('marca')}
                  value={formData.marca}
                  onChange={handleChange}
                  placeholder="Toyota"
                  required
                />
                {renderError('marca')}
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label htmlFor="modelo">Año del modelo <span className="vx-required" aria-hidden="true">*</span></label>
                <input
                  id="modelo"
                  type="number"
                  name="modelo"
                  {...fieldProps('modelo')}
                  value={formData.modelo}
                  onChange={handleChange}
                  placeholder="2023"
                  min="1900"
                  max="2100"
                  required
                />
                {renderError('modelo')}
              </div>

              <div className="form-group">
                <label htmlFor="color">Color</label>
                <input
                  id="color"
                  type="text"
                  name="color"
                  value={formData.color}
                  onChange={handleChange}
                  placeholder="Blanco"
                />
              </div>

              <div className="form-group">
                <label htmlFor="capacidadKg">Capacidad (Kg)</label>
                <input
                  id="capacidadKg"
                  type="number"
                  name="capacidadKg"
                  {...fieldProps('capacidadKg')}
                  value={formData.capacidadKg}
                  onChange={handleChange}
                  placeholder="1000"
                  min="0"
                />
                {renderError('capacidadKg')}
              </div>
            </div>

            <div className="form-row">
              <div className="form-group full-width">
                <label htmlFor="descripcion">Descripción</label>
                <textarea
                  id="descripcion"
                  name="descripcion"
                  value={formData.descripcion}
                  onChange={handleChange}
                  placeholder="Descripción adicional del vehículo..."
                  rows="3"
                />
              </div>
            </div>
          </div>

          <div className="form-section">
            <h2 className="form-section-title"><span className="vx-step-num" aria-hidden="true">2</span>Fotografía del Vehículo <span className="vx-required" aria-hidden="true">*</span></h2>

            <div className="photo-upload-container">
              {formData.imagenPreview ? (
                <div className="photo-preview-box">
                  <img src={formData.imagenPreview} alt="Vista previa" />
                  <button
                    type="button"
                    onClick={removeImage}
                    className="btn-remove-photo"
                    aria-label="Quitar fotografía"
                  >
                    <LuX aria-hidden="true" />
                  </button>
                </div>
              ) : (
                <label htmlFor="imagen" className="photo-upload-placeholder">
                  <div className="upload-icon" aria-hidden="true"><LuImagePlus /></div>
                  <div className="upload-text">
                    Haz clic para seleccionar la imagen del vehículo
                  </div>
                </label>
              )}

              <input
                id="imagen"
                type="file"
                accept="image/*"
                onChange={handleImageChange}
                className="sr-only"
                {...fieldProps('imagen')}
              />
            </div>
            {renderError('imagen')}
          </div>

          <div className="form-section">
            <h2 className="form-section-title"><span className="vx-step-num" aria-hidden="true">3</span>Conductores</h2>
            <div className="entity-create-helper">
              <p>También puedes dar de alta conductores desde aquí y después continuar con la asignación.</p>
              <Link to="/drivers/create" className="btn btn-outline">
                Ir a Crear Conductor
              </Link>
            </div>
          </div>

          <div className="form-actions">
            <Link to="/vehicles" className="btn btn-outline">
              Cancelar
            </Link>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={loading}
            >
              {loading ? 'Registrando...' : 'Registrar Vehículo'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
