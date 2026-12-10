import { useCallback, useEffect, useRef, useState } from 'react';
import { LuCircleCheck, LuImageOff, LuImagePlus, LuX } from 'react-icons/lu';
import usePopupTopScroll from '../../../hooks/usePopupTopScroll';
import useDialogA11y from '../../../hooks/useDialogA11y';
import NotificationModal from '../../../components/Notifications/NotificationModal';
import '../../../components/Notifications/NotificationModal.css';
import './VehiclePhotosSection.css';

const PHOTO_TYPES = [
  { id: 'frente', nombre: 'Frente' },
  { id: 'parte_trasera', nombre: 'Parte trasera' },
  { id: 'lado_piloto', nombre: 'Lado piloto' },
  { id: 'lado_copiloto', nombre: 'Lado copiloto' },
  { id: 'senales_y_luces', nombre: 'Señales y luces' },
  { id: 'estrobos', nombre: 'Estrobos' },
  { id: 'extintor', nombre: 'Extintor' },
  { id: 'rotulacion', nombre: 'Rotulación' },
  { id: 'torreta', nombre: 'Torreta' },
  { id: 'proteccion_antiderrames', nombre: 'Protección antiderrames' },
  { id: 'equipo_comunicacion', nombre: 'Equipo de comunicación' },
  { id: 'arnes_y_conectores', nombre: 'Arnés y conectores' },
  { id: 'equipo_proteccion_personal', nombre: 'Equipo de protección' }
];

