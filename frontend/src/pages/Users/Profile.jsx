import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import NotificationModal from '../../components/Notifications/NotificationModal';
import { LuLogOut } from 'react-icons/lu';
import { PageSkeleton, PageState } from '../../components/PageState/PageState';
import FilterPanel from '../../components/FilterPanel/FilterPanel';
import { formatDriverRating } from '../Drivers/driverFormatting';
import DriverStars from '../Drivers/DriverStars';
import {
  buildWeekOptions,
  fetchInternetCurrentDateString,
  formatWeekRangeLabel,
  resolveWeekFromDate
} from '../Drivers/driverRatingWeeks';
import './Profile.css';
import { buildDownloadUrl, DOWNLOAD_TOKEN_REFRESH_MS, fetchAuthorizedFile, getDownloadToken } from '../../lib/downloadToken';

const normalizeText = (value) => String(value || '').trim().toLowerCase();

const buildHeaders = () => {
  const token = localStorage.getItem('authToken');
  return {
    Authorization: `Bearer ${token}`
  };
};

const extractFiles = (record) => {
  if (!record?.archivos_json) return [];
  try {
    const parsed = typeof record.archivos_json === 'string' ? JSON.parse(record.archivos_json) : record.archivos_json;
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const extractSignatureFiles = (record) => {
  if (!record?.firma_archivos_json) return [];
  try {
    const parsed = typeof record.firma_archivos_json === 'string' ? JSON.parse(record.firma_archivos_json) : record.firma_archivos_json;
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const formatDate = (value) => {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleDateString('es-MX');
};

const formatSignatureStatus = (value) => {
  if (value === 'firmado') return 'Firmado';
  if (value === 'pendiente') return 'Pendiente';
  return 'Sin asignar';
};

const buildNotificationItems = ({ driver, ratings, currentWeek, gasolineSignatureRecords }) => {
  const items = [];
  const latestRating = ratings[0] || null;
  const pendingGasolineRecords = gasolineSignatureRecords.filter((record) => record.firma_estatus === 'pendiente');
  const hasCurrentWeekRating = currentWeek
    ? ratings.some((item) => Number(item.rating_year) === Number(currentWeek.ratingYear) && Number(item.week_number) === Number(currentWeek.weekNumber))
    : false;

  if (!driver?.id) {
    items.push({
      type: 'warning',
      title: 'Cuenta pendiente de vinculación',
      message: 'Tu usuario aún no esta vinculado correctamente a un conductor.'
    });
  }

  if (!ratings.length) {
    items.push({
      type: 'info',
      title: 'Sin ratings capturados',
      message: 'Aún no se registra ningún rating semanal para tu cuenta.'
    });
  }

  if (latestRating && Number(latestRating.calificacion || 0) < 7) {
    items.push({
      type: 'warning',
      title: 'Revisión de desempeño',
      message: `Tu rating mas reciente fue ${formatDriverRating(latestRating.calificacion)} / 10.`
    });
  }

  if (currentWeek && !hasCurrentWeekRating) {
    items.push({
      type: 'info',
      title: 'Rating semanal pendiente',
      message: `Aun no se refleja el rating de la semana ${currentWeek.weekNumber}.`
    });
  }

  pendingGasolineRecords.forEach((record) => {
    items.push({
      type: 'warning',
      title: 'Firma de diesel pendiente',
      message: `${record.factura || record.titulo || 'Carga'} · ${record.placa_snapshot || record.vehiculo_placa || 'Vehículo'}`,
      actionRecordId: String(record.id),
      actionLabel: `Firmar ${record.factura || record.titulo || 'carga'}`
    });
  });

  return items;
};

export default function Profile() {
  const { user, logout } = useAuth();
  const [activePortalSection, setActivePortalSection] = useState('signatures');
  const [portalData, setPortalData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionNotification, setActionNotification] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedScore, setSelectedScore] = useState('todos');
  const [selectedYear, setSelectedYear] = useState('todos');
  const [weekFrom, setWeekFrom] = useState('todos');
  const [weekTo, setWeekTo] = useState('todos');
  const [currentWeek, setCurrentWeek] = useState(null);
  const [signatureSearch, setSignatureSearch] = useState('');
  const [signatureStatus, setSignatureStatus] = useState('todos');
  const [signatureDateFrom, setSignatureDateFrom] = useState('');
  const [signatureDateTo, setSignatureDateTo] = useState('');
  const [signatureFiles, setSignatureFiles] = useState([]);
  const [signatureNotes, setSignatureNotes] = useState('');
  const [signingRecordId, setSigningRecordId] = useState('');
  const [submittingSignature, setSubmittingSignature] = useState(false);
  const [downloadToken, setDownloadToken] = useState(null);
  const [downloadTokenFailed, setDownloadTokenFailed] = useState(false);
  // URL fija por archivo: al renovar el token no se cambia el src de imágenes ya cargadas.
  const [signatureImageUrls, setSignatureImageUrls] = useState({});

  useEffect(() => {
    const loadPortal = async () => {
      try {
        setLoading(true);
        setError('');

        if (user?.role === 'conductor') {
          const response = await fetch('/api/auth/driver-profile', {
            method: 'GET',
            headers: buildHeaders()
          });

          const data = await response.json().catch(() => ({}));
          if (!response.ok) {
            throw new Error(data.error || 'No se pudo cargar tu portal');
          }

          setPortalData(data);
        } else {
          setPortalData({ user });
        }
      } catch (loadError) {
        setPortalData(null);
        setError(loadError.message);
      } finally {
        setLoading(false);
      }
    };

    loadPortal();
  }, [user]);

  useEffect(() => {
    const resolveCurrentWeek = async () => {
      try {
        const today = await fetchInternetCurrentDateString();
        setCurrentWeek(resolveWeekFromDate(today));
      } catch {
        setCurrentWeek(null);
      }
    };

    if (user?.role === 'conductor') {
      resolveCurrentWeek();
    }
  }, [user]);

  const ratings = useMemo(() => portalData?.driver?.weeklyRatings || [], [portalData]);
  const gasolineSignatureRecords = useMemo(() => portalData?.driver?.gasolineSignatureRecords || [], [portalData]);
  const hasSignatureImages = gasolineSignatureRecords.some((record) => extractSignatureFiles(record).length > 0);

  // Las vistas previas <img> no pueden enviar Authorization: usan un token de
  // descarga de 15 min que se renueva periódicamente (nunca el token de sesión).
  useEffect(() => {
    if (!hasSignatureImages) return undefined;
    let active = true;
    const refresh = () => getDownloadToken().then((token) => {
      if (!active) return;
      setDownloadTokenFailed(!token);
      if (token) setDownloadToken(token);
    });
    refresh();
    const intervalId = window.setInterval(refresh, DOWNLOAD_TOKEN_REFRESH_MS);
    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, [hasSignatureImages]);

  const rawSignatureRecords = portalData?.driver?.gasolineSignatureRecords;
  useEffect(() => {
    if (!downloadToken || !Array.isArray(rawSignatureRecords)) return;
    setSignatureImageUrls((current) => {
      let next = current;
      rawSignatureRecords.forEach((record) => {
        extractSignatureFiles(record).forEach((fileInfo) => {
          const key = fileInfo.download_url;
          if (key && !next[key]) {
            if (next === current) next = { ...current };
            next[key] = buildDownloadUrl(key, downloadToken, { inline: true });
          }
        });
      });
      return next;
    });
  }, [downloadToken, rawSignatureRecords]);

  // Si una vista previa falla (p. ej. el token de 15 min ya expiró), se reconstruye su URL con el
  // token vigente. Solo un reintento por token y archivo, para no entrar en un ciclo de errores.
  const signatureRetryRef = useRef({});
  const handleSignatureImageError = useCallback(async (key) => {
    if (!key) return;
    // Se fuerza un token nuevo: el guardado pudo ser rechazado por el servidor aunque parezca vigente.
    const token = await getDownloadToken({ forceRefresh: true });
    if (!token) {
      setDownloadTokenFailed(true);
      return;
    }
    if (signatureRetryRef.current[key] === token) return;
    signatureRetryRef.current[key] = token;
    setDownloadToken((current) => (current === token ? current : token));
    setSignatureImageUrls((current) => ({ ...current, [key]: buildDownloadUrl(key, token, { inline: true }) }));
  }, []);
  const availableYears = useMemo(() => (
    Array.from(new Set(ratings.map((item) => String(item.rating_year || '')).filter(Boolean))).sort((a, b) => Number(b) - Number(a))
  ), [ratings]);
  const availableScores = useMemo(() => (
    Array.from(new Set(ratings.map((item) => String(item.calificacion || '')).filter(Boolean))).sort((a, b) => Number(b) - Number(a))
  ), [ratings]);
  const weekOptions = useMemo(() => (selectedYear === 'todos' ? [] : buildWeekOptions(selectedYear)), [selectedYear]);

  const filteredRatings = useMemo(() => {
    const query = normalizeText(searchTerm);
    return ratings.filter((record) => {
      const numericWeek = Number(record.week_number || 0);
      const matchesScore = selectedScore === 'todos' ? true : String(record.calificacion) === selectedScore;
      const matchesYear = selectedYear === 'todos' ? true : String(record.rating_year) === selectedYear;
      const matchesWeekFrom = weekFrom === 'todos' ? true : numericWeek >= Number(weekFrom);
      const matchesWeekTo = weekTo === 'todos' ? true : numericWeek <= Number(weekTo);
      const searchableText = [
        record.descripcion,
        record.semana_inicio,
        record.semana_fin,
        `semana ${record.week_number}`,
        `anio ${record.rating_year}`,
        `rating ${record.calificacion}`
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      const matchesSearch = query ? searchableText.includes(query) : true;
      return matchesScore && matchesYear && matchesWeekFrom && matchesWeekTo && matchesSearch;
    });
  }, [ratings, searchTerm, selectedScore, selectedYear, weekFrom, weekTo]);

  const averageRating = useMemo(() => {
    if (!filteredRatings.length) return '0.0';
    const total = filteredRatings.reduce((sum, item) => sum + Number(item.calificacion || 0), 0);
    return (total / filteredRatings.length).toFixed(1);
  }, [filteredRatings]);

  const latestRating = ratings[0] || null;
  const pendingGasolineRecords = useMemo(
    () => gasolineSignatureRecords.filter((record) => record.firma_estatus === 'pendiente'),
    [gasolineSignatureRecords]
  );
  const notifications = useMemo(() => (
    buildNotificationItems({
      driver: portalData?.driver,
      ratings,
      currentWeek,
      gasolineSignatureRecords
    })
  ), [portalData, ratings, currentWeek, gasolineSignatureRecords]);

  const filteredGasolineSignatureRecords = useMemo(() => {
    const query = normalizeText(signatureSearch);
    return gasolineSignatureRecords.filter((record) => {
      const matchesStatus = signatureStatus === 'todos' ? true : String(record.firma_estatus || 'sin_asignar') === signatureStatus;
      const matchesDateFrom = signatureDateFrom ? String(record.fecha_carga || '') >= signatureDateFrom : true;
      const matchesDateTo = signatureDateTo ? String(record.fecha_carga || '') <= signatureDateTo : true;
      const searchableText = [
        record.factura,
        record.titulo,
        record.placa_snapshot,
        record.vehiculo_placa,
        record.numero_economico_snapshot,
        record.conductor_nombre_snapshot,
        record.proveedor,
        record.observaciones
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      const matchesSearch = query ? searchableText.includes(query) : true;
      return matchesStatus && matchesDateFrom && matchesDateTo && matchesSearch;
    });
  }, [gasolineSignatureRecords, signatureDateFrom, signatureDateTo, signatureSearch, signatureStatus]);

  const handleDownload = async (fileInfo) => {
    // La sesión va en el encabezado Authorization, nunca en la URL.
    const response = await fetchAuthorizedFile(fileInfo.download_url);

    if (!response.ok) {
      throw new Error('No se pudo descargar el archivo');
    }

    const blob = await response.blob();
    const url = window.URL.createObjectURL(blob);
    const link = window.document.createElement('a');
    link.href = url;
    link.download = fileInfo.nombre_original || 'rating';
    window.document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  };

  const handleSignatureFileChange = (event) => {
    const files = event.target.files ? Array.from(event.target.files) : [];
    setSignatureFiles(files);
  };

  const openSignaturePanel = (recordId) => {
    setActivePortalSection('signatures');
    setSigningRecordId(String(recordId));
  };

  const handleSubmitSignature = async (recordId) => {
    if (!recordId) return;
    if (!signatureFiles.length) {
      setActionNotification({ type: 'warning', title: 'Falta evidencia', message: 'Selecciona al menos una foto para registrar la firma.' });
      return;
    }

    try {
      setSubmittingSignature(true);
      const token = localStorage.getItem('authToken');
      const formData = new FormData();
      formData.append('firma_observaciones', signatureNotes);
      signatureFiles.forEach((file) => formData.append('documento', file));

      const response = await fetch(`/api/gasoline-records/${recordId}/signature`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`
        },
        body: formData
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.message || 'No se pudo registrar la firma');
      }

      setPortalData((current) => {
        if (!current?.driver) return current;
        return {
          ...current,
          driver: {
            ...current.driver,
            gasolineSignatureRecords: (current.driver.gasolineSignatureRecords || []).map((record) =>
              String(record.id) === String(recordId) ? data.gasolineRecord : record
            )
          }
        };
      });
      setSigningRecordId('');
      setSignatureFiles([]);
      setSignatureNotes('');
    } catch (submitError) {
      setActionNotification({ type: 'error', title: 'No se pudo registrar la firma', message: submitError.message || 'Inténtalo nuevamente.' });
    } finally {
      setSubmittingSignature(false);
    }
  };

  if (loading) {
    return <div className="profile-page"><PageSkeleton tiles={4} panels={2} rows={0} label="Cargando portal…" /></div>;
  }

  if (error) {
    return (
      <div className="profile-page">
        <PageState
          variant="error"
          boxed
          title="No pudimos cargar tu portal"
          text={error}
          action={<button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>Reintentar</button>}
        />
      </div>
    );
  }

  if (user?.role !== 'conductor') {
    return (
      <div className="profile-page">
        <div className="profile-hero">
          <div className="profile-hero-main">
            <div className="profile-avatar">{(user?.name || 'A').charAt(0).toUpperCase()}</div>
            <div>
              <p className="profile-eyebrow">Cuenta</p>
              <h1>{user?.name || 'Usuario'}</h1>
              <p className="profile-subtitle">Perfil general de acceso al sistema.</p>
            </div>
          </div>
          <button type="button" className="btn btn-outline profile-logout-btn" onClick={logout}>
          <LuLogOut aria-hidden="true" />
          Cerrar sesión
        </button>
        </div>

        <div className="profile-grid">
          <section className="profile-card">
            <h2>Datos de acceso</h2>
            <div className="profile-detail-list">
              <p><strong>Correo</strong><span>{user?.email || '-'}</span></p>
              <p><strong>Username</strong><span>{user?.username || '-'}</span></p>
              <p><strong>Rol</strong><span>{user?.role || '-'}</span></p>
            </div>
          </section>
        </div>
      </div>
    );
  }

  const driver = portalData?.driver;

  return (
    <div className="profile-page">
      <div className="profile-hero">
        <div className="profile-hero-main">
          {driver?.imagen_url ? (
            <img src={driver.imagen_url} alt={driver.nombre} className="profile-driver-image" />
          ) : (
            <div className="profile-avatar">{(driver?.nombre || 'C').charAt(0).toUpperCase()}</div>
          )}
          <div>
            <p className="profile-eyebrow">Portal del conductor</p>
            <h1>{driver?.nombre || user?.name || 'Conductor'}</h1>
            <p className="profile-subtitle">Consulta tus ratings semanales y avisos pendientes.</p>
            <div className="profile-role-row">
              <span className="profile-role-badge">Conductor</span>
              <span className="profile-role-secondary">@{user?.username}</span>
            </div>
          </div>
        </div>
        <button type="button" className="btn btn-outline profile-logout-btn" onClick={logout}>
          <LuLogOut aria-hidden="true" />
          Cerrar sesión
        </button>
      </div>

      <div className="profile-stats-grid">
        <article className="profile-stat-card">
          <span className="profile-stat-label">Rating promedio</span>
          <strong className="vx-num">{formatDriverRating(averageRating)} / 10</strong>
          <DriverStars rating={averageRating} />
        </article>
        <article className="profile-stat-card">
          <span className="profile-stat-label">Ratings registrados</span>
          <strong className="vx-num">{ratings.length}</strong>
          <span>Semanas evaluadas</span>
        </article>
        <article className="profile-stat-card">
          <span className="profile-stat-label">Último rating</span>
          <strong className="vx-num">{latestRating ? formatDriverRating(latestRating.calificacion) : '-'}</strong>
          <span>{latestRating ? `Semana ${latestRating.week_number} / ${latestRating.rating_year}` : 'Sin registros'}</span>
        </article>
        <article className="profile-stat-card">
          <span className="profile-stat-label">Notificaciones</span>
          <strong className="vx-num">{notifications.length}</strong>
          <span>Avisos del sistema</span>
        </article>
      </div>

      <div className="profile-content-grid">
        <section className="profile-card">
          <div className="section-heading">
            <div>
              <h2>Mis datos</h2>
              <p>Información general de tu cuenta y conductor asignado.</p>
            </div>
          </div>

          <div className="profile-detail-list">
            <p><strong>Correo</strong><span>{user?.email || '-'}</span></p>
            <p><strong>Username</strong><span>{user?.username || '-'}</span></p>
            <p><strong>Teléfono</strong><span>{driver?.telefono || '-'}</span></p>
            <p><strong>NSS</strong><span>{driver?.numero_seguro_social || '-'}</span></p>
            <p><strong>Domicilio</strong><span>{driver?.domicilio || '-'}</span></p>
            <p><strong>Descripción</strong><span>{driver?.descripcion || 'Sin descripción capturada'}</span></p>
          </div>
        </section>

        <section className="profile-card notifications-card">
          <div className="section-heading">
            <div>
              <h2>Notificaciones</h2>
              <p>Este apartado muestra avisos operativos y cargas de diesel pendientes por firmar.</p>
            </div>
          </div>

          <div className="notifications-list">
            {notifications.map((item, index) => (
              <article key={`${item.title}-${index}`} className={`notification-item ${item.type}`}>
                <h3>{item.title}</h3>
                <p>{item.message}</p>
                {item.actionRecordId ? (
                  <button
                    type="button"
                    className="file-chip notification-action-chip"
                    onClick={() => openSignaturePanel(item.actionRecordId)}
                  >
                    {item.actionLabel || 'Ir a firmar'}
                  </button>
                ) : null}
              </article>
            ))}
          </div>
        </section>
      </div>

      <section className="profile-card profile-section-switcher">
        <div className="profile-section-toggle" role="group" aria-label="Sección del portal">
          <button
            type="button"
            className={`profile-section-tab ${activePortalSection === 'signatures' ? 'active' : ''}`}
            aria-pressed={activePortalSection === 'signatures'}
            onClick={() => setActivePortalSection('signatures')}
          >
            Firmas de diesel
          </button>
          <button
            type="button"
            className={`profile-section-tab ${activePortalSection === 'ratings' ? 'active' : ''}`}
            aria-pressed={activePortalSection === 'ratings'}
            onClick={() => setActivePortalSection('ratings')}
          >
            Historial de ratings
          </button>
        </div>
      </section>

      {activePortalSection === 'signatures' ? (
        <section className="profile-card profile-ratings-card">
          <div className="section-heading">
            <div>
              <h2>Firmas de diesel</h2>
              <p>Aquí puedes firmar cargas pendientes y consultar tu historial con filtros.</p>
            </div>
            <div className="rating-average-chip">
              Pendientes: <strong>{pendingGasolineRecords.length}</strong>
            </div>
          </div>

          <FilterPanel
            className="profile-filter-panel"
            activeCount={[signatureSearch.trim(), signatureStatus !== 'todos', signatureDateFrom, signatureDateTo].filter(Boolean).length}
          >
          <div className="ratings-filter-grid ratings-filter-grid-compact">
            <div className="ratings-search-field">
              <label htmlFor="profile-gasoline-search">Buscar</label>
              <input
                id="profile-gasoline-search"
                type="search"
                value={signatureSearch}
                onChange={(event) => setSignatureSearch(event.target.value)}
                placeholder="Factura, placa o proveedor"
              />
            </div>

            <label>
              Estatus
              <select value={signatureStatus} onChange={(event) => setSignatureStatus(event.target.value)}>
                <option value="todos">Todos</option>
                <option value="pendiente">Pendiente</option>
                <option value="firmado">Firmado</option>
                <option value="sin_asignar">Sin asignar</option>
              </select>
            </label>

            <label>
              Fecha desde
              <input type="date" value={signatureDateFrom} onChange={(event) => setSignatureDateFrom(event.target.value)} />
            </label>

            <label>
              Fecha hasta
              <input type="date" value={signatureDateTo} onChange={(event) => setSignatureDateTo(event.target.value)} />
            </label>
          </div>
          </FilterPanel>

          <div className="ratings-list">
            {gasolineSignatureRecords.length === 0 ? (
              <div className="profile-empty-card">
                <p>Aún no tienes cargas de diesel asignadas.</p>
              </div>
            ) : filteredGasolineSignatureRecords.length === 0 ? (
              <div className="profile-empty-card">
                <p>No se encontraron firmas de diesel con los filtros actuales.</p>
              </div>
            ) : (
              filteredGasolineSignatureRecords.map((record) => {
                const signatureRecordFiles = extractSignatureFiles(record);
                const isPending = record.firma_estatus === 'pendiente';
                const isSigning = String(signingRecordId) === String(record.id);

                return (
                  <article key={`gasoline-signature-${record.id}`} className="rating-record-card">
                    <div className="rating-record-top">
                      <div>
                        <h3>{record.factura || record.titulo || 'Carga de diesel'}</h3>
                        <p>{record.placa_snapshot || record.vehiculo_placa || '-'} · {formatDate(record.fecha_carga)}</p>
                      </div>
                      <div className="rating-score-pill">{formatSignatureStatus(record.firma_estatus)}</div>
                    </div>

                    <div className="rating-record-grid">
                      <div>
                        <span className="record-label">Vehículo</span>
                        <strong>{record.numero_economico_snapshot || record.vehiculo_numero_economico || '-'}</strong>
                      </div>
                      <div>
                        <span className="record-label">Proveedor</span>
                        <strong>{record.proveedor || '-'}</strong>
                      </div>
                      <div>
                        <span className="record-label">Fecha de firma</span>
                        <strong>{record.firma_fecha ? formatDate(record.firma_fecha) : '-'}</strong>
                      </div>
                    </div>

                    <div className="rating-record-description">
                      <span className="record-label">Observaciones</span>
                      <p>{record.firma_observaciones || record.observaciones || 'Sin observaciones'}</p>
                    </div>

                    <div className="rating-files-row">
                      <span className="record-label">Evidencia</span>
                      {signatureRecordFiles.length === 0 ? (
                        <p>Sin adjuntos</p>
                      ) : (
                        <div className="rating-file-chips">
                          {signatureRecordFiles.map((fileInfo, index) => (
                            <button
                              key={fileInfo.id || `${fileInfo.nombre_original}-${index}`}
                              type="button"
                              className="file-chip"
                              onClick={() => handleDownload(fileInfo)}
                            >
                              {fileInfo.nombre_original || `Firma ${index + 1}`}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    {signatureRecordFiles.length > 0 ? (
                      <div className="rating-file-chips">
                        {signatureRecordFiles.map((fileInfo, index) => (
                          signatureImageUrls[fileInfo.download_url] ? (
                            <img
                              key={`preview-${fileInfo.id || index}`}
                              src={signatureImageUrls[fileInfo.download_url]}
                              alt={fileInfo.nombre_original || `Firma ${index + 1}`}
                              className="profile-driver-image"
                              loading="lazy"
                              onError={() => handleSignatureImageError(fileInfo.download_url)}
                            />
                          ) : null
                        ))}
                        {downloadTokenFailed && signatureRecordFiles.some((fileInfo) => !signatureImageUrls[fileInfo.download_url]) ? (
                          <p className="profile-error" role="alert">No se pudieron cargar las firmas. Recarga la página.</p>
                        ) : null}
                      </div>
                    ) : null}

                    {isPending ? (
                      <div className="rating-record-description">
                        {!isSigning ? (
                          <button type="button" className="btn btn-primary" onClick={() => setSigningRecordId(String(record.id))}>
                            Subir foto de firma
                          </button>
                        ) : (
                          <>
                            <label className="profile-signature-field" htmlFor={`signature-files-${record.id}`}>
                              Foto de la firma
                              <input id={`signature-files-${record.id}`} type="file" accept="image/*" multiple onChange={handleSignatureFileChange} />
                              <small className="vx-field-hint">Puedes tomar la foto con la cámara. Máximo 25 MB por archivo.</small>
                            </label>
                            <label className="profile-signature-field" htmlFor={`signature-notes-${record.id}`}>
                              Observaciones (opcional)
                              <textarea
                                id={`signature-notes-${record.id}`}
                                rows={3}
                                value={signatureNotes}
                                onChange={(event) => setSignatureNotes(event.target.value)}
                                placeholder="Observaciones de la firma"
                              />
                            </label>
                            <div className="rating-file-chips">
                              <button
                                type="button"
                                className="btn btn-primary"
                                disabled={submittingSignature}
                                onClick={() => handleSubmitSignature(record.id)}
                              >
                                {submittingSignature ? 'Enviando…' : 'Registrar firma'}
                              </button>
                              <button
                                type="button"
                                className="btn btn-outline"
                                onClick={() => {
                                  setSigningRecordId('');
                                  setSignatureFiles([]);
                                  setSignatureNotes('');
                                }}
                              >
                                Cancelar
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    ) : null}
                  </article>
                );
              })
            )}
          </div>
        </section>
      ) : (
        <section className="profile-card profile-ratings-card">
          <div className="section-heading">
            <div>
              <h2>Historial de ratings</h2>
              <p>Solo consulta. Aquí puedes revisar tus evaluaciones semanales.</p>
            </div>
            <div className="rating-average-chip">
              Promedio filtrado: <strong className="vx-num">{averageRating}</strong> / 10
            </div>
          </div>

          <FilterPanel
            className="profile-filter-panel"
            activeCount={[searchTerm.trim(), selectedScore !== 'todos', selectedYear !== 'todos', weekFrom !== 'todos', weekTo !== 'todos'].filter(Boolean).length}
          >
          <div className="ratings-filter-grid">
            <div className="ratings-search-field">
              <label htmlFor="profile-rating-search">Buscar</label>
              <input
                id="profile-rating-search"
                type="search"
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
                placeholder="Semana, descripción o año"
              />
            </div>

            <label>
              Calificación
              <select value={selectedScore} onChange={(event) => setSelectedScore(event.target.value)}>
                <option value="todos">Todos</option>
                {availableScores.map((score) => (
                  <option key={score} value={score}>{score}</option>
                ))}
              </select>
            </label>

            <label>
              Año
              <select
                value={selectedYear}
                onChange={(event) => {
                  const nextYear = event.target.value;
                  setSelectedYear(nextYear);
                  setWeekFrom('todos');
                  setWeekTo('todos');
                }}
              >
                <option value="todos">Todos</option>
                {availableYears.map((year) => (
                  <option key={year} value={year}>{year}</option>
                ))}
              </select>
            </label>

            <label>
              Semana desde
              <select
                value={weekFrom}
                onChange={(event) => setWeekFrom(event.target.value)}
                disabled={selectedYear === 'todos'}
              >
                <option value="todos">Todas</option>
                {weekOptions.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </label>

            <label>
              Semana hasta
              <select
                value={weekTo}
                onChange={(event) => setWeekTo(event.target.value)}
                disabled={selectedYear === 'todos'}
              >
                <option value="todos">Todas</option>
                {weekOptions.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </label>
          </div>
          </FilterPanel>

          <div className="ratings-list">
            {ratings.length === 0 ? (
              <div className="profile-empty-card">
                <p>Aún no hay ratings semanales para este conductor.</p>
              </div>
            ) : filteredRatings.length === 0 ? (
              <div className="profile-empty-card">
                <p>No se encontraron ratings con los filtros actuales.</p>
              </div>
            ) : (
              filteredRatings.map((record) => {
                const files = extractFiles(record);
                return (
                  <article key={record.id} className="rating-record-card">
                    <div className="rating-record-top">
                      <div>
                        <h3>Semana {record.week_number || '-'} de {record.rating_year || '-'}</h3>
                        <p>{formatWeekRangeLabel(record.semana_inicio, record.semana_fin)}</p>
                      </div>
                      <div className="rating-score-pill vx-num">{record.calificacion} / 10</div>
                    </div>

                    <div className="rating-record-grid">
                      <div>
                        <span className="record-label">Fecha de captura</span>
                        <strong>{formatDate(record.fecha_registro)}</strong>
                      </div>
                      <div>
                        <span className="record-label">Promedio visual</span>
                        <strong><DriverStars rating={record.calificacion} /></strong>
                      </div>
                      <div>
                        <span className="record-label">Adjuntos</span>
                        <strong>{files.length}</strong>
                      </div>
                    </div>

                    <div className="rating-record-description">
                      <span className="record-label">Descripción</span>
                      <p>{record.descripcion || 'Sin descripción'}</p>
                    </div>

                    <div className="rating-files-row">
                      <span className="record-label">Adjuntos</span>
                      {files.length === 0 ? (
                        <p>Sin adjuntos</p>
                      ) : (
                        <div className="rating-file-chips">
                          {files.map((fileInfo, index) => (
                            <button
                              key={fileInfo.id || `${fileInfo.nombre_original}-${index}`}
                              type="button"
                              className="file-chip"
                              onClick={() => handleDownload(fileInfo)}
                            >
                              {fileInfo.nombre_original || `Archivo ${index + 1}`}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </article>
                );
              })
            )}
          </div>
        </section>
      )}
      <NotificationModal
        isOpen={!!actionNotification}
        type={actionNotification?.type}
        title={actionNotification?.title}
        message={actionNotification?.message}
        onClose={() => setActionNotification(null)}
      />
    </div>
  );
}
