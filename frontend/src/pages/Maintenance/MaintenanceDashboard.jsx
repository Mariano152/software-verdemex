import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import NotificationModal from '../../components/Notifications/NotificationModal';
import ConfirmDialog from '../../components/ConfirmDialog/ConfirmDialog';
import { LuChevronDown, LuDownload, LuFileSpreadsheet, LuPlus, LuSearchX, LuWrench } from 'react-icons/lu';
import { PageHeader, PageSkeleton, PageState } from '../../components/PageState/PageState';
import FilterPanel from '../../components/FilterPanel/FilterPanel';
import { getVehicleSelectorLabel } from '../../utils/vehicleLabels';
import { formatImportErrors, loadXlsx, normalizeLookup, parseMaintenanceImport, readExcelFile } from '../../utils/excelImport';
import '../../components/Notifications/NotificationModal.css';
import '../Vehicles/Sections/VehicleMaintenanceSection.css';
import GlobalMaintenanceRecordModal from './GlobalMaintenanceRecordModal';
import './MaintenanceDashboard.css';

const formatCurrency = (value) => new Intl.NumberFormat('es-MX', {
  style: 'currency',
  currency: 'MXN'
}).format(Number(value || 0));

const formatNumber = (value, maximumFractionDigits = 2) => Number(value || 0).toLocaleString('es-MX', {
  minimumFractionDigits: 0,
  maximumFractionDigits
});

const OIL_TRACKING_PREVIEW_LIMIT = 3;

const formatDate = (value) => {
  if (!value) return '-';
  const match = String(value).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) return `${match[3]}-${match[2]}-${match[1]}`;

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('es-MX');
};

const formatDateForFileName = (value) => {
  if (!value) return 'sin-fecha';
  return String(value).replaceAll('/', '-');
};

// Keep filtering in calendar-date space so the complete selected final day is
// included even when the API returns a timestamp after YYYY-MM-DD.
const getDateKey = (value) => {
  if (!value) return '';
  const match = String(value).match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : '';
};

const parseDateValue = (dateValue) => {
  if (!dateValue) return new Date(Number.NaN);
  if (dateValue instanceof Date) return new Date(dateValue);
  if (typeof dateValue === 'string') {
    return new Date(dateValue.includes('T') ? dateValue : `${dateValue}T00:00:00`);
  }
  return new Date(dateValue);
};

const addMonths = (dateValue, monthsToAdd) => {
  if (!dateValue || monthsToAdd === null || monthsToAdd === undefined || monthsToAdd === '') return null;
  const date = parseDateValue(dateValue);
  if (Number.isNaN(date.getTime())) return null;
  const next = new Date(date);
  next.setHours(0, 0, 0, 0);
  next.setMonth(next.getMonth() + Number(monthsToAdd));
  return next;
};

