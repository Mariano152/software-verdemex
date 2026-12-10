// Valores de EMAIL que identifican la cuenta principal (superusuario).
// Solo se compara la columna email; el username no otorga privilegios.
// 'adminverdemex.local' se conserva por compatibilidad con una variante histórica del correo.
export const SUPERUSER_IDENTIFIERS = ['adminverdemex.local', 'admin@verdemex.local'];

export const isReservedSuperuserIdentifier = (value) =>
  SUPERUSER_IDENTIFIERS.includes(String(value || '').trim().toLowerCase());

export const PERMISSIONS = [
  'dashboard.view', 'analytics.view', 'sales.view', 'forecast.view', 'forecast.manage',
  'vehicles.view', 'vehicles.create', 'vehicles.edit', 'vehicles.delete',
  'vehicles.parameters', 'vehicles.maintenance', 'vehicles.photos', 'vehicles.documents',
  'gasoline.view', 'gasoline.manage', 'inventory.view', 'inventory.manage',
  'drivers.view', 'drivers.manage', 'drivers.rate',
  'routes.view', 'routes.manage', 'notifications.view', 'users.manage'
];

export const isSuperuser = (user) => isReservedSuperuserIdentifier(user?.email);

export const sanitizePermissions = (permissions) => {
  const selected = new Set(Array.isArray(permissions) ? permissions.filter((permission) => PERMISSIONS.includes(permission)) : []);
  const dependencies = {
    'vehicles.create': 'vehicles.view', 'vehicles.edit': 'vehicles.view', 'vehicles.delete': 'vehicles.view',
    'vehicles.parameters': 'vehicles.view', 'vehicles.maintenance': 'vehicles.view', 'vehicles.photos': 'vehicles.view', 'vehicles.documents': 'vehicles.view',
    'gasoline.manage': 'gasoline.view', 'inventory.manage': 'inventory.view',
    'drivers.manage': 'drivers.view', 'drivers.rate': 'drivers.view', 'routes.manage': 'routes.view',
    'forecast.manage': 'forecast.view'
  };
  selected.forEach((permission) => { if (dependencies[permission]) selected.add(dependencies[permission]); });
  return [...selected];
};
