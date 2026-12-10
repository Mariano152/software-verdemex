import { useEffect, useMemo, useRef, useState } from 'react';
import NotificationModal from '../../components/Notifications/NotificationModal';
import ConfirmDialog from '../../components/ConfirmDialog/ConfirmDialog';
import { LuDownload, LuFileSpreadsheet, LuFuel, LuPlus, LuSearchX } from 'react-icons/lu';
import { PageHeader, PageSkeleton, PageState } from '../../components/PageState/PageState';
import FilterPanel from '../../components/FilterPanel/FilterPanel';
import { getFuelTypeLabel } from '../../constants/fuelTypes';
import { getGasolinePerformanceStatus } from '../../utils/gasolinePerformance';
import { getVehicleSelectorLabel } from '../../utils/vehicleLabels';
import { formatImportErrors, loadXlsx, normalizeLookup, parseDieselImport, readExcelFile } from '../../utils/excelImport';
import '../../components/Notifications/NotificationModal.css';
import GlobalGasolineRecordModal from './GlobalGasolineRecordModal';
import './GasolineDashboard.css';

const GASOLINE_RECORDS_UPDATED_EVENT = 'gasoline-records-updated';
const GASOLINE_RECORDS_UPDATED_STORAGE_KEY = 'gasoline-records-updated-at';

const formatCurrency = (value) => new Intl.NumberFormat('es-MX', {
  style: 'currency',
  currency: 'MXN'
}).format(Number(value || 0));

const formatNumber = (value, maximumFractionDigits = 2) => Number(value || 0).toLocaleString('es-MX', {
  minimumFractionDigits: 0,
  maximumFractionDigits
});

const parseDateParts = (value) => {
  if (!value) return null;

  const match = String(value).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    return {
      year: Number(match[1]),
      month: Number(match[2]),
      day: Number(match[3])
    };
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;

  return {
    year: date.getFullYear(),
    month: date.getMonth() + 1,
    day: date.getDate()
  };
};

const formatDate = (value) => {
  if (!value) return '-';

  const parts = parseDateParts(value);
  if (!parts) return value;

  return `${String(parts.day).padStart(2, '0')}-${String(parts.month).padStart(2, '0')}-${parts.year}`;
};

const formatDateForFileName = (value) => {
  if (!value) return 'sin-fecha';
  return String(value).replaceAll('/', '-');
};

// Compare calendar dates instead of complete timestamps. API values may include
// a time and timezone, while the date inputs always contain only YYYY-MM-DD.
const getDateKey = (value) => {
  if (!value) return '';
  const match = String(value).match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : '';
};

const buildRecordTimestamp = (record) => {
  if (!record?.fecha_carga) return 0;
  const time = record.hora_carga || '00:00:00';
  const date = new Date(`${record.fecha_carga}T${time}`);
  return Number.isNaN(date.getTime()) ? 0 : date.getTime();
};

const sortRecordsByDateTimeDesc = (records = []) => (
  [...records].sort((left, right) => buildRecordTimestamp(right) - buildRecordTimestamp(left))
);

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