const extractFiles = (record) => {
  if (!record?.archivos_json) return [];
  try {
    const parsed = typeof record.archivos_json === 'string'
      ? JSON.parse(record.archivos_json)
      : record.archivos_json;
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const buildMaintenanceTimestamp = (record) => {
  if (!record?.fecha_servicio) return 0;
  const date = new Date(`${record.fecha_servicio}T00:00:00`);
  return Number.isNaN(date.getTime()) ? 0 : date.getTime();
};

const buildGasolineTimestamp = (record) => {
  if (!record?.fecha_carga) return 0;
  const date = new Date(`${record.fecha_carga}T${record.hora_carga || '00:00:00'}`);
  return Number.isNaN(date.getTime()) ? 0 : date.getTime();
};

const sortByMaintenanceDateDesc = (records = []) => (
  [...records].sort((left, right) => {
    const diff = buildMaintenanceTimestamp(right) - buildMaintenanceTimestamp(left);
    if (diff !== 0) return diff;
    return new Date(right?.created_at || 0).getTime() - new Date(left?.created_at || 0).getTime();
  })
);

const getLatestOilChangeRecord = (records = [], vehicleId) => (
  sortByMaintenanceDateDesc(
    records.filter((record) => String(record.vehiculo_id) === String(vehicleId) && record.es_cambio_aceite)
  )[0] || null
);

const getLatestMileageRecord = (records = [], vehicleId) => (
  [...records]
    .filter((record) => (
      String(record.vehiculo_id) === String(vehicleId)
      && record.kilometraje_actual !== null
      && record.kilometraje_actual !== undefined
    ))
    .sort((left, right) => {
      const diff = buildGasolineTimestamp(right) - buildGasolineTimestamp(left);
      if (diff !== 0) return diff;
      return new Date(right?.created_at || 0).getTime() - new Date(left?.created_at || 0).getTime();
    })[0] || null
);

const buildTimeRemainingLabel = (targetDate) => {
  if (!targetDate) return 'Sin fecha objetivo';
  const today = new Date();
  const target = new Date(targetDate);
  today.setHours(0, 0, 0, 0);
  target.setHours(0, 0, 0, 0);
  const diffDays = Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays === 0) return 'Hoy';
  if (diffDays < 0) return `Vencido por ${Math.abs(diffDays)} día(s)`;
  return `Faltan ${diffDays} día(s)`;
};

const buildDistanceRemainingLabel = (currentMileage, dueMileage) => {
  if (currentMileage === null || currentMileage === undefined || dueMileage === null || dueMileage === undefined) {
    return 'Sin kilometraje';
  }

  const remaining = Number(dueMileage) - Number(currentMileage);
  if (remaining === 0) return 'Hoy';
  if (remaining < 0) return `Vencido por ${formatNumber(Math.abs(remaining))} km`;
  return `Faltan ${formatNumber(remaining)} km`;
};

const buildOilStatus = ({ requiresAttention, overdue, hasTracking }) => {
  if (!hasTracking) return { label: 'Sin seguimiento', className: 'neutral' };
  if (overdue) return { label: 'Vencido', className: 'danger' };
  if (requiresAttention) return { label: 'Por vencer', className: 'warning' };
  return { label: 'En seguimiento', className: 'success' };
};

const buildOilTrackingItem = (vehicle, maintenanceRecords, gasolineRecords) => {
  const parameters = vehicle.operationParameters || null;
  const latestOilChange = getLatestOilChangeRecord(maintenanceRecords, vehicle.id);
  const latestMileage = getLatestMileageRecord(gasolineRecords, vehicle.id);
  const timeConfig = Number(parameters?.tiempo_cambio_aceite_meses || 0);
  const distanceConfig = Number(parameters?.distancia_cambio_aceite_km || 0);
  const warningMonths = Number(parameters?.aviso_previo_tiempo_aceite_meses || 0);
  const warningDistance = Number(parameters?.aviso_previo_cambio_aceite_km || 0);
  const hasTimeConfig = timeConfig > 0;
  const hasDistanceConfig = distanceConfig > 0;
  const hasTracking = Boolean(latestOilChange) && (hasTimeConfig || hasDistanceConfig);

  if (!hasTracking) {
    return {
      vehicle,
      hasTracking: false,
      status: buildOilStatus({ hasTracking: false }),
      sortScore: Number.POSITIVE_INFINITY,
      note: !latestOilChange
        ? 'Sin cambio de aceite registrado'
        : 'Sin parámetros de cambio de aceite'
    };
  }

  const dueDate = hasTimeConfig ? addMonths(latestOilChange.fecha_servicio, timeConfig) : null;
  const baseMileage = latestOilChange.kilometraje_base_aceite !== null && latestOilChange.kilometraje_base_aceite !== undefined
    ? Number(latestOilChange.kilometraje_base_aceite)
    : null;
  const currentMileage = latestMileage?.kilometraje_actual !== null && latestMileage?.kilometraje_actual !== undefined
    ? Number(latestMileage.kilometraje_actual)
    : null;
  const dueMileage = hasDistanceConfig && baseMileage !== null ? baseMileage + distanceConfig : null;

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const dueTimeDays = dueDate ? Math.round((dueDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)) : null;
  const remainingDistance = dueMileage !== null && currentMileage !== null ? dueMileage - currentMileage : null;
  const timeWarning = dueTimeDays !== null && dueTimeDays <= warningMonths * 30;
  const distanceWarning = remainingDistance !== null && remainingDistance <= warningDistance;
  const overdue = (dueTimeDays !== null && dueTimeDays < 0) || (remainingDistance !== null && remainingDistance < 0);
  const requiresAttention = overdue || timeWarning || distanceWarning;

  const timeProgress = hasTimeConfig && dueDate
    ? Math.max(0, Math.min(160, (() => {
        const start = parseDateValue(latestOilChange.fecha_servicio).getTime();
        const end = dueDate.getTime();
        const now = today.getTime();
        if (Number.isNaN(start) || Number.isNaN(end) || end <= start) return 0;
        return ((now - start) / (end - start)) * 100;
      })()))
    : null;

  const distanceProgress = hasDistanceConfig && baseMileage !== null && currentMileage !== null
    ? Math.max(0, Math.min(160, ((currentMileage - baseMileage) / distanceConfig) * 100))
    : null;

  const progressCandidates = [timeProgress, distanceProgress].filter((value) => value !== null);
  const sortScore = overdue
    ? -Math.max(...progressCandidates, 101)
    : Math.min(...progressCandidates, Number.POSITIVE_INFINITY);

  return {
    vehicle,
    hasTracking: true,
    latestOilChange,
    dueDate,
    baseMileage,
    currentMileage,
    dueMileage,
    remainingDistance,
    dueTimeDays,
    status: buildOilStatus({ hasTracking: true, requiresAttention, overdue }),
    requiresAttention,
    overdue,
    timeProgress,
    distanceProgress,
    timeRemainingLabel: hasTimeConfig ? buildTimeRemainingLabel(dueDate) : 'Sin parámetro por tiempo',
    distanceRemainingLabel: hasDistanceConfig ? buildDistanceRemainingLabel(currentMileage, dueMileage) : 'Sin parámetro por km',
    sortScore
  };
};

export default function MaintenanceDashboard() {
  const navigate = useNavigate();
  const importInputRef = useRef(null);
  const [vehicles, setVehicles] = useState([]);
  const [maintenanceRecords, setMaintenanceRecords] = useState([]);
  const [gasolineRecords, setGasolineRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notification, setNotification] = useState(null);
  const [filters, setFilters] = useState({
    search: '',
    vehicleId: 'todos',
    maintenanceType: 'todos',
    provider: 'todos',
    dateFrom: '',
    dateTo: ''
  });
  const [recordModalOpen, setRecordModalOpen] = useState(false);
  const [selectedRecord, setSelectedRecord] = useState(null);
  const [isNewRecord, setIsNewRecord] = useState(false);
  const [recordModalMode, setRecordModalMode] = useState('edit');
  const [showAllOilTrackingRows, setShowAllOilTrackingRows] = useState(false);
  const [importingExcel, setImportingExcel] = useState(false);
  const [pendingExcelImport, setPendingExcelImport] = useState(null);
  const [pendingDeleteRecordId, setPendingDeleteRecordId] = useState(null);

  useEffect(() => {
    const fetchData = async () => {
      try {
        setLoading(true);
        const token = localStorage.getItem('authToken');

        const [vehiclesResponse, maintenanceResponse, gasolineResponse] = await Promise.all([
          fetch('/api/vehicles', {
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json'
            }
          }),
          fetch('/api/maintenance-records', {
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json'
            }
          }),
          fetch('/api/gasoline-records', {
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json'
            }
          })
        ]);

        const vehiclesData = await vehiclesResponse.json().catch(() => ({}));
        const maintenanceData = await maintenanceResponse.json().catch(() => ({}));
        const gasolineData = await gasolineResponse.json().catch(() => ({}));

        if (!vehiclesResponse.ok) throw new Error(vehiclesData.message || 'No se pudieron cargar los vehiculos');
        if (!maintenanceResponse.ok) throw new Error(maintenanceData.message || 'No se pudieron cargar los mantenimientos');
        if (!gasolineResponse.ok) throw new Error(gasolineData.message || 'No se pudieron cargar los registros de diesel');

        setVehicles(vehiclesData.vehicles || []);
        setMaintenanceRecords(sortByMaintenanceDateDesc(maintenanceData.maintenanceRecords || []));
        setGasolineRecords(gasolineData.gasolineRecords || []);
        setError(null);
      } catch (fetchError) {
        console.error('Error loading maintenance dashboard:', fetchError);
        setError(fetchError.message);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, []);

  const oilTrackingRows = useMemo(() => (
    vehicles
      .map((vehicle) => buildOilTrackingItem(vehicle, maintenanceRecords, gasolineRecords))
      .sort((left, right) => left.sortScore - right.sortScore)
  ), [vehicles, maintenanceRecords, gasolineRecords]);

  const visibleOilTrackingRows = showAllOilTrackingRows
    ? oilTrackingRows
    : oilTrackingRows.slice(0, OIL_TRACKING_PREVIEW_LIMIT);
  const hiddenOilTrackingCount = Math.max(0, oilTrackingRows.length - OIL_TRACKING_PREVIEW_LIMIT);

  const availableMaintenanceTypes = useMemo(() => (
    Array.from(new Set(
      maintenanceRecords
        .map((record) => String(record.tipo_mantenimiento || '').trim())
        .filter(Boolean)
    )).sort((left, right) => left.localeCompare(right, 'es'))
  ), [maintenanceRecords]);

  const availableProviders = useMemo(() => (
    Array.from(new Set(
      maintenanceRecords
        .map((record) => String(record.proveedor || '').trim())
        .filter(Boolean)
    )).sort((left, right) => left.localeCompare(right, 'es'))
  ), [maintenanceRecords]);

  const filteredRecords = useMemo(() => {
    const normalizedSearch = String(filters.search || '').trim().toLowerCase();

    return maintenanceRecords.filter((record) => {
      const matchesVehicle = filters.vehicleId === 'todos'
        ? true
        : String(record.vehiculo_id) === String(filters.vehicleId);
      const matchesType = filters.maintenanceType === 'todos'
        ? true
        : String(record.tipo_mantenimiento || '').trim() === filters.maintenanceType;
      const matchesProvider = filters.provider === 'todos'
        ? true
        : String(record.proveedor || '').trim() === filters.provider;
      const recordDate = getDateKey(record.fecha_servicio);
      const matchesDateFrom = filters.dateFrom ? recordDate >= filters.dateFrom : true;
      const matchesDateTo = filters.dateTo ? recordDate <= filters.dateTo : true;

      const searchableText = [
        record.titulo,
        record.tipo_mantenimiento,
        record.proveedor,
        record.descripcion,
        record.observaciones,
        record.vehiculo_placa,
        record.vehiculo_descripcion,
        record.vehiculo_numero_economico
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      const matchesSearch = normalizedSearch ? searchableText.includes(normalizedSearch) : true;
      return matchesVehicle && matchesType && matchesProvider && matchesDateFrom && matchesDateTo && matchesSearch;
    });
  }, [filters, maintenanceRecords]);

  const totals = useMemo(() => filteredRecords.reduce((acc, record) => ({
    totalCost: acc.totalCost + Number(record.costo || 0),
    oilChanges: acc.oilChanges + (record.es_cambio_aceite ? 1 : 0)
  }), {
    totalCost: 0,
    oilChanges: 0
  }), [filteredRecords]);

  const alertCount = useMemo(() => (
    oilTrackingRows.filter((item) => item.hasTracking && item.requiresAttention).length
  ), [oilTrackingRows]);

  const openNewRecordModal = () => {
    setSelectedRecord(null);
    setIsNewRecord(true);
    setRecordModalMode('edit');
    setRecordModalOpen(true);
  };

  const openViewRecordModal = (record) => {
    setSelectedRecord(record);
    setIsNewRecord(false);
    setRecordModalMode('view');
    setRecordModalOpen(true);
  };

  const openEditRecordModal = (record) => {
    setSelectedRecord(record);
    setIsNewRecord(false);
    setRecordModalMode('edit');
    setRecordModalOpen(true);
  };

  const handleSaveRecord = async (formData, files, recordId) => {
    const token = localStorage.getItem('authToken');
    const payload = new FormData();

    Object.entries(formData).forEach(([key, value]) => {
      payload.append(key, value ?? '');
    });

    files.forEach((file) => {
      payload.append('documento', file);
    });

    const response = await fetch(recordId ? `/api/maintenance-records/${recordId}` : '/api/maintenance-records', {
      method: recordId ? 'PUT' : 'POST',
      headers: {
        Authorization: `Bearer ${token}`
      },
      body: payload
    });

    const responseData = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(responseData.message || 'No se pudo guardar el mantenimiento');
    }

    const savedRecord = responseData.maintenanceRecord;
    setMaintenanceRecords((current) => {
      const exists = current.some((record) => String(record.id) === String(savedRecord.id));
      const nextRecords = exists
        ? current.map((record) => (String(record.id) === String(savedRecord.id) ? savedRecord : record))
        : [savedRecord, ...current];
      return sortByMaintenanceDateDesc(nextRecords);
    });

    setNotification({
      type: 'success',
      title: 'Éxito',
      message: recordId ? 'Mantenimiento actualizado correctamente' : 'Mantenimiento registrado correctamente'
    });
  };

  const handleImportExcel = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || importingExcel) return;

    setImportingExcel(true);
    try {
      const workbook = await readExcelFile(file);
      const importedRows = parseMaintenanceImport(workbook);
      const vehicleByNumber = new Map(vehicles.map((vehicle) => [normalizeLookup(vehicle.numero_economico), vehicle]));
      const existingKeys = new Set(maintenanceRecords.map((record) => [
        normalizeLookup(record.vehiculo_numero_economico),
        getDateKey(record.fecha_servicio),
        normalizeLookup(record.titulo),
        Number(record.costo || 0).toFixed(2)
      ].join('|')));
      const fileKeys = new Set();
      const errors = [];
      const preparedRows = [];

      importedRows.forEach((row) => {
        const vehicle = vehicleByNumber.get(normalizeLookup(row.numero_economico));
        const key = [normalizeLookup(row.numero_economico), row.fecha_servicio, normalizeLookup(row.titulo), Number(row.costo || 0).toFixed(2)].join('|');
        let message = '';
        if (!vehicle) message = `No existe el vehículo ${row.numero_economico || '(vacío)'}.`;
        else if (!row.fecha_servicio) message = 'La fecha de servicio es inválida.';
        else if (!row.titulo || !row.tipo_mantenimiento) message = 'Título y tipo de mantenimiento son obligatorios.';
        else if (row.costo !== null && row.costo < 0) message = 'El costo no puede ser negativo.';
        else if (row.es_cambio_aceite && row.usar_kilometraje_base_manual && (row.kilometraje_base_aceite_manual === null || row.kilometraje_base_aceite_manual < 0)) message = 'Falta un kilometraje base de aceite válido.';
        else if (existingKeys.has(key) || fileKeys.has(key)) message = 'El mantenimiento está duplicado por vehículo, fecha, título y costo.';

        if (message) {
          errors.push({ rowNumber: row.rowNumber, message });
          return;
        }
        fileKeys.add(key);
        preparedRows.push({ row, vehicle });
      });

      if (errors.length > 0) throw new Error(`No se importó ningún registro. Corrige lo siguiente:\n${formatImportErrors(errors)}`);
      if (preparedRows.length === 0) throw new Error('El archivo no contiene mantenimientos para importar.');
      setPendingExcelImport({ fileName: file.name, rows: preparedRows });
    } catch (importError) {
      setNotification({ type: 'error', title: 'No se pudo validar el Excel', message: importError.message });
    } finally {
      setImportingExcel(false);
    }
  };

  const confirmExcelImport = async () => {
    if (!pendingExcelImport || importingExcel) return;
    let importedCount = 0;
    setImportingExcel(true);
    try {
      for (const { row, vehicle } of pendingExcelImport.rows) {
        await handleSaveRecord({
          vehiculo_id: String(vehicle.id),
          titulo: row.titulo,
          tipo_mantenimiento: row.tipo_mantenimiento,
          fecha_servicio: row.fecha_servicio,
          costo: row.costo ?? '',
          proveedor: row.proveedor,
          descripcion: row.descripcion,
          observaciones: row.observaciones,
          es_cambio_aceite: row.es_cambio_aceite,
          usar_kilometraje_base_manual: row.usar_kilometraje_base_manual,
          kilometraje_base_aceite_manual: row.kilometraje_base_aceite_manual ?? ''
        }, [], null);
        importedCount += 1;
      }
      setPendingExcelImport(null);
      setNotification({ type: 'success', title: 'Importación terminada', message: `Se agregaron ${importedCount} mantenimiento(s). Ya puedes verlos, editarlos o eliminarlos en el historial.` });
    } catch (importError) {
      const partialMessage = importedCount > 0
        ? `${importedCount} mantenimiento(s) sí se guardaron antes del error. ${importError.message}`
        : importError.message;
      setNotification({ type: 'error', title: 'No se pudo completar la importación', message: partialMessage });
    } finally {
      setImportingExcel(false);
    }
  };

  const handleDeleteRecord = async (recordId) => {
    const token = localStorage.getItem('authToken');
    const response = await fetch(`/api/maintenance-records/${recordId}`, {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${token}`
      }
    });

    const responseData = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(responseData.message || 'No se pudo eliminar el mantenimiento');
    }

    setMaintenanceRecords((current) => current.filter((record) => String(record.id) !== String(recordId)));
    setRecordModalOpen(false);
    setSelectedRecord(null);
    setNotification({
      type: 'success',
      title: 'Éxito',
      message: 'Registro eliminado correctamente'
    });
  };

  const confirmDeleteRecord = async () => {
    if (!pendingDeleteRecordId) return;
    try {
      await handleDeleteRecord(pendingDeleteRecordId);
      setPendingDeleteRecordId(null);
    } catch (deleteError) {
      setNotification({ type: 'error', title: 'No se pudo eliminar', message: deleteError.message });
    }
  };

  const handleDownloadFile = async (fileInfo) => {
    try {
      const token = localStorage.getItem('authToken');
      const response = await fetch(fileInfo.download_url, {
        headers: {
          Authorization: `Bearer ${token}`
        }
      });

      if (!response.ok) throw new Error('No se pudo descargar el archivo');

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = fileInfo.nombre_original || 'archivo';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.URL.revokeObjectURL(url);
    } catch (downloadError) {
      setNotification({
        type: 'error',
        title: 'Error',
        message: downloadError.message || 'No se pudo descargar el archivo'
      });
    }
  };

  const handleDownloadReport = async () => {
    if (filteredRecords.length === 0) {
      setNotification({
        type: 'error',
        title: 'Sin datos',
        message: 'No hay mantenimientos dentro de los filtros actuales para exportar.'
      });
      return;
    }

    const rows = filteredRecords.map((record) => ({
      Fecha: formatDate(record.fecha_servicio),
      'Numero Economico': record.vehiculo_numero_economico || '',
      Placa: record.vehiculo_placa || '',
      Vehiculo: record.vehiculo_descripcion || '',
      Titulo: record.titulo || '',
      Tipo: record.tipo_mantenimiento || '',
      Proveedor: record.proveedor || '',
      Costo: Number(record.costo || 0),
      'Cambio de aceite': record.es_cambio_aceite ? 'Si' : 'No',
      'Km base aceite': record.kilometraje_base_aceite ?? '',
      'Fuente km base': record.kilometraje_base_fuente || '',
      Descripcion: record.descripcion || '',
      Observaciones: record.observaciones || '',
      Adjuntos: extractFiles(record).map((file) => file.nombre_original).join(', ')
    }));

    const headers = Object.keys(rows[0]);
    const sheetData = [
      ['', '', 'Registro General de Mantenimiento'],
      [],
      headers,
      ...rows.map((row) => headers.map((header) => row[header]))
    ];

    let XLSX;
    try {
      XLSX = await loadXlsx();
    } catch (loadError) {
      setNotification({ type: 'error', title: 'No se pudo generar el reporte', message: loadError.message });
      return;
    }

    const worksheet = XLSX.utils.aoa_to_sheet(sheetData);
    worksheet['!cols'] = headers.map((header) => ({ wch: Math.max(header.length + 2, 16) }));

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Mantenimiento');

    const selectedVehicle = filters.vehicleId !== 'todos'
      ? vehicles.find((vehicle) => String(vehicle.id) === String(filters.vehicleId))
      : null;

    const fileName = [
      'reporte-mantenimiento',
      selectedVehicle?.placa || 'todos',
      filters.dateFrom ? formatDateForFileName(filters.dateFrom) : 'inicio-abierto',
      filters.dateTo ? formatDateForFileName(filters.dateTo) : 'fin-abierto'
    ].join('_');

    XLSX.writeFile(workbook, `${fileName}.xlsx`);
  };

  if (loading) {
    return (
      <div className='maintenance-section fuel-ops-page'>
        <PageSkeleton tiles={4} panels={1} rows={3} label='Cargando historial global de mantenimiento…' />
      </div>
    );
  }

  if (error) {
    return (
      <div className='maintenance-section fuel-ops-page'>
        <PageState
          variant='error'
          boxed
          title='No pudimos cargar el historial de mantenimiento'
          text={error}
          action={(
            <button type='button' className='btn btn-primary' onClick={() => window.location.reload()}>
              Reintentar
            </button>
          )}
        />
      </div>
    );
  }

  const activeFilterCount = [
    filters.search.trim(),
    filters.vehicleId !== 'todos',
    filters.maintenanceType !== 'todos',
    filters.provider !== 'todos',
    filters.dateFrom,
    filters.dateTo
  ].filter(Boolean).length;

  const clearFilters = () => setFilters({
    search: '',
    vehicleId: 'todos',
    maintenanceType: 'todos',
    provider: 'todos',
    dateFrom: '',
    dateTo: ''
  });

  return (
    <div className='maintenance-section maintenance-dashboard-page fuel-ops-page'>
      <PageHeader
        eyebrow='Flotilla'
        title='Mantenimiento'
        caption='Bitácora global de mantenimientos para toda la flotilla con alertas de cambio de aceite y acceso directo por unidad.'
        actions={(
          <>
            <input ref={importInputRef} className='excel-import-input' type='file' accept='.xlsx,.xls' onChange={handleImportExcel} />
            <button type='button' className='btn btn-outline' onClick={() => importInputRef.current?.click()} disabled={importingExcel}>
              <LuFileSpreadsheet aria-hidden='true' />
              {importingExcel ? 'Subiendo…' : 'Subir Excel'}
            </button>
            <button type='button' className='btn btn-primary' onClick={handleDownloadReport}>
              <LuDownload aria-hidden='true' />
              Descargar reporte
            </button>
          </>
        )}
      />

      <div className='maintenance-history-section'>
        <div className='maintenance-history-header'>
          <div>
            <h2>Resumen</h2>
            <p>Consulta costos, servicios registrados y unidades próximas a cambio de aceite.</p>
          </div>
        </div>

        <div className='gasoline-summary-grid'>
          <div className='gasoline-summary-card'>
            <span>Costo total</span>
            <strong className='vx-num'>{formatCurrency(totals.totalCost)}</strong>
          </div>
          <div className='gasoline-summary-card'>
            <span>Registros</span>
            <strong className='vx-num'>{formatNumber(filteredRecords.length, 0)}</strong>
          </div>
          <div className='gasoline-summary-card'>
            <span>Cambios de aceite</span>
            <strong className='vx-num'>{formatNumber(totals.oilChanges, 0)}</strong>
          </div>
          <div className='gasoline-summary-card'>
            <span>Unidades en alerta</span>
            <strong className='vx-num'>{formatNumber(alertCount, 0)}</strong>
          </div>
        </div>
      </div>

      <div className='maintenance-history-section'>
        <div className='maintenance-history-header'>
          <div>
            <h2>Próximos cambios de aceite</h2>
            <p>Las unidades se ordenan de la más urgente a la menos urgente. Selecciona una unidad para abrir su módulo de mantenimiento.</p>
          </div>
        </div>

        <div className='oil-alert-list'>
          {oilTrackingRows.length === 0 ? (
            <PageState boxed title='Sin vehículos para analizar' text='No hay vehículos disponibles para analizar.' />
          ) : (
            visibleOilTrackingRows.map((item) => (
              <button
                key={item.vehicle.id}
                type='button'
                className={`oil-alert-row status-${item.status.className}`}
                onClick={() => navigate(`/vehicles/${item.vehicle.id}/edit?section=maintenance`)}
              >
                <div className='oil-alert-main'>
                  <strong>{item.vehicle.placa || 'Sin placa'}</strong>
                  <span>{item.vehicle.numero_economico || '-'} · {item.vehicle.descripcion || item.vehicle.propietario_nombre || 'Sin descripción'}</span>
                </div>

                <div className='oil-alert-meta'>
                  <span className={`oil-alert-badge badge-${item.status.className}`}>{item.status.label}</span>
                  {item.hasTracking ? (
                    <>
                      <span>{item.timeRemainingLabel}</span>
                      <span>{item.distanceRemainingLabel}</span>
                      <span>Último: {formatDate(item.latestOilChange?.fecha_servicio)}</span>
                    </>
                  ) : (
                    <span>{item.note}</span>
                  )}
                </div>
              </button>
            ))
          )}
        </div>
        {hiddenOilTrackingCount > 0 && (
          <button
            type='button'
            className='oil-alert-toggle'
            aria-expanded={showAllOilTrackingRows}
            onClick={() => setShowAllOilTrackingRows((current) => !current)}
          >
            <span>{showAllOilTrackingRows ? 'Mostrar solo los 3 primeros' : `Mostrar ${hiddenOilTrackingCount} vehículo(s) más`}</span>
            <LuChevronDown className={`oil-alert-toggle-icon ${showAllOilTrackingRows ? 'expanded' : ''}`} aria-hidden='true' />
          </button>
        )}
      </div>

      <div className='maintenance-history-section'>
        <div className='maintenance-history-header'>
          <div>
            <h2>Historial global</h2>
            <p>Se muestran del más reciente al más antiguo y puedes filtrar por unidad, tipo, proveedor y fechas.</p>
          </div>
          <button type='button' className='btn btn-primary' onClick={openNewRecordModal}>
            <LuPlus aria-hidden='true' />
            Agregar mantenimiento
          </button>
        </div>

        <FilterPanel activeCount={activeFilterCount}>
        <div className='gasoline-filter-row maintenance-filter-row'>
          <div className='records-search-field'>
            <label htmlFor='maintenance-global-search'>Buscar</label>
            <input
              id='maintenance-global-search'
              type='search'
              value={filters.search}
              onChange={(event) => setFilters((current) => ({ ...current, search: event.target.value }))}
              placeholder='Título, placa, número económico, proveedor u observaciones'
            />
          </div>

          <label>
            Vehículo
            <select
              value={filters.vehicleId}
              onChange={(event) => setFilters((current) => ({ ...current, vehicleId: event.target.value }))}
            >
              <option value='todos'>Todos</option>
              {vehicles.map((vehicle) => (
                <option key={vehicle.id} value={vehicle.id}>
                  {getVehicleSelectorLabel(vehicle)}
                </option>
              ))}
            </select>
          </label>

          <label>
            Tipo
            <select
              value={filters.maintenanceType}
              onChange={(event) => setFilters((current) => ({ ...current, maintenanceType: event.target.value }))}
            >
              <option value='todos'>Todos</option>
              {availableMaintenanceTypes.map((type) => (
                <option key={type} value={type}>{type}</option>
              ))}
            </select>
          </label>

          <label>
            Proveedor
            <select
              value={filters.provider}
              onChange={(event) => setFilters((current) => ({ ...current, provider: event.target.value }))}
            >
              <option value='todos'>Todos</option>
              {availableProviders.map((provider) => (
                <option key={provider} value={provider}>{provider}</option>
              ))}
            </select>
          </label>

          <label>
            Fecha inicial
            <input
              type='date'
              value={filters.dateFrom}
              onChange={(event) => setFilters((current) => ({ ...current, dateFrom: event.target.value }))}
            />
          </label>

          <label>
            Fecha final
            <input
              type='date'
              value={filters.dateTo}
              onChange={(event) => setFilters((current) => ({ ...current, dateTo: event.target.value }))}
            />
          </label>
        </div>
        {activeFilterCount > 0 ? (
          <div className='fuel-ops-filter-footer'>
            <span className='vx-num'>{filteredRecords.length} de {maintenanceRecords.length} mantenimientos</span>
            <button type='button' className='btn btn-outline btn-sm' onClick={clearFilters}>Limpiar filtros</button>
          </div>
        ) : null}
        </FilterPanel>

        <div className='maintenance-records-list'>
          {maintenanceRecords.length === 0 ? (
            <PageState
              boxed
              icon={LuWrench}
              title='Aún no hay mantenimientos globales registrados'
              text='Registra el primer servicio para llevar costos, proveedores y cambios de aceite por unidad.'
              action={(
                <button type='button' className='btn btn-primary' onClick={openNewRecordModal}>
                  <LuPlus aria-hidden='true' />
                  Registrar primer mantenimiento
                </button>
              )}
            />
          ) : filteredRecords.length === 0 ? (
            <PageState
              boxed
              icon={LuSearchX}
              title='Sin coincidencias'
              text='No hay registros que coincidan con los filtros actuales.'
              action={<button type='button' className='btn btn-outline' onClick={clearFilters}>Limpiar filtros</button>}
            />
          ) : (
            filteredRecords.map((record) => {
              const files = extractFiles(record);

              return (
                <div key={record.id} className='maintenance-record-card gasoline-global-card'>
                  <div className='maintenance-record-top'>
                    <div>
                      <h3>{record.titulo || 'Sin título'}</h3>
                      <p className='maintenance-record-type'>
                        {record.vehiculo_placa || '-'} · {record.vehiculo_descripcion || 'Sin descripción'}
                      </p>
                      <p className='maintenance-record-type'>
                        {record.tipo_mantenimiento || 'Sin tipo'}
                        {record.es_cambio_aceite ? ` · Cambio de aceite · Base ${formatNumber(record.kilometraje_base_aceite)} km` : ''}
                      </p>
                    </div>

                    <div className='maintenance-record-actions'>
                      <button type='button' className='ghost-btn' onClick={() => openViewRecordModal(record)}>Ver</button>
                      <button type='button' className='ghost-btn' onClick={() => openEditRecordModal(record)}>Editar</button>
                      <button type='button' className='ghost-btn' onClick={() => navigate(`/vehicles/${record.vehiculo_id}/edit?section=maintenance&maintenanceId=${record.id}`)}>
                        Ir al vehículo
                      </button>
                      <button type='button' className='danger-btn' onClick={() => setPendingDeleteRecordId(record.id)}>Eliminar</button>
                    </div>
                  </div>

                  <div className='maintenance-record-grid'>
                    <div><span className='record-label'>Fecha</span><strong>{formatDate(record.fecha_servicio)}</strong></div>
                    <div><span className='record-label'>Costo</span><strong>{formatCurrency(record.costo)}</strong></div>
                    <div><span className='record-label'>Proveedor</span><strong>{record.proveedor || '-'}</strong></div>
                    <div><span className='record-label'>Número económico</span><strong>{record.vehiculo_numero_economico || '-'}</strong></div>
                    <div><span className='record-label'>Placa</span><strong>{record.vehiculo_placa || '-'}</strong></div>
                    <div><span className='record-label'>Fuente km base</span><strong>{record.kilometraje_base_fuente || '-'}</strong></div>
                  </div>

                  <div className='maintenance-record-body'>
                    <div>
                      <span className='record-label'>Descripción</span>
                      <p>{record.descripcion || 'Sin descripción'}</p>
                    </div>
                    <div>
                      <span className='record-label'>Observaciones</span>
                      <p>{record.observaciones || 'Sin observaciones'}</p>
                    </div>
                  </div>

                  <div className='maintenance-files-inline'>
                    <span className='record-label'>Documentos adjuntos</span>
                    {files.length === 0 ? (
                      <p>Sin adjuntos</p>
                    ) : (
                      <div className='maintenance-inline-files'>
                        {files.map((fileInfo, index) => (
                          <button
                            key={fileInfo.id || index}
                            type='button'
                            className='file-chip'
                            onClick={() => handleDownloadFile(fileInfo)}
                          >
                            {fileInfo.nombre_original}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      <GlobalMaintenanceRecordModal
        vehicles={vehicles}
        gasolineRecords={gasolineRecords}
        record={selectedRecord}
        isOpen={recordModalOpen}
        isNew={isNewRecord}
        mode={recordModalMode}
        onClose={() => setRecordModalOpen(false)}
        onSave={handleSaveRecord}
        onEdit={(record) => openEditRecordModal(record)}
        onDelete={(recordId) => setPendingDeleteRecordId(recordId)}
      />

      <NotificationModal
        isOpen={!!notification}
        type={notification?.type}
        title={notification?.title}
        message={notification?.message}
        onClose={() => setNotification(null)}
      />

      <ConfirmDialog
        isOpen={!!pendingExcelImport}
        eyebrow='Importación validada'
        title='Importar mantenimientos'
        message='El archivo pasó todas las validaciones iniciales y está listo para agregarse.'
        fileName={pendingExcelImport?.fileName}
        count={pendingExcelImport?.rows.length || 0}
        itemLabel='registros'
        confirmLabel='Importar registros'
        loading={importingExcel}
        onCancel={() => setPendingExcelImport(null)}
        onConfirm={confirmExcelImport}
      />

      <ConfirmDialog
        isOpen={!!pendingDeleteRecordId}
        tone='danger'
        title='Eliminar mantenimiento'
        message='Esta acción quitará el registro del historial de la unidad.'
        note='La eliminación no se puede deshacer desde esta pantalla.'
        confirmLabel='Sí, eliminar'
        onCancel={() => setPendingDeleteRecordId(null)}
        onConfirm={confirmDeleteRecord}
      />
    </div>
  );
}
