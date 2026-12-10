export const PERMISSION_GROUPS = [
  { title: 'Dashboards y reportes', items: [['dashboard.view', 'Ver dashboard principal'], ['analytics.view', 'Ver análisis y reportes'], ['sales.view', 'Ver dashboard de facturación Odoo']] },
  { title: 'Forecast comercial', items: [['forecast.view', 'Ver y capturar Forecast'], ['forecast.manage', 'Administrar aperturas y cierres del Forecast']] },
  { title: 'Vehículos', items: [['vehicles.view', 'Consultar vehículos'], ['vehicles.create', 'Crear vehículos'], ['vehicles.edit', 'Editar información general'], ['vehicles.delete', 'Eliminar vehículos'], ['vehicles.parameters', 'Modificar parámetros operativos'], ['vehicles.maintenance', 'Gestionar mantenimiento y seguridad'], ['vehicles.photos', 'Gestionar fotografías'], ['vehicles.documents', 'Gestionar documentos']] },
  { title: 'Diesel e inventario', items: [['gasoline.view', 'Consultar cargas de diesel'], ['gasoline.manage', 'Crear, editar y eliminar cargas'], ['inventory.view', 'Consultar inventario'], ['inventory.manage', 'Modificar inventario y pipas']] },
  { title: 'Conductores', items: [['drivers.view', 'Consultar conductores'], ['drivers.manage', 'Crear y editar conductores'], ['drivers.rate', 'Calificar conductores']] },
  { title: 'Rutas', items: [['routes.view', 'Consultar rutas'], ['routes.manage', 'Crear, editar y eliminar rutas']] },
  { title: 'Administración', items: [['notifications.view', 'Ver notificaciones y bitácora de movimientos'], ['users.manage', 'Administrar otros usuarios']] }
];
export const ALL_PERMISSIONS = PERMISSION_GROUPS.flatMap((group) => group.items.map(([key]) => key));

/** Poner o cambiar el vínculo con Odoo da acceso al forecast: solo la cuenta principal o quien tenga forecast.manage. */
export const canManageOdooLink = (user) => Boolean(user?.isSuperuser || user?.permissions === 'all'
  || (user?.role === 'admin' && Array.isArray(user.permissions) && user.permissions.includes('forecast.manage')));
export const ODOO_LINK_LOCKED_HELP = 'Solo un administrador con el permiso «Administrar aperturas y cierres del Forecast» puede cambiar el vínculo con Odoo.';
export const LINKED_ACCESS_LOCKED_HELP = 'solo un administrador con el permiso «Administrar aperturas y cierres del Forecast» puede cambiar su contraseña, correo o usuario.';
