import { apiRequest } from '../../lib/apiClient';

// El backend de conductores responde errores en 'message'.
const driverRequest = (path, options = {}) => apiRequest(path, { errorKeys: ['message'], ...options });

const buildPayloadFormData = (payload, files = []) => {
  const formData = new FormData();
  Object.entries(payload).forEach(([key, value]) => {
    formData.append(key, value ?? '');
  });
  files.forEach((file) => formData.append('documento', file));
  return formData;
};

const buildDriverFormData = (payload = {}) => {
  const formData = new FormData();

  Object.entries(payload).forEach(([key, value]) => {
    if (key === 'imagen') {
      if (value instanceof File) {
        formData.append(key, value);
      }
      return;
    }

    if (value === undefined || value === null) {
      formData.append(key, '');
      return;
    }

    if (key !== 'imagenPreview') {
      formData.append(key, value);
    }
  });

  return formData;
};

export const fetchDrivers = async () => {
  const data = await driverRequest('/drivers', {
    fallbackMessage: 'Error al obtener conductores'
  });
  return data.drivers || [];
};

export const fetchDriverById = async (driverId) => {
  return driverRequest(`/drivers/${driverId}`, {
    fallbackMessage: 'Error al obtener conductor'
  });
};

export const createDriver = async (payload) => {
  const data = await driverRequest('/drivers', {
    method: 'POST',
    body: buildDriverFormData(payload),
    fallbackMessage: 'Error al crear conductor'
  });
  return data.driver;
};

export const updateDriver = async (driverId, payload) => {
  const data = await driverRequest(`/drivers/${driverId}`, {
    method: 'PUT',
    body: buildDriverFormData(payload),
    fallbackMessage: 'Error al actualizar conductor'
  });
  return data.driver;
};

export const createEmergencyContact = async (driverId, payload) => {
  const data = await driverRequest(`/drivers/${driverId}/emergency-contacts`, {
    method: 'POST',
    body: payload,
    fallbackMessage: 'Error al crear contacto de emergencia'
  });
  return data.contact;
};

export const updateEmergencyContact = async (driverId, contactId, payload) => {
  const data = await driverRequest(`/drivers/${driverId}/emergency-contacts/${contactId}`, {
    method: 'PUT',
    body: payload,
    fallbackMessage: 'Error al actualizar contacto de emergencia'
  });
  return data.contact;
};

export const deleteEmergencyContact = async (driverId, contactId) => {
  await driverRequest(`/drivers/${driverId}/emergency-contacts/${contactId}`, {
    method: 'DELETE',
    fallbackMessage: 'Error al eliminar contacto de emergencia'
  });
};

export const createDriverDocument = async (driverId, payload, files = []) => {
  const data = await driverRequest(`/drivers/${driverId}/documents`, {
    method: 'POST',
    body: buildPayloadFormData(payload, files),
    fallbackMessage: 'Error al crear documento'
  });
  return data.document;
};

export const updateDriverDocument = async (driverId, documentId, payload, files = []) => {
  const data = await driverRequest(`/drivers/${driverId}/documents/${documentId}`, {
    method: 'PUT',
    body: buildPayloadFormData(payload, files),
    fallbackMessage: 'Error al actualizar documento'
  });
  return data.document;
};

export const deleteDriverDocument = async (driverId, documentId) => {
  await driverRequest(`/drivers/${driverId}/documents/${documentId}`, {
    method: 'DELETE',
    fallbackMessage: 'Error al eliminar documento'
  });
};

export const createDriverHistory = async (driverId, payload, files = []) => {
  const data = await driverRequest(`/drivers/${driverId}/history`, {
    method: 'POST',
    body: buildPayloadFormData(payload, files),
    fallbackMessage: 'Error al crear historial'
  });
  return data.history;
};

export const updateDriverHistory = async (driverId, historyId, payload, files = []) => {
  const data = await driverRequest(`/drivers/${driverId}/history/${historyId}`, {
    method: 'PUT',
    body: buildPayloadFormData(payload, files),
    fallbackMessage: 'Error al actualizar historial'
  });
  return data.history;
};

export const deleteDriverHistory = async (driverId, historyId) => {
  await driverRequest(`/drivers/${driverId}/history/${historyId}`, {
    method: 'DELETE',
    fallbackMessage: 'Error al eliminar historial'
  });
};

export const createDriverRating = async (driverId, payload, files = []) => {
  const data = await driverRequest(`/drivers/${driverId}/ratings`, {
    method: 'POST',
    body: buildPayloadFormData(payload, files),
    fallbackMessage: 'Error al crear rating'
  });
  return data.rating;
};

export const updateDriverRating = async (driverId, ratingId, payload, files = []) => {
  const data = await driverRequest(`/drivers/${driverId}/ratings/${ratingId}`, {
    method: 'PUT',
    body: buildPayloadFormData(payload, files),
    fallbackMessage: 'Error al actualizar rating'
  });
  return data.rating;
};

export const deleteDriverRating = async (driverId, ratingId) => {
  await driverRequest(`/drivers/${driverId}/ratings/${ratingId}`, {
    method: 'DELETE',
    fallbackMessage: 'Error al eliminar rating'
  });
};
