import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { LuActivity, LuChartColumn, LuFuel, LuPlus, LuRefreshCw, LuRoute, LuTruck, LuUserPlus, LuUsers, LuWrench } from 'react-icons/lu';
import { PageHeader, PageSkeleton, PageState } from '../../components/PageState/PageState';
import './Dashboard.css';

const number = (value, digits = 0) => Number(value || 0).toLocaleString('es-MX', { maximumFractionDigits: digits });
const normalizeStatus = (status) => {
  const value = String(status || '').toLowerCase();
  if (value === 'en_mantenimiento' || value === 'mantenimiento') return 'mantenimiento';
  return value === 'inactivo' ? 'inactivo' : 'activo';
};
const vehicleLabel = (item) => item.vehiculo_numero_economico || item.numero_economico_snapshot || item.vehiculo_placa || item.placa_snapshot || 'Unidad sin identificar';
const relativeTime = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Fecha no disponible';
  const seconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (seconds < 60) return 'Hace un momento';
  if (seconds < 3600) return `Hace ${Math.floor(seconds / 60)} min`;
  if (seconds < 86400) return `Hace ${Math.floor(seconds / 3600)} h`;
  if (seconds < 604800) return `Hace ${Math.floor(seconds / 86400)} día(s)`;
  return date.toLocaleDateString('es-MX');
};

