import { useEffect, useState } from 'react';
import { LuArrowLeft, LuHistory } from 'react-icons/lu';
import { PageSkeleton, PageState } from '../../components/PageState/PageState';
import { Link, useNavigate, useParams } from 'react-router-dom';
import './VehicleStatusHistory.css';

const formatDateTime = (value) => {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;

  return new Intl.DateTimeFormat('es-MX', {
    timeZone: 'UTC',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  }).format(date);
};

const formatValue = (value) => {
  if (value === null || value === undefined || value === '') return 'Vacío';
  if (typeof value === 'number') return value.toLocaleString('es-MX');
  return String(value);
};

const getActionLabel = (action) => {
  switch (action) {
    case 'crear': return 'Creación';
    case 'actualizar': return 'Actualizó';
    case 'eliminar': return 'Eliminación';
    case 'agregar_archivo': return 'Agregó archivo';
    case 'eliminar_archivo': return 'Eliminó archivo';
    default: return action || '-';
  }
};

const renderEntryChanges = (entry) => {
  const details = entry.detalles_json || {};
  const blocks = [];

  if (Array.isArray(details.changes) && details.changes.length > 0) {
    blocks.push(
      <div key='changes' className='history-change-block'>
        <p className='history-change-title'>Cambios</p>
        {details.changes.map((change, index) => (
          <p key={`${change.field || change.label}-${index}`}>
            <strong>{change.label || change.field}:</strong> {formatValue(change.before)} → {formatValue(change.after)}
          </p>
        ))}
      </div>
    );
  }

  if (Array.isArray(details.elementos_actualizados) && details.elementos_actualizados.length > 0) {
    blocks.push(
      <div key='elements' className='history-change-block'>
        <p className='history-change-title'>Elementos de seguridad</p>
        {details.elementos_actualizados.map((item, itemIndex) => (
          <div key={`element-${item.elemento_seguridad_id || itemIndex}`} className='history-subgroup'>
            <p><strong>{item.elemento_nombre || `Elemento ${item.elemento_seguridad_id || itemIndex}`}</strong></p>
            {(item.changes || []).map((change, changeIndex) => (
              <p key={`${change.field || change.label}-${changeIndex}`}>
                <strong>{change.label || change.field}:</strong> {formatValue(change.before)} → {formatValue(change.after)}
              </p>
            ))}
          </div>
        ))}
      </div>
    );
  }

  if (Array.isArray(details.estado_changes) && details.estado_changes.length > 0) {
    blocks.push(
      <div key='status' className='history-change-block'>
        <p className='history-change-title'>Estado</p>
        {details.estado_changes.map((change, index) => (
          <p key={`${change.field || change.label}-${index}`}>
            <strong>{change.label || change.field}:</strong> {formatValue(change.before)} → {formatValue(change.after)}
          </p>
        ))}
      </div>
    );
  }

  if (Array.isArray(details.descripciones_actualizadas) && details.descripciones_actualizadas.length > 0) {
    blocks.push(
      <div key='photo-descriptions' className='history-change-block'>
        <p className='history-change-title'>Descripciones de fotos</p>
        {details.descripciones_actualizadas.map((change, index) => (
          <p key={`${change.field || change.label}-${index}`}>
            <strong>{change.label || change.field}:</strong> {formatValue(change.before)} → {formatValue(change.after)}
          </p>
        ))}
      </div>
    );
  }

  if (Array.isArray(details.fotos_agregadas) && details.fotos_agregadas.length > 0) {
    blocks.push(
      <div key='photo-added' className='history-change-block'>
        <p className='history-change-title'>Fotos agregadas o reemplazadas</p>
        {details.fotos_agregadas.map((item, index) => (
          <p key={`${item.field}-${index}`}>{item.label}</p>
        ))}
      </div>
    );
  }

  if (Array.isArray(details.fotos_eliminadas) && details.fotos_eliminadas.length > 0) {
    blocks.push(
      <div key='photo-removed' className='history-change-block'>
        <p className='history-change-title'>Fotos eliminadas</p>
        {details.fotos_eliminadas.map((item, index) => (
          <p key={`${item.field}-${index}`}>{item.label}</p>
        ))}
      </div>
    );
  }

  if (Array.isArray(details.archivos_agregados) && details.archivos_agregados.length > 0) {
    blocks.push(
      <div key='files-added' className='history-change-block'>
        <p className='history-change-title'>Archivos agregados</p>
        {details.archivos_agregados.map((fileName, index) => (
          <p key={`${fileName}-${index}`}>{fileName}</p>
        ))}
      </div>
    );
  }

  return blocks;
};

const getModuleLabel = (moduleName) => {
  switch (moduleName) {
    case 'documentos': return 'Documentos';
    case 'mantenimiento': return 'Mantenimiento';
    case 'gasolina': return 'Diesel';
    case 'parametros': return 'Parámetros';
    case 'fotos': return 'Fotografías';
    default: return moduleName || 'General';
  }
};

const getModuleColor = (moduleName) => {
  switch (moduleName) {
    case 'documentos': return 'var(--color-primary-strong)';
    case 'mantenimiento': return 'var(--color-warning-text)';
    case 'gasolina': return 'var(--color-primary-dark)';
    case 'parametros': return 'var(--color-text)';
    case 'fotos': return 'var(--color-success-text)';
    default: return 'var(--color-text-light)';
  }
};

