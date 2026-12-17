import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  LuBell,
  LuChartLine,
  LuCylinder,
  LuFuel,
  LuIdCard,
  LuArrowDown,
  LuArrowUp,
  LuCheck,
  LuGripVertical,
  LuKeyRound,
  LuLayoutDashboard,
  LuLeaf,
  LuLogOut,
  LuMenu,
  LuPanelLeftClose,
  LuPanelLeftOpen,
  LuPencil,
  LuReceipt,
  LuRoute,
  LuStar,
  LuTrendingUp,
  LuTruck,
  LuUserRound,
  LuUsers,
  LuWrench,
  LuX
} from 'react-icons/lu';
import { useAuth } from '../../hooks/useAuth';
import useDialogA11y from '../../hooks/useDialogA11y';
import ChangePasswordModal from './ChangePasswordModal';
import './Layout.css';

const SECTION_METADATA = [
  { match: '/gasoline', section: 'Diesel', caption: 'Bitácora global de cargas, kilometrajes y documentos' },
  { match: '/inventory', section: 'Inventario', caption: 'Control de pipas, capacidad máxima y recargas de combustible' },
  { match: '/maintenance', section: 'Mantenimiento', caption: 'Bitácora global de servicios y próximos cambios de aceite' },
  { match: '/vehicles', section: 'Vehículos', caption: 'Gestión de flotilla, documentos y operación diaria' },
  { match: '/drivers', section: 'Conductores', caption: 'Control de perfiles, desempeño y asignaciones' },
  { match: '/calificar', section: 'Calificar', caption: 'Seguimiento semanal de ratings para todos los conductores' },
  { match: '/routes', section: 'Rutas', caption: 'Planeación operativa, asignaciones y entregas programadas' },
  { match: '/analytics', section: 'Analytics', caption: 'Indicadores y visibilidad del negocio' },
  { match: '/sales', section: 'Dashboard ventas', caption: 'Facturas de clientes y cobranza sincronizadas desde Odoo' },
  { match: '/forecast', section: 'Forecast ventas', caption: 'Metas mensuales y compromisos semanales del equipo comercial' },
  { match: '/users', section: 'Usuarios', caption: 'Administración de accesos y perfiles internos' },
  { match: '/notifications', section: 'Notificaciones', caption: 'Trazabilidad completa de movimientos del sistema' },
  { match: '/profile', section: 'Perfil', caption: 'Información de cuenta y preferencias' },
  { match: '/dashboard', section: 'Dashboard', caption: 'Resumen ejecutivo del sistema' }
];

const ADMIN_MENU_ITEMS = [
  { path: '/dashboard', label: 'Dashboard', icon: LuLayoutDashboard },
  { path: '/gasoline', label: 'Diesel', icon: LuFuel },
  { path: '/inventory', label: 'Inventario', icon: LuCylinder },
  { path: '/maintenance', label: 'Mantenimiento', icon: LuWrench },
  { path: '/vehicles', label: 'Vehículos', icon: LuTruck },
  { path: '/drivers', label: 'Conductores', icon: LuIdCard },
  { path: '/calificar', label: 'Calificar', icon: LuStar },
  { path: '/routes', label: 'Rutas', icon: LuRoute },
  { path: '/analytics', label: 'Analytics', icon: LuChartLine },
  { path: '/sales', label: 'Dashboard ventas', icon: LuReceipt },
  { path: '/users', label: 'Usuarios', icon: LuUsers },
  { path: '/notifications', label: 'Notificaciones', icon: LuBell },
  { path: '/forecast', label: 'Forecast ventas', icon: LuTrendingUp }
];

const DRIVER_MENU_ITEMS = [
  { path: '/profile', label: 'Mi portal', icon: LuUserRound }
];

const SELLER_MENU_ITEMS = [
  { path: '/forecast', label: 'Mi forecast', icon: LuTrendingUp }
];