const extractSignatureFiles = (record) => {
  if (!record?.firma_archivos_json) return [];

  try {
    const parsed = typeof record.firma_archivos_json === 'string'
      ? JSON.parse(record.firma_archivos_json)
      : record.firma_archivos_json;
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const SIGNATURE_STATUS_LABELS = {
  sin_asignar: 'Sin asignar',
  pendiente: 'Pendiente',
  firmado: 'Firmado'
};

export default function GasolineDashboard() {
  const importInputRef = useRef(null);
  const [activeSection, setActiveSection] = useState('records');
  const [vehicles, setVehicles] = useState([]);
  const [drivers, setDrivers] = useState([]);
  const [records, setRecords] = useState([]);
  const [inventoryPipas, setInventoryPipas] = useState([]);
  const [inventoryRecords, setInventoryRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notification, setNotification] = useState(null);
  const [filters, setFilters] = useState({
    search: '',
    vehicleId: 'todos',
    conductorId: 'todos',
    signatureStatus: 'todos',
    dateFrom: '',
    dateTo: ''
  });
  const [recordModalOpen, setRecordModalOpen] = useState(false);
  const [selectedRecord, setSelectedRecord] = useState(null);
  const [isNewRecord, setIsNewRecord] = useState(false);
  const [recordModalMode, setRecordModalMode] = useState('edit');
  const [importingExcel, setImportingExcel] = useState(false);
  const [pendingExcelImport, setPendingExcelImport] = useState(null);
  const [pendingDeleteRecordId, setPendingDeleteRecordId] = useState(null);

  useEffect(() => {
    const fetchData = async () => {
      try {
        setLoading(true);
        const token = localStorage.getItem('authToken');

        const [vehiclesResponse, driversResponse, recordsResponse, pipasResponse, inventoryResponse] = await Promise.all([
          fetch('/api/vehicles', {
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json'
            }
          }),
          fetch('/api/drivers', {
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
          }),
          fetch('/api/inventory/pipas', {
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json'
            }
          }),
          fetch('/api/inventory/records', {
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json'
            }
          })
        ]);

        const vehiclesData = await vehiclesResponse.json().catch(() => ({}));
        const driversData = await driversResponse.json().catch(() => ({}));
        const recordsData = await recordsResponse.json().catch(() => ({}));
        const pipasData = await pipasResponse.json().catch(() => ({}));
        const inventoryData = await inventoryResponse.json().catch(() => ({}));

        if (!vehiclesResponse.ok) {
          throw new Error(vehiclesData.message || 'No se pudieron cargar los vehiculos');
        }

        if (!recordsResponse.ok) {
          throw new Error(recordsData.message || 'No se pudieron cargar los registros de diesel');
        }

        setVehicles(vehiclesData.vehicles || []);
        setDrivers(driversResponse.ok ? (driversData.drivers || []) : []);
        setRecords(sortRecordsByDateTimeDesc(recordsData.gasolineRecords || []));
        setInventoryPipas(pipasResponse.ok ? (pipasData.pipas || []) : []);
        setInventoryRecords(inventoryResponse.ok ? (inventoryData.inventoryRecords || []) : []);
        setError(null);
      } catch (fetchError) {
        console.error('Error loading gasoline dashboard:', fetchError);
        setError(fetchError.message);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, []);

  const filteredRecords = useMemo(() => {
    const normalizedSearch = String(filters.search || '').trim().toLowerCase();

    return records.filter((record) => {
      const matchesVehicle = filters.vehicleId === 'todos'
        ? true
        : String(record.vehiculo_id) === String(filters.vehicleId);
      const matchesDriver = filters.conductorId === 'todos'
        ? true
        : String(record.conductor_id || '') === String(filters.conductorId);
      const matchesSignatureStatus = filters.signatureStatus === 'todos'
        ? true
        : String(record.firma_estatus || 'sin_asignar') === String(filters.signatureStatus);
      const recordDate = getDateKey(record.fecha_carga);
      const matchesDateFrom = filters.dateFrom ? recordDate >= filters.dateFrom : true;
      const matchesDateTo = filters.dateTo ? recordDate <= filters.dateTo : true;

      const searchableText = [
        record.titulo,
        record.factura,
        record.proveedor,
        record.operador,
        record.tipo_combustible,
        record.pipa_nombre_snapshot,
        record.conductor_nombre_snapshot,
        record.numero_economico_snapshot,
        record.vehiculo_placa,
        record.placa_snapshot,
        record.descripcion_snapshot,
        record.observaciones
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      const matchesSearch = normalizedSearch ? searchableText.includes(normalizedSearch) : true;

      return matchesVehicle && matchesDriver && matchesSignatureStatus && matchesDateFrom && matchesDateTo && matchesSearch;
    });
  }, [filters, records]);

  const signatureFocusedRecords = useMemo(
    () => filteredRecords.filter((record) => record.conductor_id || extractSignatureFiles(record).length > 0),
    [filteredRecords]
  );

  const totals = useMemo(() => filteredRecords.reduce((acc, record) => ({
    totalAmount: acc.totalAmount + Number(record.costo_total || 0),
    totalLiters: acc.totalLiters + Number(record.litros || 0),
    totalKm: acc.totalKm + Number(record.kilometros_recorridos || 0),
    totalM3: acc.totalM3 + Number(record.m3_enviados || 0)
  }), {
    totalAmount: 0,
    totalLiters: 0,
    totalKm: 0,
    totalM3: 0
  }), [filteredRecords]);

  const vehicleParametersMap = useMemo(() => (
    new Map(vehicles.map((vehicle) => [String(vehicle.id), vehicle.operationParameters || null]))
  ), [vehicles]);

  const vehiclesMap = useMemo(() => (
    new Map(vehicles.map((vehicle) => [String(vehicle.id), vehicle]))
  ), [vehicles]);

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

    const response = await fetch(recordId ? `/api/gasoline-records/${recordId}` : '/api/gasoline-records', {
      method: recordId ? 'PUT' : 'POST',
      headers: {
        Authorization: `Bearer ${token}`
      },
      body: payload
    });

    const responseData = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(responseData.message || 'No se pudo guardar el registro');
    }

    const savedRecord = responseData.gasolineRecord;
    setRecords((current) => {
      const exists = current.some((record) => String(record.id) === String(savedRecord.id));
      const nextRecords = exists
        ? current.map((record) => (String(record.id) === String(savedRecord.id) ? savedRecord : record))
        : [savedRecord, ...current];
      return sortRecordsByDateTimeDesc(nextRecords);
    });

    setNotification({
      type: 'success',
      title: 'Éxito',
      message: recordId ? 'Carga actualizada correctamente' : 'Carga registrada correctamente'
    });
    window.dispatchEvent(new CustomEvent(GASOLINE_RECORDS_UPDATED_EVENT));
    localStorage.setItem(GASOLINE_RECORDS_UPDATED_STORAGE_KEY, String(Date.now()));

    return savedRecord;
  };

  const handleImportExcel = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || importingExcel) return;

    setImportingExcel(true);
    try {
      const workbook = await readExcelFile(file);
      const importedRows = parseDieselImport(workbook);
      const vehicleByNumber = new Map(vehicles.map((vehicle) => [normalizeLookup(vehicle.numero_economico), vehicle]));
      const pipaByName = new Map(inventoryPipas.flatMap((pipa) => [
        [normalizeLookup(pipa.nombre), pipa],
        [normalizeLookup(pipa.nombre_pipa), pipa]
      ]).filter(([key]) => key));
      const driverByName = new Map(drivers.flatMap((driver) => {
        const fullName = driver.nombre_completo || [driver.nombre, driver.apellido_paterno, driver.apellido_materno].filter(Boolean).join(' ');
        return [[normalizeLookup(fullName), driver], [normalizeLookup(driver.numero_empleado), driver]].filter(([key]) => key);
      }));
      const existingKeys = new Set(records.map((record) => [
        normalizeLookup(record.numero_economico_snapshot),
        getDateKey(record.fecha_carga),
        String(record.hora_carga || '').slice(0, 5),
        normalizeLookup(record.factura)
      ].join('|')));
      const fileKeys = new Set();
      const errors = [];
      const preparedRows = [];

      importedRows.forEach((row) => {
        const vehicle = vehicleByNumber.get(normalizeLookup(row.numero_economico));
        const pipa = row.origen_carga === 'pipa' ? pipaByName.get(normalizeLookup(row.pipa_nombre)) : null;
        const driver = row.conductor ? driverByName.get(normalizeLookup(row.conductor)) : null;
        const key = [normalizeLookup(row.numero_economico), row.fecha_carga, row.hora_carga, normalizeLookup(row.factura)].join('|');
        let message = '';
        if (!vehicle) message = `No existe el vehículo ${row.numero_economico || '(vacío)'}.`;
        else if (!row.fecha_carga || !row.hora_carga) message = 'Fecha u hora inválida.';
        else if (!row.titulo || !row.factura || !row.proveedor || !row.operador) message = 'Título, factura, proveedor y operador son obligatorios.';
        else if (!['diesel', 'magma', 'premium'].includes(row.tipo_combustible)) message = 'Tipo de combustible inválido.';
        else if (!['gasolinera', 'pipa'].includes(row.origen_carga)) message = 'origen_carga debe ser gasolinera o pipa.';
        else if (row.origen_carga === 'pipa' && !pipa) message = `No existe la pipa ${row.pipa_nombre || '(vacía)'}.`;
        else if (row.kilometraje_actual === null || row.litros === null || row.litros <= 0 || row.m3_enviados === null) message = 'Kilometraje, litros y m3 enviados deben ser números válidos.';
        else if (row.origen_carga === 'gasolinera' && (row.costo_total === null || row.costo_total < 0)) message = 'El costo total es obligatorio para gasolinera.';
        else if (row.conductor && !driver) message = `No existe el conductor ${row.conductor}.`;
        else if (existingKeys.has(key) || fileKeys.has(key)) message = 'La carga está duplicada por vehículo, fecha, hora y factura.';

        if (message) {
          errors.push({ rowNumber: row.rowNumber, message });
          return;
        }
        fileKeys.add(key);
        preparedRows.push({ row, vehicle, pipa, driver });
      });

      if (errors.length > 0) throw new Error(`No se importó ningún registro. Corrige lo siguiente:\n${formatImportErrors(errors)}`);
      if (preparedRows.length === 0) throw new Error('El archivo no contiene cargas para importar.');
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
      for (const { row, vehicle, pipa, driver } of pendingExcelImport.rows) {
        await handleSaveRecord({
          vehiculo_id: String(vehicle.id),
          titulo: row.titulo,
          factura: row.factura,
          tipo_combustible: row.tipo_combustible,
          origen_carga: row.origen_carga,
          pipa_id: pipa?.id || '',
          pipa_nombre_snapshot: pipa?.nombre || pipa?.nombre_pipa || '',
          proveedor: row.proveedor,
          fecha_carga: row.fecha_carga,
          hora_carga: row.hora_carga,
          kilometraje_actual: String(row.kilometraje_actual),
          litros: String(row.litros),
          costo_total: row.costo_total ?? '',
          m3_enviados: String(row.m3_enviados),
          operador: row.operador,
          primera_carga: row.primera_carga,
          conductor_id: driver?.id || '',
          conductor_nombre_snapshot: row.conductor || '',
          observaciones: row.observaciones
        }, [], null);
        importedCount += 1;
      }
      setPendingExcelImport(null);
      setNotification({ type: 'success', title: 'Importación terminada', message: `Se agregaron ${importedCount} carga(s). Ya puedes verlas, editarlas o eliminarlas en el historial.` });
    } catch (importError) {
      const partialMessage = importedCount > 0
        ? `${importedCount} carga(s) sí se guardaron antes del error. ${importError.message}`
        : importError.message;
      setNotification({ type: 'error', title: 'No se pudo completar la importación', message: partialMessage });
    } finally {
      setImportingExcel(false);
    }
  };

  const handleDeleteRecord = async (recordId) => {
    const token = localStorage.getItem('authToken');
    const response = await fetch(`/api/gasoline-records/${recordId}`, {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${token}`
      }
    });

    const responseData = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(responseData.message || 'No se pudo eliminar el registro');
    }

    setRecords((current) => current.filter((record) => String(record.id) !== String(recordId)));
    setRecordModalOpen(false);
    setSelectedRecord(null);
    setNotification({
      type: 'success',
      title: 'Éxito',
      message: 'Registro eliminado correctamente'
    });
    window.dispatchEvent(new CustomEvent(GASOLINE_RECORDS_UPDATED_EVENT));
    localStorage.setItem(GASOLINE_RECORDS_UPDATED_STORAGE_KEY, String(Date.now()));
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

      if (!response.ok) {
        throw new Error('No se pudo descargar el archivo');
      }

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
        message: 'No hay cargas dentro de los filtros actuales para exportar.'
      });
      return;
    }

    const rows = filteredRecords.map((record) => {
      const vehicle = vehiclesMap.get(String(record.vehiculo_id)) || null;
      const files = extractFiles(record);
      const signatureFiles = extractSignatureFiles(record);
      const liters = Number(record.litros || 0);
      const amount = Number(record.costo_total || 0);
      const kilometers = Number(record.kilometros_recorridos || 0);
      const m3Sent = Number(record.m3_enviados || 0);
      const pricePerLiter = liters > 0 ? amount / liters : 0;
      const performance = liters > 0 ? kilometers / liters : 0;
      const pricePerKm = kilometers > 0 ? amount / kilometers : 0;
      const pricePerM3 = m3Sent > 0 ? amount / m3Sent : 0;
      const performanceStatus = getGasolinePerformanceStatus({
        record,
        parameters: vehicleParametersMap.get(String(record.vehiculo_id)) || null
      });

      return {
        Fecha: formatDate(record.fecha_carga),
        'Numero Economico': record.numero_economico_snapshot || vehicle?.numero_economico || '',
        PROVEEDOR: record.proveedor || '',
        Factura: record.factura || '',
        Placas: record.placa_snapshot || record.vehiculo_placa || '',
        Descripcion: record.descripcion_snapshot || record.vehiculo_descripcion || '',
        'Titulo de carga': record.titulo || '',
        'Origen de carga': record.origen_carga === 'pipa' ? 'Pipa' : 'Gasolinera',
        Pipa: record.pipa_nombre_snapshot || '',
        Combustible: getFuelTypeLabel(record.tipo_combustible),
        'Kilometraje actual': Number(record.kilometraje_actual || 0),
        'Kilometraje anterior': Number(record.kilometraje_anterior || 0),
        'Km recorrido': kilometers,
        Litros: liters,
        'PRECIO X LITRO': Number(pricePerLiter.toFixed(2)),
        Monto: amount,
        Hora: record.hora_carga?.slice(0, 5) || '',
        'M3 Enviados': m3Sent,
        Operador: record.operador || '',
        Conductor: record.conductor_nombre_snapshot || record.conductor_nombre_actual || '',
        'Estatus firma': SIGNATURE_STATUS_LABELS[record.firma_estatus] || 'Sin asignar',
        'rend km x lt': Number(performance.toFixed(4)),
        'precio x km reco': Number(pricePerKm.toFixed(4)),
        'precio x m3': Number(pricePerM3.toFixed(4)),
        Observaciones: record.observaciones || '',
        DescripcionRegistro: record.descripcion || '',
        'Primera carga': record.primera_carga ? 'Si' : 'No',
        'Estatus rendimiento': performanceStatus.label,
        'Documentos adjuntos': files.map((file) => file.nombre_original).join(', '),
        'Firmas de diesel': signatureFiles.map((file) => file.nombre_original).join(', ')
      };
    });

    const title = 'Registro General';
    const headerOrder = Object.keys(rows[0]);
    const sheetData = [
      ['', '', title],
      [],
      headerOrder,
      ...rows.map((row) => headerOrder.map((header) => row[header]))
    ];

    let XLSX;
    try {
      XLSX = await loadXlsx();
    } catch (loadError) {
      setNotification({ type: 'error', title: 'No se pudo generar el reporte', message: loadError.message });
      return;
    }

    const worksheet = XLSX.utils.aoa_to_sheet(sheetData);
    worksheet['!cols'] = headerOrder.map((header) => ({
      wch: Math.max(header.length + 2, 14)
    }));

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Registro General');

    const selectedVehicle = filters.vehicleId !== 'todos'
      ? vehiclesMap.get(String(filters.vehicleId))
      : null;
    const fileName = [
      'reporte-diesel',
      selectedVehicle?.placa || 'todos',
      filters.dateFrom ? formatDateForFileName(filters.dateFrom) : 'inicio-abierto',
      filters.dateTo ? formatDateForFileName(filters.dateTo) : 'fin-abierto'
    ].join('_');

    XLSX.writeFile(workbook, `${fileName}.xlsx`);
  };

  if (loading) {
    return (
      <div className='maintenance-section fuel-ops-page'>
        <PageSkeleton tiles={4} panels={0} rows={4} label='Cargando historial global de diesel…' />
      </div>
    );
  }

  if (error) {
    return (
      <div className='maintenance-section fuel-ops-page'>
        <PageState
          variant='error'
          boxed
          title='No pudimos cargar el historial de diesel'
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
    filters.conductorId !== 'todos',
    filters.signatureStatus !== 'todos',
    filters.dateFrom,
    filters.dateTo
  ].filter(Boolean).length;

  const clearFilters = () => setFilters({
    search: '',
    vehicleId: 'todos',
    conductorId: 'todos',
    signatureStatus: 'todos',
    dateFrom: '',
    dateTo: ''
  });

  return (
    <div className='maintenance-section gasoline-dashboard fuel-ops-page'>
      <PageHeader
        eyebrow='Combustible'
        title='Diesel'
        caption='Historial global de cargas para todos los vehículos con kilometraje, montos, litros y adjuntos.'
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
            <p>Consulta montos, litros, kilómetros recorridos y m3 enviados del rango filtrado.</p>
          </div>
        </div>

        <div className='gasoline-summary-grid'>
          <div className='gasoline-summary-card'>
            <span>Monto total</span>
            <strong className='vx-num'>{formatCurrency(totals.totalAmount)}</strong>
          </div>
          <div className='gasoline-summary-card'>
            <span>Litros totales</span>
            <strong className='vx-num'>{formatNumber(totals.totalLiters)} L</strong>
          </div>
          <div className='gasoline-summary-card'>
            <span>Km recorridos</span>
            <strong className='vx-num'>{formatNumber(totals.totalKm)}</strong>
          </div>
          <div className='gasoline-summary-card'>
            <span>M3 enviados</span>
            <strong className='vx-num'>{formatNumber(totals.totalM3)}</strong>
          </div>
        </div>

        <FilterPanel activeCount={activeFilterCount}>
        <div className='gasoline-filter-row'>
          <div className='records-search-field'>
            <label htmlFor='gasoline-global-search'>Buscar</label>
            <input
              id='gasoline-global-search'
              type='search'
              value={filters.search}
              onChange={(event) => setFilters((current) => ({ ...current, search: event.target.value }))}
              placeholder='Número económico, factura, placa, proveedor, pipa u operador'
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
            Conductor
            <select
              value={filters.conductorId}
              onChange={(event) => setFilters((current) => ({ ...current, conductorId: event.target.value }))}
            >
              <option value='todos'>Todos</option>
              {drivers.map((driver) => (
                <option key={driver.id} value={driver.id}>{driver.nombre}</option>
              ))}
            </select>
          </label>

          <label>
            Firma
            <select
              value={filters.signatureStatus}
              onChange={(event) => setFilters((current) => ({ ...current, signatureStatus: event.target.value }))}
            >
              <option value='todos'>Todas</option>
              <option value='sin_asignar'>Sin asignar</option>
              <option value='pendiente'>Pendiente</option>
              <option value='firmado'>Firmado</option>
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
            <span className='vx-num'>{filteredRecords.length} de {records.length} cargas</span>
            <button type='button' className='btn btn-outline btn-sm' onClick={clearFilters}>Limpiar filtros</button>
          </div>
        ) : null}
        </FilterPanel>
      </div>

      <div className='maintenance-history-section gasoline-section-switcher'>
        <div className='gasoline-section-toggle' role='group' aria-label='Vista de diesel'>
          <button
            type='button'
            className={`gasoline-section-tab ${activeSection === 'records' ? 'active' : ''}`}
            aria-pressed={activeSection === 'records'}
            onClick={() => setActiveSection('records')}
          >
            Registros
          </button>
          <button
            type='button'
            className={`gasoline-section-tab ${activeSection === 'signatures' ? 'active' : ''}`}
            aria-pressed={activeSection === 'signatures'}
            onClick={() => setActiveSection('signatures')}
          >
            Firmas de diesel
          </button>
        </div>
      </div>

      {activeSection === 'records' ? (
        <div className='maintenance-history-section'>
          <div className='maintenance-history-header'>
            <div>
              <h2>Registros</h2>
              <p>Se muestran del más reciente al más antiguo considerando fecha y hora.</p>
            </div>
            <button type='button' className='btn btn-primary' onClick={openNewRecordModal}>
              <LuPlus aria-hidden='true' />
              Agregar carga
            </button>
          </div>

          <div className='maintenance-records-list'>
            {records.length === 0 ? (
              <PageState
                boxed
                icon={LuFuel}
                title='Aún no hay cargas globales registradas'
                text='Registra la primera carga de diesel para empezar a medir litros, montos y rendimiento.'
                action={(
                  <button type='button' className='btn btn-primary' onClick={openNewRecordModal}>
                    <LuPlus aria-hidden='true' />
                    Registrar primera carga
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
                const signatureFiles = extractSignatureFiles(record);
                const pricePerLiter = Number(record.litros || 0) > 0
                  ? Number(record.costo_total || 0) / Number(record.litros || 1)
                  : 0;
                const performance = Number(record.litros || 0) > 0
                  ? Number(record.kilometros_recorridos || 0) / Number(record.litros || 1)
                  : 0;
                const pricePerKm = Number(record.kilometros_recorridos || 0) > 0
                  ? Number(record.costo_total || 0) / Number(record.kilometros_recorridos || 1)
                  : 0;
                const pricePerM3 = Number(record.m3_enviados || 0) > 0
                  ? Number(record.costo_total || 0) / Number(record.m3_enviados || 1)
                  : 0;
                const performanceStatus = getGasolinePerformanceStatus({
                  record,
                  parameters: vehicleParametersMap.get(String(record.vehiculo_id)) || null
                });

                return (
                  <div key={record.id} className={`maintenance-record-card gasoline-global-card gasoline-performance-card ${performanceStatus.className}`}>
                    <div className='maintenance-record-top'>
                      <div>
                        <h3>{record.titulo || 'Sin nombre de carga'}</h3>
                        <p className='maintenance-record-type'>
                          {record.placa_snapshot || record.vehiculo_placa || '-'} · {record.descripcion_snapshot || record.vehiculo_descripcion || 'Sin descripción'}
                        </p>
                        <p className='maintenance-record-type'>{record.origen_carga === 'pipa' ? `Carga desde pipa${record.pipa_nombre_snapshot ? `: ${record.pipa_nombre_snapshot}` : ''}` : 'Carga desde gasolinera'}</p>
                        <p className='maintenance-record-type'>{getFuelTypeLabel(record.tipo_combustible)}</p>
                        <p className='maintenance-record-type'>
                          Conductor: {record.conductor_nombre_snapshot || record.conductor_nombre_actual || 'Sin asignar'} · Firma: {SIGNATURE_STATUS_LABELS[record.firma_estatus] || 'Sin asignar'}
                        </p>
                        <div className={`gasoline-performance-badge ${performanceStatus.className}`}>
                          <strong>{performanceStatus.label}</strong>
                          <span>{performanceStatus.detail}</span>
                        </div>
                      </div>
                      <div className='maintenance-record-actions'>
                        <button type='button' className='ghost-btn' onClick={() => openViewRecordModal(record)}>Ver</button>
                        <button type='button' className='ghost-btn' onClick={() => openEditRecordModal(record)}>Editar</button>
                        <button type='button' className='danger-btn' onClick={() => setPendingDeleteRecordId(record.id)}>Eliminar</button>
                      </div>
                    </div>

                    <div className='gasoline-global-grid'>
                      <div><span className='record-label'>Factura</span><strong>{record.factura || '-'}</strong></div>
                      <div><span className='record-label'>Número económico</span><strong>{record.numero_economico_snapshot || record.vehiculo_numero_economico || '-'}</strong></div>
                      <div><span className='record-label'>Fecha</span><strong>{formatDate(record.fecha_carga)}</strong></div>
                      <div><span className='record-label'>Hora</span><strong>{record.hora_carga?.slice(0, 5) || '-'}</strong></div>
                      <div><span className='record-label'>Proveedor</span><strong>{record.proveedor || '-'}</strong></div>
                      <div><span className='record-label'>Origen</span><strong>{record.origen_carga === 'pipa' ? 'Pipa' : 'Gasolinera'}</strong></div>
                      <div><span className='record-label'>Pipa</span><strong>{record.pipa_nombre_snapshot || '-'}</strong></div>
                      <div><span className='record-label'>Combustible</span><strong>{getFuelTypeLabel(record.tipo_combustible)}</strong></div>
                      <div><span className='record-label'>Operador</span><strong>{record.operador || '-'}</strong></div>
                      <div><span className='record-label'>Conductor</span><strong>{record.conductor_nombre_snapshot || record.conductor_nombre_actual || '-'}</strong></div>
                      <div><span className='record-label'>Estatus firma</span><strong>{SIGNATURE_STATUS_LABELS[record.firma_estatus] || '-'}</strong></div>
                      <div><span className='record-label'>Fecha firma</span><strong>{record.firma_fecha ? formatDate(record.firma_fecha) : '-'}</strong></div>
                      <div><span className='record-label'>Km actual</span><strong>{formatNumber(record.kilometraje_actual)}</strong></div>
                      <div><span className='record-label'>Km anterior</span><strong>{formatNumber(record.kilometraje_anterior)}</strong></div>
                      <div><span className='record-label'>Km recorridos</span><strong>{formatNumber(record.kilometros_recorridos)}</strong></div>
                      <div><span className='record-label'>Litros</span><strong>{formatNumber(record.litros)} L</strong></div>
                      <div><span className='record-label'>Monto</span><strong>{formatCurrency(record.costo_total)}</strong></div>
                      <div><span className='record-label'>Precio por litro</span><strong>{formatCurrency(pricePerLiter)}</strong></div>
                      <div><span className='record-label'>M3 enviados</span><strong>{formatNumber(record.m3_enviados)}</strong></div>
                      <div><span className='record-label'>Rendimiento</span><strong>{formatNumber(performance)} km/L</strong></div>
                      <div><span className='record-label'>Precio por km</span><strong>{formatCurrency(pricePerKm)}</strong></div>
                      <div><span className='record-label'>Precio por m3</span><strong>{formatCurrency(pricePerM3)}</strong></div>
                      <div><span className='record-label'>Primera carga</span><strong>{record.primera_carga ? 'Sí' : 'No'}</strong></div>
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

                    <div className='maintenance-files-inline'>
                      <span className='record-label'>Firmas de diesel</span>
                      {signatureFiles.length === 0 ? (
                        <p>Sin evidencia</p>
                      ) : (
                        <div className='maintenance-inline-files'>
                          {signatureFiles.map((fileInfo, index) => (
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
      ) : (
        <div className='maintenance-history-section'>
          <div className='maintenance-history-header'>
            <div>
              <h2>Firmas de diesel</h2>
              <p>Vista concentrada de cargas asignadas a conductor y su evidencia fotográfica.</p>
            </div>
          </div>

          <div className='maintenance-records-list'>
            {signatureFocusedRecords.length === 0 ? (
              <PageState
                boxed
                icon={LuSearchX}
                title='Sin firmas para mostrar'
                text='No hay firmas de diesel con los filtros actuales.'
                action={activeFilterCount > 0 ? <button type='button' className='btn btn-outline' onClick={clearFilters}>Limpiar filtros</button> : null}
              />
            ) : (
              signatureFocusedRecords.map((record) => {
                const signatureFiles = extractSignatureFiles(record);
                const driverImage = record.conductor_imagen_url_snapshot || record.conductor_imagen_url_actual;

                return (
                  <div key={`signature-${record.id}`} className='maintenance-record-card gasoline-global-card'>
                    <div className='maintenance-record-top'>
                      <div>
                        <h3>{record.conductor_nombre_snapshot || record.conductor_nombre_actual || 'Sin asignar'}</h3>
                        <p className='maintenance-record-type'>
                          {record.placa_snapshot || record.vehiculo_placa || '-'} · {record.factura || record.titulo || 'Carga'}
                        </p>
                      </div>
                      {driverImage ? (
                        <img src={driverImage} alt={record.conductor_nombre_snapshot || 'Conductor'} className='driver-list-image' />
                      ) : (
                        <div className='driver-list-image driver-list-image-placeholder'>
                          {(record.conductor_nombre_snapshot || 'C').charAt(0)}
                        </div>
                      )}
                    </div>

                    <div className='gasoline-global-grid'>
                      <div><span className='record-label'>Conductor</span><strong>{record.conductor_nombre_snapshot || record.conductor_nombre_actual || '-'}</strong></div>
                      <div><span className='record-label'>Firma</span><strong>{SIGNATURE_STATUS_LABELS[record.firma_estatus] || '-'}</strong></div>
                      <div><span className='record-label'>Fecha firma</span><strong>{record.firma_fecha ? formatDate(record.firma_fecha) : '-'}</strong></div>
                      <div><span className='record-label'>Vehículo</span><strong>{record.numero_economico_snapshot || record.vehiculo_numero_economico || '-'}</strong></div>
                    </div>

                    <div className='maintenance-files-inline'>
                      <span className='record-label'>Evidencia</span>
                      {signatureFiles.length === 0 ? (
                        <p>Sin evidencia</p>
                      ) : (
                        <div className='maintenance-inline-files'>
                          {signatureFiles.map((fileInfo, index) => (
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
      )}

      <GlobalGasolineRecordModal
        vehicles={vehicles}
        drivers={drivers}
        records={records}
        pipas={inventoryPipas}
        inventoryRecords={inventoryRecords}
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
        title='Importar cargas de combustible'
        message='El archivo pasó todas las validaciones iniciales y está listo para agregarse.'
        fileName={pendingExcelImport?.fileName}
        count={pendingExcelImport?.rows.length || 0}
        itemLabel='cargas'
        confirmLabel='Importar cargas'
        loading={importingExcel}
        onCancel={() => setPendingExcelImport(null)}
        onConfirm={confirmExcelImport}
      />

      <ConfirmDialog
        isOpen={!!pendingDeleteRecordId}
        tone='danger'
        title='Eliminar carga de combustible'
        message='Esta acción quitará el registro del historial.'
        note='La eliminación no se puede deshacer desde esta pantalla.'
        confirmLabel='Sí, eliminar'
        onCancel={() => setPendingDeleteRecordId(null)}
        onConfirm={confirmDeleteRecord}
      />
    </div>
  );
}
