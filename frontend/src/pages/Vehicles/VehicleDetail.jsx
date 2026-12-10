import { useParams, Link, useNavigate } from 'react-router-dom';
import { LuArrowLeft, LuClipboardList, LuFolderOpen, LuHistory, LuPencil, LuQrCode, LuSettings } from 'react-icons/lu';
import { mockVehicles } from '../../data/mockData';
import './VehicleDetail.css';

export default function VehicleDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const vehicle = mockVehicles.find(v => v.id === parseInt(id));

  if (!vehicle) {
    return (
      <div className="vehicle-detail">
        <div className="alert alert-danger">
          Vehículo no encontrado
        </div>
        <Link to="/vehicles" className="btn btn-primary">
          Volver a Vehículos
        </Link>
      </div>
    );
  }

  const getStatusColor = (status) => {
    switch(status) {
      case 'En ruta': return 'var(--color-success)';
      case 'Disponible': return 'var(--color-primary-strong)';
      case 'Mantenimiento': return 'var(--color-warning-text)';
      case 'Inactivo': return 'var(--color-danger)';
      default: return 'var(--color-primary-dark)';
    }
  };

  return (
    <div className="vehicle-detail">
      <div className="detail-header">
        <Link to="/vehicles" className="btn btn-outline"><LuArrowLeft aria-hidden="true" /> Volver</Link>
      </div>

      {/* Tarjeta Principal */}
      <div className="card">
        <div className="detail-hero">
          <div className="hero-content">
            <h1>{vehicle.plate}</h1>
            <p className="model-name">{vehicle.model}</p>
            <span className="badge" style={{ backgroundColor: getStatusColor(vehicle.status) + '33', color: getStatusColor(vehicle.status) }}>
              {vehicle.status}
            </span>
          </div>
          <div className="hero-actions">
            <button 
              className="btn btn-secondary"
              onClick={() => navigate(`/vehicles/${id}/edit`)}
            >
              <LuPencil aria-hidden="true" /> Editar
            </button>
            <button 
              className="btn btn-outline"
              onClick={() => navigate(`/vehicles/${id}/history`)}
            >
              <LuHistory aria-hidden="true" /> Historial
            </button>
          </div>
        </div>
      </div>

      {/* Grid de información */}
      <div className="detail-grid">
        {/* Información General */}
        <div className="card">
          <div className="card-header">Información General</div>
          <div className="detail-items">
            <div className="detail-item">
              <span className="label">Placa</span>
              <span className="value">{vehicle.plate}</span>
            </div>
            <div className="detail-item">
              <span className="label">Modelo</span>
              <span className="value">{vehicle.model}</span>
            </div>
            <div className="detail-item">
              <span className="label">Tipo</span>
              <span className="value">{vehicle.type}</span>
            </div>
            <div className="detail-item">
              <span className="label">Estado</span>
              <span className="value">
                <span className="badge" style={{ backgroundColor: getStatusColor(vehicle.status) + '33', color: getStatusColor(vehicle.status) }}>
                  {vehicle.status}
                </span>
              </span>
            </div>
          </div>
        </div>

        {/* Especificaciones Técnicas */}
        <div className="card">
          <div className="card-header">Especificaciones Técnicas</div>
          <div className="detail-items">
            <div className="detail-item">
              <span className="label">Capacidad</span>
              <span className="value">{Number(vehicle.capacity || 0).toLocaleString('es-MX')} kg</span>
            </div>
            <div className="detail-item">
              <span className="label">Kilometraje</span>
              <span className="value">{Number(vehicle.mileage || 0).toLocaleString('es-MX')} km</span>
            </div>
            <div className="detail-item">
              <span className="label">Combustible</span>
              <span className="value">{vehicle.fuelLevel}%</span>
            </div>
            <div className="detail-item">
              <span className="label">Último Mantenimiento</span>
              <span className="value">{new Date(vehicle.lastMaintenance).toLocaleDateString('es-MX')}</span>
            </div>
          </div>
        </div>

        {/* Conductor Asignado */}
        <div className="card">
          <div className="card-header">Conductor Asignado</div>
          <div className="detail-items">
            {vehicle.driverId ? (
              <>
                <div className="detail-item">
                  <span className="label">ID Conductor</span>
                  <span className="value">#{vehicle.driverId}</span>
                </div>
                <div className="detail-item">
                  <span className="label">Acción</span>
                  <button 
                    className="btn btn-sm btn-outline"
                    onClick={() => navigate(`/drivers/${vehicle.driverId}`)}
                  >
                    Ver Conductor
                  </button>
                </div>
              </>
            ) : (
              <p className="text-muted">Sin conductor asignado</p>
            )}
          </div>
        </div>
      </div>

      {/* Tabs de información adicional */}
      <div className="card">
        <div className="card-header">Opciones Adicionales</div>
        <div className="detail-options">
          <button 
            className="option-btn"
            onClick={() => navigate(`/vehicles/${id}/file`)}
          >
            <span className="option-icon" aria-hidden="true"><LuFolderOpen /></span>
            <span className="option-text">Expediente</span>
          </button>
          <button 
            className="option-btn"
            onClick={() => navigate(`/vehicles/${id}/event`)}
          >
            <span className="option-icon" aria-hidden="true"><LuSettings /></span>
            <span className="option-text">Nuevo Evento</span>
          </button>
          <button 
            className="option-btn"
            onClick={() => navigate(`/vehicles/${id}/history`)}
          >
            <span className="option-icon" aria-hidden="true"><LuClipboardList /></span>
            <span className="option-text">Historial de Estado</span>
          </button>
          <button 
            className="option-btn"
            onClick={() => navigate(`/vehicles/${id}/qr`)}
          >
            <span className="option-icon" aria-hidden="true"><LuQrCode /></span>
            <span className="option-text">Código QR</span>
          </button>
        </div>
      </div>
    </div>
  );
}