export default function VehiclePhotosSection({
  photos = [],
  onSave,
  onCancel,
  onBack
}) {
  const [isEditing, setIsEditing] = useState(false);
  const [editedPhotos, setEditedPhotos] = useState(photos);
  const [deletedPhotoTypes, setDeletedPhotoTypes] = useState([]);
  const [notification, setNotification] = useState(null);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [selectedPhoto, setSelectedPhoto] = useState(null);
  const photoViewerOverlayRef = useRef(null);
  const photoViewerModalRef = useRef(null);

  useEffect(() => {
    setEditedPhotos(photos);
    setDeletedPhotoTypes([]);
  }, [photos]);

  usePopupTopScroll(!!selectedPhoto, [photoViewerOverlayRef, photoViewerModalRef], [selectedPhoto?.url]);

  const closePhotoViewer = useCallback(() => setSelectedPhoto(null), []);
  useDialogA11y({ isOpen: !!selectedPhoto, onClose: closePhotoViewer, dialogRef: photoViewerModalRef, overlayRef: photoViewerOverlayRef });

  const handleEdit = () => {
    setIsEditing(true);
  };

  const handleCancel = () => {
    setIsEditing(false);
    setEditedPhotos(photos);
    setDeletedPhotoTypes([]);
    onCancel?.();
  };

  const handlePhotoDescriptionChange = (photoId, description) => {
    setEditedPhotos((currentPhotos) => currentPhotos.map((photo) => (
      photo.id === photoId
        ? { ...photo, descripcion: description }
        : photo
    )));
  };

  const handlePhotoUpload = async (event, photoType) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setUploading(true);

    try {
      const existingPhoto = editedPhotos.find((photo) => photo.tipo_foto === photoType);
      const reader = new FileReader();

      reader.onload = (loadEvent) => {
        const newPhoto = {
          id: existingPhoto?.id || Date.now(),
          tipo_foto: photoType,
          archivo_url: loadEvent.target?.result,
          descripcion: existingPhoto?.descripcion || '',
          isNew: true
        };

        setDeletedPhotoTypes((currentTypes) => currentTypes.filter((type) => type !== photoType));
        setEditedPhotos((currentPhotos) => {
          const hasExistingPhoto = currentPhotos.some((photo) => photo.tipo_foto === photoType);

          if (hasExistingPhoto) {
            return currentPhotos.map((photo) => (
              photo.tipo_foto === photoType ? newPhoto : photo
            ));
          }

          return [...currentPhotos, newPhoto];
        });
      };

      reader.readAsDataURL(file);
    } catch {
      setNotification({
        type: 'error',
        title: 'Error',
        message: 'Error al cargar la foto'
      });
    } finally {
      setUploading(false);
      event.target.value = '';
    }
  };

  const handleRemovePhoto = (photo) => {
    if (!photo) return;

    if (!photo.isNew) {
      setDeletedPhotoTypes((currentTypes) => (
        currentTypes.includes(photo.tipo_foto)
          ? currentTypes
          : [...currentTypes, photo.tipo_foto]
      ));
    }

    setEditedPhotos((currentPhotos) => currentPhotos.filter((item) => item.id !== photo.id));
  };

  const handleSave = async () => {
    try {
      setLoading(true);
      await onSave?.(editedPhotos, deletedPhotoTypes);
      setNotification({
        type: 'success',
        title: 'Éxito',
        message: 'Fotografías guardadas correctamente'
      });
      setIsEditing(false);
      setDeletedPhotoTypes([]);
    } catch (error) {
      setNotification({
        type: 'error',
        title: 'Error',
        message: error.message || 'Error al guardar fotografías'
      });
    } finally {
      setLoading(false);
    }
  };

  const openPhotoViewer = (photo, fallbackName) => {
    if (!photo?.archivo_url) return;

    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    setSelectedPhoto({
      url: photo.archivo_url,
      nombre: fallbackName,
      descripcion: photo.descripcion || ''
    });
  };

  const completed = editedPhotos.length;

  return (
    <div className="photos-section">
      <div className="section-header photos-header">
        <div className="header-content">
          <button className="btn-back" onClick={onBack}>Volver</button>
          <div>
            <h2>Fotografías del vehículo</h2>
            <p className="progress-text">{completed}/13 fotografías capturadas</p>
          </div>
        </div>
        {!isEditing ? (
          <button className="btn-edit" onClick={handleEdit}>Editar</button>
        ) : (
          <div className="header-actions">
            <button className="btn-cancel" onClick={handleCancel}>Cancelar</button>
            <button className="btn-save" onClick={handleSave} disabled={loading}>
              {loading ? 'Guardando...' : 'Guardar cambios'}
            </button>
          </div>
        )}
      </div>

      <div className="progress-section">
        <div className="progress-bar" aria-hidden="true">
          <div className="progress-fill" style={{ width: `${(completed / 13) * 100}%` }}></div>
        </div>
        <p className="progress-label">{Math.round((completed / 13) * 100)}% completado</p>
      </div>

      <div className="section-content">
        {isEditing ? (
          <div className="edit-mode">
            <div className="photos-upload-grid">
              {PHOTO_TYPES.map((type) => {
                const existingPhoto = editedPhotos.find((photo) => photo.tipo_foto === type.id);

                return (
                  <div key={type.id} className="photo-upload-card">
                    <div className="photo-preview-area">
                      {existingPhoto?.archivo_url ? (
                        <>
                          <button
                            type="button"
                            className="photo-preview-trigger"
                            onClick={() => openPhotoViewer(existingPhoto, type.nombre)}
                          >
                            <img src={existingPhoto.archivo_url} alt={type.nombre} />
                          </button>
                          <button
                            className="btn-remove-photo"
                            onClick={(event) => {
                              event.stopPropagation();
                              handleRemovePhoto(existingPhoto);
                            }}
                            type="button"
                            aria-label={`Quitar foto: ${type.nombre}`}
                          >
                            <LuX aria-hidden="true" />
                          </button>
                        </>
                      ) : (
                        <>
                          <div className="upload-placeholder">
                            <span className="upload-icon" aria-hidden="true"><LuImagePlus /></span>
                            <p className="upload-text">Seleccionar foto</p>
                          </div>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(event) => handlePhotoUpload(event, type.id)}
                            disabled={uploading}
                            className="file-input"
                            aria-label={`Seleccionar foto: ${type.nombre}`}
                          />
                        </>
                      )}
                    </div>

                    <div className="photo-info">
                      <h4>{type.nombre}</h4>
                      {existingPhoto && (
                        <div className="photo-description">
                          <textarea
                            placeholder="Agregar descripción..."
                            aria-label={`Descripción de la foto: ${type.nombre}`}
                            value={existingPhoto.descripcion || ''}
                            onChange={(event) => handlePhotoDescriptionChange(existingPhoto.id, event.target.value)}
                            rows="2"
                          />
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="read-mode">
            {editedPhotos.length > 0 ? (
              <div className="photos-grid">
                {PHOTO_TYPES.map((type) => {
                  const photo = editedPhotos.find((item) => item.tipo_foto === type.id);

                  return (
                    <div key={type.id} className={`photo-card ${photo ? 'has-photo' : 'empty-photo'}`}>
                      <div className="photo-preview">
                        {photo?.archivo_url ? (
                          <button
                            type="button"
                            className="photo-preview-trigger"
                            onClick={() => openPhotoViewer(photo, type.nombre)}
                          >
                            <img src={photo.archivo_url} alt={type.nombre} />
                          </button>
                        ) : (
                          <div className="empty-placeholder">
                            <LuImageOff aria-hidden="true" />
                            <span>Sin foto</span>
                          </div>
                        )}
                      </div>
                      <div className="photo-details">
                        <h4>{type.nombre}</h4>
                        {photo?.descripcion && (
                          <p className="photo-description-text">{photo.descripcion}</p>
                        )}
                        {photo && (
                          <span className="photo-status"><LuCircleCheck aria-hidden="true" /> Capturada</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="empty-state">
                <p>No hay fotografías registradas</p>
                <p className="subtitle">Haz clic en "Editar" para agregar fotografías</p>
              </div>
            )}
          </div>
        )}
      </div>

      {notification && (
        <NotificationModal
          type={notification.type}
          title={notification.title}
          message={notification.message}
          onClose={() => setNotification(null)}
        />
      )}

      {selectedPhoto && (
        <div
          ref={photoViewerOverlayRef}
          className="photo-viewer-overlay"
          role="presentation"
        >
          <div
            ref={photoViewerModalRef}
            className="photo-viewer-modal"
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label={`Vista ampliada de ${selectedPhoto.nombre}`}
          >
            <button
              type="button"
              className="photo-viewer-close"
              onClick={closePhotoViewer}
            >
              Cerrar
            </button>
            <img
              className="photo-viewer-image"
              src={selectedPhoto.url}
              alt={selectedPhoto.nombre}
            />
            <div className="photo-viewer-caption">
              <h3>{selectedPhoto.nombre}</h3>
              {selectedPhoto.descripcion && <p>{selectedPhoto.descripcion}</p>}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