export default function Dashboard() {
  const [data, setData] = useState({ vehicles: [], drivers: [], routes: [], gasoline: [], maintenance: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      try {
        const token = localStorage.getItem('authToken');
        const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
        const urls = ['/api/vehicles', '/api/drivers', '/api/routes', '/api/gasoline-records', '/api/maintenance-records'];
        const responses = await Promise.all(urls.map((url) => fetch(url, { headers, cache: 'no-store', signal: controller.signal })));
        const payloads = await Promise.all(responses.map((response) => response.json().catch(() => ({}))));
        const failed = responses.findIndex((response) => !response.ok);
        if (failed >= 0) throw new Error(payloads[failed].message || 'No se pudo cargar el resumen operativo.');
        setData({ vehicles: payloads[0].vehicles || [], drivers: payloads[1].drivers || [], routes: payloads[2].routes || [], gasoline: payloads[3].gasolineRecords || [], maintenance: payloads[4].maintenanceRecords || [] });
        setError('');
      } catch (loadError) {
        if (loadError.name !== 'AbortError') setError(loadError.message || 'No se pudo cargar el resumen operativo.');
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    setLoading(true);
    load();
    return () => controller.abort();
  }, [reloadKey]);

  const summary = useMemo(() => {
    const now = new Date();
    const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    return {
      activeVehicles: data.vehicles.filter((vehicle) => normalizeStatus(vehicle.estado) === 'activo').length,
      activeRoutes: data.routes.filter((route) => ['programada', 'en_proceso'].includes(String(route.estatus))).length,
      monthlyLiters: data.gasoline.reduce((sum, record) => String(record.fecha_carga || '').startsWith(month) ? sum + Number(record.litros || 0) : sum, 0)
    };
  }, [data]);

  const vehicleStatus = useMemo(() => {
    const total = data.vehicles.length;
    return [{ key: 'activo', status: 'Activos', tone: 'success' }, { key: 'mantenimiento', status: 'En mantenimiento', tone: 'warning' }, { key: 'inactivo', status: 'Inactivos', tone: 'danger' }].map((item) => {
      const count = data.vehicles.filter((vehicle) => normalizeStatus(vehicle.estado) === item.key).length;
      return { ...item, count, percentage: total ? count / total * 100 : 0 };
    });
  }, [data.vehicles]);

  const activities = useMemo(() => [
    ...data.gasoline.map((record) => ({ id: `g-${record.id}`, type: 'Diesel', kind: 'fuel', message: `${number(record.litros, 2)} L cargados a ${vehicleLabel(record)}`, date: record.created_at || record.fecha_carga })),
    ...data.maintenance.map((record) => ({ id: `m-${record.id}`, type: 'Mantenimiento', kind: 'maintenance', message: `${record.tipo_mantenimiento || record.titulo || 'Servicio'} en ${vehicleLabel(record)}`, date: record.created_at || record.fecha_servicio })),
    ...data.routes.map((route) => ({ id: `r-${route.id}`, type: 'Ruta', kind: 'route', message: `${route.origen || 'Origen'} → ${route.destino || 'Destino'} · ${String(route.estatus || 'programada').replace('_', ' ')}`, date: route.updated_at || route.created_at || route.fecha_registro }))
  ].filter((item) => item.date).sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 8), [data]);

  const stats = [
    { label: 'Vehículos activos', value: number(summary.activeVehicles), hint: `de ${number(data.vehicles.length)} registrados`, Icon: LuTruck, tone: 'primary' },
    { label: 'Conductores registrados', value: number(data.drivers.length), hint: 'Padrón de conductores', Icon: LuUsers, tone: 'accent' },
    { label: 'Rutas activas', value: number(summary.activeRoutes), hint: 'Programadas o en proceso', Icon: LuRoute, tone: 'warning' },
    { label: 'Combustible cargado este mes', value: `${number(summary.monthlyLiters, 2)} L`, hint: 'Diesel del mes en curso', Icon: LuFuel, tone: 'success' }
  ];
  const quickActions = [
    { to: '/vehicles/create', label: 'Añadir vehículo', Icon: LuPlus },
    { to: '/drivers/create', label: 'Registrar conductor', Icon: LuUserPlus },
    { to: '/routes/create', label: 'Crear ruta', Icon: LuRoute },
    { to: '/analytics', label: 'Ver análisis', Icon: LuChartColumn }
  ];
  const activityIcons = { fuel: LuFuel, maintenance: LuWrench, route: LuRoute };
  const hasData = data.vehicles.length || data.drivers.length || data.routes.length || data.gasoline.length || data.maintenance.length;

  return <div className='dashboard'>
    <PageHeader
      eyebrow='Resumen operativo'
      title='Dashboard Principal'
      caption='Resumen operativo actualizado con información del sistema'
      actions={!loading ? <button type='button' className='btn btn-outline' onClick={() => setReloadKey((key) => key + 1)}><LuRefreshCw aria-hidden='true' /> Actualizar</button> : null}
    />
    {loading ? <PageSkeleton tiles={4} panels={2} label='Cargando información operativa…' /> : error && !hasData ? (
      <PageState
        variant='error'
        boxed
        title='No pudimos cargar el resumen'
        text={error}
        action={<button type='button' className='btn btn-primary' onClick={() => setReloadKey((key) => key + 1)}>Reintentar</button>}
      />
    ) : <>
      {error ? <div className='dashboard-error' role='alert'>{error}</div> : null}
      <section className='dash-kpis' aria-label='Indicadores principales'>
        {stats.map((stat) => {
          const StatIcon = stat.Icon;
          return <article key={stat.label} className={`dash-kpi dash-kpi--${stat.tone}`}>
            <span className='dash-kpi__icon' aria-hidden='true'><StatIcon /></span>
            <div className='dash-kpi__body'>
              <p className='dash-kpi__label'>{stat.label}</p>
              <p className='dash-kpi__value vx-num'>{stat.value}</p>
              <p className='dash-kpi__hint'>{stat.hint}</p>
            </div>
          </article>;
        })}
      </section>
      <div className='dash-grid'>
        <section className='card dash-panel' aria-labelledby='dash-status-title'>
          <div className='card-header'><h2 id='dash-status-title' className='dash-panel__title'>Estado actual de vehículos</h2></div>
          <div className='card-body'>
            {data.vehicles.length ? <ul className='dash-status-list'>
              {vehicleStatus.map((item) => <li key={item.key} className={`dash-status dash-status--${item.tone}`}>
                <div className='dash-status__info'>
                  <span className='dash-status__label'><span className='dash-status__dot' aria-hidden='true' />{item.status}</span>
                  <span className='dash-status__count vx-num'>{number(item.count)} unidades · {number(item.percentage, 1)}%</span>
                </div>
                <div className='dash-status__bar' role='img' aria-label={`${item.status}: ${number(item.percentage, 1)}% de la flotilla`}><div className='dash-status__progress' style={{ width: `${item.percentage}%` }} /></div>
              </li>)}
            </ul> : <PageState title='Sin vehículos registrados' text='Registra la primera unidad para ver su estado aquí.' action={<Link to='/vehicles/create' className='btn btn-primary'>Añadir vehículo</Link>} />}
          </div>
        </section>
        <section className='card dash-panel' aria-labelledby='dash-actions-title'>
          <div className='card-header'><h2 id='dash-actions-title' className='dash-panel__title'>Acciones rápidas</h2></div>
          <div className='card-body dash-actions'>
            {quickActions.map((action) => { const ActionIcon = action.Icon; return <Link key={action.to} to={action.to} className='dash-action'><span className='dash-action__icon' aria-hidden='true'><ActionIcon /></span><span className='dash-action__text'>{action.label}</span></Link>; })}
          </div>
        </section>
      </div>
      <section className='card dash-panel dash-activity' aria-labelledby='dash-activity-title'>
        <div className='card-header'><h2 id='dash-activity-title' className='dash-panel__title'>Actividad reciente</h2></div>
        <div className='card-body'>
          {activities.length ? <ol className='dash-activity__list'>
            {activities.map((activity) => {
              const Icon = activityIcons[activity.kind] || LuActivity;
              return <li key={activity.id} className={`dash-activity__item dash-activity__item--${activity.kind}`}>
                <span className='dash-activity__icon' aria-hidden='true'><Icon /></span>
                <div className='dash-activity__content'>
                  <div className='dash-activity__header'><span className='dash-activity__type'>{activity.type}</span><time className='dash-activity__time' dateTime={String(activity.date)}>{relativeTime(activity.date)}</time></div>
                  <p className='dash-activity__message'>{activity.message}</p>
                </div>
              </li>;
            })}
          </ol> : <PageState icon={LuActivity} title='Sin actividad reciente' text='Todavía no hay actividad operativa registrada. Las cargas de diesel, mantenimientos y rutas aparecerán aquí.' action={<button type='button' className='btn btn-outline' onClick={() => setReloadKey((key) => key + 1)}>Actualizar</button>} />}
        </div>
      </section>
    </>}
  </div>;
}
