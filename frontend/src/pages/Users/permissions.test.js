import { describe, expect, it } from 'vitest';
import { ALL_PERMISSIONS, PERMISSION_GROUPS } from './permissions';
import { PERMISSIONS as BACKEND_PERMISSIONS } from '../../../../backend/src/config/permissions.js';

describe('PERMISSION_GROUPS', () => {
  it('cada permiso tiene clave y etiqueta en español', () => {
    PERMISSION_GROUPS.forEach((group) => {
      expect(group.title).toBeTruthy();
      group.items.forEach(([key, label]) => {
        expect(key).toMatch(/^[a-z]+\.[a-z]+$/);
        expect(label.trim()).not.toBe('');
      });
    });
  });

  it('ALL_PERMISSIONS no repite claves', () => {
    expect(new Set(ALL_PERMISSIONS).size).toBe(ALL_PERMISSIONS.length);
  });

  it('coincide con la lista de permisos del backend', () => {
    expect([...ALL_PERMISSIONS].sort()).toEqual([...BACKEND_PERMISSIONS].sort());
  });
});

describe('canManageOdooLink (H2)', () => {
  it('solo la cuenta principal o forecast.manage pueden vincular con Odoo', async () => {
    const { canManageOdooLink } = await import('./permissions');
    expect(canManageOdooLink({ isSuperuser: true, permissions: 'all' })).toBe(true);
    expect(canManageOdooLink({ role: 'admin', permissions: ['users.manage', 'forecast.manage'] })).toBe(true);
    expect(canManageOdooLink({ role: 'admin', permissions: ['users.manage', 'forecast.view'] })).toBe(false);
    expect(canManageOdooLink({ role: 'vendedor', permissions: ['forecast.manage'] })).toBe(false);
    expect(canManageOdooLink(null)).toBe(false);
  });
});
