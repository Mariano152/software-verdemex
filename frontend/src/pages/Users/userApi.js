import { apiRequest } from '../../lib/apiClient';

export const fetchUsers = async () => {
  const data = await apiRequest('/users', { fallbackMessage: 'Error al obtener usuarios' });
  return data.users || [];
};

export const fetchUserById = async (userId) => {
  const data = await apiRequest(`/users/${userId}`, { fallbackMessage: 'Error al obtener usuario' });
  return data.user;
};

export const createUser = async (payload) => {
  const data = await apiRequest('/users', {
    method: 'POST',
    body: payload,
    fallbackMessage: 'Error al crear usuario'
  });
  return data.user;
};

export const updateUser = async (userId, payload) => {
  const data = await apiRequest(`/users/${userId}`, {
    method: 'PUT',
    body: payload,
    fallbackMessage: 'Error al actualizar usuario'
  });
  return data.user;
};

/** Vendedores activos de Odoo con su cuenta vinculada (si la tienen). Solo users.manage. */
export const fetchOdooSellers = async () => {
  const data = await apiRequest('/users/odoo-sellers', { fallbackMessage: 'No pudimos consultar los vendedores de Odoo.' });
  return data.odooSellers || [];
};
