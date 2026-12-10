import { apiRequest } from '../../lib/apiClient';

export const fetchRoutes = async () => {
  const data = await apiRequest('/routes', { fallbackMessage: 'Error al obtener rutas' });
  return data.routes || [];
};

export const fetchRouteById = (routeId) => (
  apiRequest(`/routes/${routeId}`, { fallbackMessage: 'Error al obtener ruta' })
);

export const createRoute = async (payload) => {
  const data = await apiRequest('/routes', {
    method: 'POST',
    body: payload,
    fallbackMessage: 'Error al crear ruta'
  });
  return data.route;
};

export const updateRoute = async (routeId, payload) => {
  const data = await apiRequest(`/routes/${routeId}`, {
    method: 'PUT',
    body: payload,
    fallbackMessage: 'Error al actualizar ruta'
  });
  return data.route;
};

export const deleteRoute = async (routeId) => {
  await apiRequest(`/routes/${routeId}`, {
    method: 'DELETE',
    fallbackMessage: 'Error al eliminar ruta'
  });
};

export const fetchRouteDependencies = async () => {
  const [vehiclesData, driversData] = await Promise.all([
    apiRequest('/vehicles', { fallbackMessage: 'Error al obtener vehiculos' }),
    apiRequest('/drivers', { fallbackMessage: 'Error al obtener conductores' })
  ]);

  return {
    vehicles: vehiclesData.vehicles || [],
    drivers: driversData.drivers || []
  };
};
