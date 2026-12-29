import { apiRequest } from '../../lib/apiClient';

const FORECAST_ERROR = 'No se pudo completar la operación';
const forecastRequest = (path, options = {}) => apiRequest(path, {
  errorKeys: ['error', 'message'],
  fallbackMessage: FORECAST_ERROR,
  ...options
});

/** Tablero: { year, month, sellerUserId?, week? (lunes YYYY-MM-DD) }. */
export const getForecast = ({ year, month, sellerUserId = '', week = '', from = '', to = '' } = {}) => {
  const params = new URLSearchParams({ year: String(year), month: String(month) });
  if (sellerUserId) params.set('sellerUserId', String(sellerUserId));
  if (week) params.set('week', week);
  if (from) params.set('from', from);
  if (to) params.set('to', to);
  return forecastRequest(`/forecast?${params}`, { cache: 'no-store' });
};
export const getForecastCatalog = () => forecastRequest('/forecast/catalog', { cache: 'no-store' });
/** Guarda en lote las cantidades propias del mes: entries = [{ partnerId, amount }]. */
export const saveForecast = (body) => forecastRequest('/forecast/forecast', { method: 'PUT', body });
/** Guarda en lote el what-if propio de una semana: { weekStart, entries }. */
export const saveWhatIf = (body) => forecastRequest('/forecast/what-if', { method: 'PUT', body });
export const createClientProduct = (body) => forecastRequest('/forecast/client-products', { method: 'POST', body });
export const setClientProductPlant = (id, body) => forecastRequest(`/forecast/client-products/${encodeURIComponent(id)}/plant`, { method: 'PATCH', body });
export const saveProductForecast = (body) => forecastRequest('/forecast/product-forecast', { method: 'PUT', body });
export const saveProductWhatIf = (body) => forecastRequest('/forecast/product-what-if', { method: 'PUT', body });
export const savePlantTarget = ({ method = 'PUT', ...body }) => forecastRequest('/forecast/plant-target', { method, body });
export const setForecastLock = (body) => forecastRequest('/forecast/lock', { method: 'PATCH', body });
export const grantUnlock = (body) => forecastRequest('/forecast/unlocks', { method: 'POST', body });
export const revokeUnlock = (type, id) => forecastRequest(`/forecast/unlocks/${encodeURIComponent(type)}/${encodeURIComponent(id)}/revoke`, { method: 'PATCH' });