const buildHistoryTarget = (vehicleId, entry) => {
  const sectionByModule = {
    documentos: 'documents',
    mantenimiento: 'maintenance',
    gasolina: 'gasoline',
    parametros: 'parameters',
    fotos: 'photos'
  };

  const section = sectionByModule[entry.modulo];
  if (!section) {
    return `/vehicles/${vehicleId}/edit`;
  }

  const params = new URLSearchParams();
  params.set('section', section);
  params.set('historyId', entry.id);

  const action = entry.accion || '';
  const entityType = entry.entidad_tipo || '';
  const entityId = entry.entidad_id || '';
  const details = entry.detalles_json || {};

  const isDeletion = action === 'eliminar';
  if (!isDeletion) {
    if (section === 'documents' && entityType === 'document' && entityId) {
      params.set('documentId', entityId);
    }

    if (section === 'maintenance' && entityType === 'maintenance_record' && entityId) {
      params.set('maintenanceId', entityId);
    }

    if (section === 'gasoline' && entityType === 'gasoline_record' && entityId) {
      params.set('gasolineId', entityId);
    }
  }

  if (action === 'eliminar_archivo') {
    if (section === 'documents' && details.documento_id) {
      params.set('documentId', String(details.documento_id));
    }
    if (section === 'maintenance' && details.maintenance_id) {
      params.set('maintenanceId', String(details.maintenance_id));
    }
    if (section === 'gasoline' && details.gasoline_id) {
      params.set('gasolineId', String(details.gasoline_id));
    }
  }

  return `/vehicles/${vehicleId}/edit?${params.toString()}`;
};

export default function VehicleStatusHistory() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [vehicle, setVehicle] = useState(null);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const fetchData = async () => {
      try {
        setLoading(true);
        setError(null);
        const token = localStorage.getItem('authToken');

        const [vehicleResponse, historyResponse] = await Promise.all([
          fetch(`/api/vehicles/${id}`, {
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json'
            }
          }),
          fetch(`/api/vehicles/${id}/history`, {
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json'
            }
          })
        ]);

        if (!vehicleResponse.ok || !historyResponse.ok) {
          throw new Error('No se pudo cargar el historial');
        }

        const vehicleData = await vehicleResponse.json();
        const historyData = await historyResponse.json();

        setVehicle(vehicleData);
        setHistory(historyData.history || []);
      } catch (fetchError) {
        console.error('Error cargando historial:', fetchError);
        setError(fetchError.message || 'Error al cargar historial');
      } finally {
        setLoading(false);
      }
    };

    if (id) {
      fetchData();
    }
  }, [id]);

  if (loading) {
    return (
      <div className='vehicle-status-history'>
        <PageSkeleton tiles={0} panels={0} rows={5} label='Cargando historial…' />
      </div>
    );
  }

  if (error) {
    return (
      <div className='vehicle-status-history'>
        <PageState
          variant='error'
          boxed
          title='No pudimos cargar el historial'
          text={error}
          action={(
            <>
              <button type='button' className='btn btn-outline' onClick={() => navigate(`/vehicles/${id}/edit`)}>Volver al vehículo</button>
              <button type='button' className='btn btn-primary' onClick={() => window.location.reload()}>Reintentar</button>
            </>
          )}
        />
      </div>
    );
  }

  return (
    <div className='vehicle-status-history'>
      <div className='page-header'>
        <button type='button' className='btn btn-outline' onClick={() => navigate(`/vehicles/${id}/edit`)}><LuArrowLeft aria-hidden='true' /> Volver</button>
        <div>
          <h1>Historial del vehículo</h1>
          <p className='subtitle'>Vehículo: {vehicle?.placa || id}</p>
        </div>
      </div>

      <div className='card'>
        <div className='card-header'>Cambios registrados</div>

        {history.length === 0 ? (
          <PageState
            icon={LuHistory}
            title='Sin cambios registrados'
            text='Aún no hay cambios registrados para este vehículo. Cada alta, edición o eliminación aparecerá aquí.'
            action={<button type='button' className='btn btn-outline' onClick={() => navigate(`/vehicles/${id}/edit`)}>Ir al vehículo</button>}
          />
        ) : (
          <div className='timeline'>
            {history.map((entry) => (
              <Link
                key={entry.id}
                to={buildHistoryTarget(id, entry)}
                className='timeline-item timeline-item-clickable'
              >
                <div
                  aria-hidden='true'
                  className='timeline-marker'
                  style={{ backgroundColor: getModuleColor(entry.modulo), color: getModuleColor(entry.modulo) }}
                />
                <div className='timeline-content'>
                  <div className='timeline-header'>
                    <span className='timeline-status' style={{ color: getModuleColor(entry.modulo) }}>
                      {getModuleLabel(entry.modulo)}
                    </span>
                    <span className='timeline-date'>{formatDateTime(entry.created_at)}</span>
                  </div>

                  <div className='timeline-details'>
                    <p><strong>{entry.descripcion}</strong></p>
                    <p>Usuario: {entry.usuario_nombre || 'Sistema'}</p>
                    <p>Acción: {getActionLabel(entry.accion)}</p>
                    {renderEntryChanges(entry)}
                    {entry.accion === 'eliminar'
                      ? <p>Este cambio fue una eliminación, por eso solo abre la sección relacionada.</p>
                      : <p>Haz clic para ir a la sección relacionada.</p>}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