const MENU_PERMISSIONS = {
  '/dashboard': 'dashboard.view', '/gasoline': 'gasoline.view', '/inventory': 'inventory.view',
  '/maintenance': 'vehicles.maintenance', '/vehicles': 'vehicles.view', '/drivers': 'drivers.view',
  '/calificar': 'drivers.rate', '/routes': 'routes.view', '/analytics': 'analytics.view', '/sales': 'sales.view', '/users': 'users.manage',
  '/notifications': 'notifications.view', '/forecast': 'forecast.view'
};

// Por debajo de 1024px el menú lateral es un panel deslizable (drawer); a partir de ahí, barra lateral colapsable.
const DESKTOP_QUERY = '(min-width: 1024px)';

function subscribeDesktop(callback) {
  const media = window.matchMedia(DESKTOP_QUERY);
  media.addEventListener('change', callback);
  return () => media.removeEventListener('change', callback);
}

const getDesktopSnapshot = () => window.matchMedia(DESKTOP_QUERY).matches;
const getDesktopServerSnapshot = () => true;

export default function Layout({ children }) {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  // Ruta en la que se abrió el drawer: al navegar a otra ruta el drawer queda cerrado sin efectos extra.
  const [drawerPath, setDrawerPath] = useState(null);
  const [editingMenu, setEditingMenu] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [draggedPath, setDraggedPath] = useState(null);
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const isDesktop = useSyncExternalStore(subscribeDesktop, getDesktopSnapshot, getDesktopServerSnapshot);
  const sidebarRef = useRef(null);
  const menuButtonRef = useRef(null);
  const backdropRef = useRef(null);

  // Cualquier cambio de ruta (clic, Atrás/Adelante o navegación programática) descarta el drawer,
  // para que no vuelva a abrirse solo al regresar a la ruta donde se abrió.
  if (drawerPath !== null && drawerPath !== location.pathname) {
    setDrawerPath(null);
  }

  const drawerOpen = !isDesktop && drawerPath === location.pathname;
  // En el drawer siempre se muestran las etiquetas; el modo colapsado es solo de escritorio.
  const showLabels = !isDesktop || sidebarOpen;

  const closeDrawer = useCallback(() => setDrawerPath(null), []);

  // Al pasar a escritorio (p. ej. girar una tableta) el drawer se descarta para que no reaparezca después.
  useEffect(() => {
    const media = window.matchMedia(DESKTOP_QUERY);
    const handleChange = (event) => {
      if (event.matches) closeDrawer();
    };
    media.addEventListener('change', handleChange);
    return () => media.removeEventListener('change', handleChange);
  }, [closeDrawer]);

  // Drawer móvil: mismo comportamiento que un diálogo modal (foco atrapado, Esc, foco devuelto al botón de menú).
  useDialogA11y({
    isOpen: drawerOpen,
    onClose: closeDrawer,
    dialogRef: sidebarRef,
    overlayRef: backdropRef,
    returnFocusRef: menuButtonRef,
    getInitialFocus: () => sidebarRef.current?.querySelector('.nav-item[aria-current="page"]')
  });

  const handleLogout = () => {
    closeDrawer();
    logout();
    navigate('/');
  };

  const availableMenuItems = (user?.role === 'conductor' ? DRIVER_MENU_ITEMS : user?.role === 'vendedor' ? SELLER_MENU_ITEMS : ADMIN_MENU_ITEMS)
    .filter((item) => (item.path === '/forecast' && (user?.role === 'vendedor' || user?.odooUserId)) || !MENU_PERMISSIONS[item.path] || user?.permissions === 'all' || user?.permissions?.includes(MENU_PERMISSIONS[item.path]));
  const menuStorageKey = `verdemex:menu-order:${user?.id || 'anonymous'}`;
  const [menuOrder, setMenuOrder] = useState(() => {
    try { return JSON.parse(localStorage.getItem(`verdemex:menu-order:${user?.id || 'anonymous'}`)) || []; } catch { return []; }
  });
  useEffect(() => {
    try { setMenuOrder(JSON.parse(localStorage.getItem(menuStorageKey)) || []); } catch { setMenuOrder([]); }
  }, [menuStorageKey]);
  const menuItems = [...availableMenuItems].sort((a, b) => {
    const ai = menuOrder.indexOf(a.path); const bi = menuOrder.indexOf(b.path);
    return (ai < 0 ? Number.MAX_SAFE_INTEGER : ai) - (bi < 0 ? Number.MAX_SAFE_INTEGER : bi);
  });
  const saveMenuOrder = (items) => {
    const order = items.map((item) => item.path);
    setMenuOrder(order); localStorage.setItem(menuStorageKey, JSON.stringify(order));
  };
  const moveMenuItem = (path, offset) => {
    const from = menuItems.findIndex((item) => item.path === path); const to = from + offset;
    if (from < 0 || to < 0 || to >= menuItems.length) return;
    const next = [...menuItems]; const [item] = next.splice(from, 1); next.splice(to, 0, item); saveMenuOrder(next);
  };
  const dropMenuItem = (targetPath) => {
    if (!draggedPath || draggedPath === targetPath) return;
    const next = [...menuItems]; const from = next.findIndex((item) => item.path === draggedPath); const to = next.findIndex((item) => item.path === targetPath);
    const [item] = next.splice(from, 1); next.splice(to, 0, item); saveMenuOrder(next); setDraggedPath(null);
  };

  const currentSection = SECTION_METADATA.find(({ match }) => location.pathname.startsWith(match)) || {
    section: 'Panel',
    caption: 'Administración operativa de Verdemex'
  };

  const resolvedSection = user?.role === 'conductor' && currentSection.section === 'Perfil'
    ? {
        section: 'Mi Portal',
        caption: 'Consulta tus ratings, avisos y seguimiento personal'
      }
    : currentSection;

  const displayName = user?.name?.trim() || 'Admin';
  const displayRole = user?.role?.trim() || 'Administrador';
  const displayAvatar = user?.avatar || displayName.charAt(0).toUpperCase();

  return (
    <div className={`layout ${drawerOpen ? 'drawer-open' : ''}`}>
      <a className="skip-link" href="#main-content">Saltar al contenido</a>

      <aside
        id="app-sidebar"
        ref={sidebarRef}
        className={`sidebar ${sidebarOpen ? 'open' : 'closed'}`}
        aria-label="Menú principal"
        inert={!isDesktop && !drawerOpen}
      >
        <div className="sidebar-header">
          <div className="logo">
            <span className="logo-icon" aria-hidden="true"><LuLeaf /></span>
            {showLabels && (
              <div className="logo-copy">
                <span className="logo-text">Verdemex</span>
                <span className="logo-subtext">Fleet OS</span>
              </div>
            )}
          </div>
          {isDesktop ? (
            <button
              type="button"
              className="toggle-sidebar"
              onClick={() => setSidebarOpen(!sidebarOpen)}
              aria-label={sidebarOpen ? 'Colapsar menú lateral' : 'Expandir menú lateral'}
              aria-expanded={sidebarOpen}
            >
              {sidebarOpen ? <LuPanelLeftClose aria-hidden="true" /> : <LuPanelLeftOpen aria-hidden="true" />}
            </button>
          ) : (
            <button type="button" className="toggle-sidebar" onClick={closeDrawer} aria-label="Cerrar menú">
              <LuX aria-hidden="true" />
            </button>
          )}
        </div>

        <nav className={`sidebar-nav ${editingMenu ? 'is-editing' : ''}`} aria-label={editingMenu ? 'Ordenar menú' : undefined}>
          {menuItems.map((item, index) => {
            const isActive = location.pathname === item.path || location.pathname.startsWith(`${item.path}/`);
            const Icon = item.icon;

            return (
              <div key={item.path} className={`nav-sort-row ${draggedPath === item.path ? 'is-dragging' : ''}`} draggable={editingMenu}
                onDragStart={() => setDraggedPath(item.path)} onDragEnd={() => setDraggedPath(null)} onDragOver={(event) => editingMenu && event.preventDefault()} onDrop={() => dropMenuItem(item.path)}>
              {editingMenu && showLabels ? <span className='nav-drag' aria-hidden='true'><LuGripVertical /></span> : null}
              <Link
                to={item.path}
                className={`nav-item ${isActive ? 'active' : ''}`}
                title={!showLabels ? item.label : undefined}
                aria-label={!showLabels ? item.label : undefined}
                aria-current={isActive ? 'page' : undefined}
                onClick={(event) => { if (editingMenu) event.preventDefault(); else closeDrawer(); }}
              >
                <span className="nav-icon" aria-hidden="true"><Icon /></span>
                {showLabels && <span className="nav-label">{item.label}</span>}
              </Link>
              {editingMenu && showLabels ? <span className='nav-order-actions'><button type='button' onClick={() => moveMenuItem(item.path, -1)} disabled={index === 0} aria-label={`Subir ${item.label}`}><LuArrowUp /></button><button type='button' onClick={() => moveMenuItem(item.path, 1)} disabled={index === menuItems.length - 1} aria-label={`Bajar ${item.label}`}><LuArrowDown /></button></span> : null}
              </div>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <div className="user-info">
            <div className="user-avatar">{displayAvatar}</div>
            {showLabels && (
              <div className="user-details">
                <p className="user-name">{displayName}</p>
                <p className="user-role">{displayRole}</p>
              </div>
            )}
          </div>
          <div className='sidebar-account-actions'>
          <button type='button' className='sidebar-action-btn' onClick={() => setEditingMenu((value) => !value)} aria-pressed={editingMenu} aria-label={showLabels ? undefined : (editingMenu ? 'Terminar de ordenar' : 'Editar menú')}>
            {editingMenu ? <LuCheck aria-hidden='true' /> : <LuPencil aria-hidden='true' />}{showLabels && <span>{editingMenu ? 'Listo' : 'Editar menú'}</span>}
          </button>
          <button type='button' className='sidebar-action-btn' onClick={() => setPasswordOpen(true)} aria-label={showLabels ? undefined : 'Cambiar contraseña'}>
            <LuKeyRound aria-hidden='true' />{showLabels && <span>Cambiar contraseña</span>}
          </button>
          <button type="button" className="sidebar-logout-btn" onClick={handleLogout} aria-label={showLabels ? undefined : 'Cerrar sesión'}>
            <LuLogOut aria-hidden="true" />
            {showLabels && <span>Salir</span>}
          </button>
          </div>
        </div>
      </aside>
      <ChangePasswordModal open={passwordOpen} onClose={() => setPasswordOpen(false)} />

      {drawerOpen && <div ref={backdropRef} className="sidebar-backdrop" aria-hidden="true" />}

      <div className="main-content">
        <header className="header">
          <button
            ref={menuButtonRef}
            type="button"
            className="menu-toggle"
            onClick={() => setDrawerPath(location.pathname)}
            aria-label="Abrir menú"
            aria-expanded={drawerOpen}
            aria-controls="app-sidebar"
          >
            <LuMenu aria-hidden="true" />
          </button>
          <div className="header-left">
            <span className="header-eyebrow">Sistema Verdemex</span>
            {/* No es encabezado: el <h1> lo pone cada página; aquí solo se indica la sección actual. */}
            <p className="header-title">{resolvedSection.section}</p>
            <p className="header-caption">{resolvedSection.caption}</p>
          </div>
          <div className="header-right">
            <div className="header-welcome">
              <span className="welcome-label">Bienvenido,</span>
              <strong className="welcome-name">{displayName}</strong>
            </div>
            {isDesktop && !sidebarOpen && (
              <button type="button" className="sidebar-logout-btn compact" onClick={handleLogout}>
                <LuLogOut aria-hidden="true" />
                <span>Salir</span>
              </button>
            )}
          </div>
        </header>

        <main id="main-content" className="page-content" tabIndex={-1}>
          {children}
        </main>
      </div>
    </div>
  );
}
