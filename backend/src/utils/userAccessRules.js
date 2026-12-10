import { isReservedSuperuserIdentifier, isSuperuser, sanitizePermissions } from '../config/permissions.js';

// Reglas puras (sin BD) para crear/editar usuarios. Devuelven un mensaje en
// español si la operación no está permitida, o null si es válida.

const sameText = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
const toPermissionSet = (user) => new Set(user?.role === 'admin' ? sanitizePermissions(user?.permissions) : []);

/**
 * Formato de email/username y valores reservados de la cuenta principal.
 * `existingUser` es el registro actual al editar (null al crear): un valor que
 * no cambia siempre se acepta, para no bloquear datos históricos.
 */
export const validateIdentityFormat = (payload, existingUser = null) => {
  const emailChanged = !existingUser || !sameText(payload.email, existingUser.email);
  const usernameChanged = !existingUser || !sameText(payload.username, existingUser.username);

  if (emailChanged && !/^[^\s@]+@[^\s@]+$/.test(payload.email)) {
    return 'Ingresa un correo electrónico válido';
  }
  if (usernameChanged && payload.username.includes('@')) {
    return 'El username no puede contener "@"';
  }
  if (usernameChanged && /\s/.test(payload.username)) {
    return 'El username no puede contener espacios';
  }
  if ((emailChanged && isReservedSuperuserIdentifier(payload.email))
    || (usernameChanged && isReservedSuperuserIdentifier(payload.username))) {
    return 'Ese correo o username está reservado para la cuenta principal';
  }
  return null;
};

/**
 * Qué puede hacer un administrador (no superusuario) con users.manage.
 * - Solo otorga o quita permisos que él mismo tiene.
 * - No cambia su propio rol ni sus permisos.
 * - No cambia la contraseña de otro administrador.
 * El superusuario no tiene restricciones aquí.
 */
export const checkUserManagementAuthorization = ({ editor, target = null, payload }) => {
  if (!editor) return 'No autenticado';
  if (isSuperuser(editor)) return null;

  const editorPermissions = toPermissionSet(editor);
  const nextPermissions = new Set(payload.role === 'admin' ? sanitizePermissions(payload.permissions) : []);
  const previousPermissions = toPermissionSet(target);
  const isSelf = Boolean(target) && String(target.id) === String(editor.id);

  if (isSelf) {
    const samePermissions = nextPermissions.size === previousPermissions.size
      && [...nextPermissions].every((permission) => previousPermissions.has(permission));
    if (payload.role !== target.role || !samePermissions) {
      return 'No puedes cambiar tu propio rol ni tus permisos. Pide a otro administrador que lo haga.';
    }
  }

  if (target && !isSelf && target.role === 'admin' && payload.password) {
    return 'Solo la cuenta principal puede cambiar la contraseña de otro administrador.';
  }

  const changed = [
    ...[...nextPermissions].filter((permission) => !previousPermissions.has(permission)),
    ...[...previousPermissions].filter((permission) => !nextPermissions.has(permission))
  ];
  if (changed.some((permission) => !editorPermissions.has(permission))) {
    return 'Solo puedes otorgar o quitar permisos que tú mismo tienes.';
  }

  return null;
};

/**
 * Borrado de usuarios por un administrador que no es la cuenta principal:
 * no puede borrarse a sí mismo ni borrar a un admin con permisos que él no tiene.
 */
export const checkUserDeleteAuthorization = ({ editor, target }) => {
  if (!editor) return 'No autenticado';
  if (String(target?.id) === String(editor.id)) return 'No puedes eliminar tu propia cuenta';
  if (isSuperuser(editor)) return null;
  if (target?.role === 'admin') {
    const editorPermissions = toPermissionSet(editor);
    const hasExtra = [...toPermissionSet(target)].some((permission) => !editorPermissions.has(permission));
    if (hasExtra) return 'No puedes eliminar a un administrador que tiene permisos que tú no tienes.';
  }
  return null;
};

export const ODOO_LINK_FORBIDDEN = 'Solo un administrador con permiso para gestionar el forecast puede vincular cuentas con Odoo o crear vendedores.';
/** Vínculo con Odoo que quedará guardado (solo admin y vendedor lo conservan). */
export const effectiveOdooLink = (payload) => (['admin', 'vendedor'].includes(payload?.role) ? (Number(payload.odooUserId) || null) : null);

/**
 * El vínculo con Odoo da acceso a datos del forecast: ponerlo, cambiarlo o quitarlo (en cualquier cuenta,
 * incluida la propia y la cuenta principal) requiere forecast.manage o ser la cuenta principal.
 * Con users.manage solo se puede editar el resto de la cuenta. Devuelve null o un mensaje.
 */
export const checkOdooLinkAuthorization = ({ editor, target = null, payload }) => {
  if (!editor) return 'No autenticado';
  const next = effectiveOdooLink(payload);
  const previous = Number(target?.odoo_user_id) || null;
  if (next === previous) return null;
  if (isSuperuser(editor) || toPermissionSet(editor).has('forecast.manage')) return null;
  return ODOO_LINK_FORBIDDEN;
};

const canManageForecastLinks = (editor) => isSuperuser(editor) || toPermissionSet(editor).has('forecast.manage');
export const LINKED_ACCOUNT_FORBIDDEN = 'Esta cuenta está vinculada con un vendedor de Odoo: solo un administrador con permiso para gestionar el forecast puede cambiar su contraseña, correo, usuario o tipo de cuenta, o eliminarla.';

/** Campos de acceso que cambian (solo nombres, nunca valores; para la bitácora). */
export const changedAccessFields = (target, payload) => {
  const fields = [];
  if (payload?.password) fields.push('contraseña');
  if (target && !sameText(payload?.email, target.email)) fields.push('correo');
  if (target && !sameText(payload?.username, target.username)) fields.push('usuario');
  if (target && payload?.role && payload.role !== target.role) fields.push('tipo de cuenta');
  return fields;
};

/**
 * F1/F2: una cuenta vinculada con Odoo (antes o después del cambio) da acceso a datos del forecast. Cambiar su
 * contraseña, correo, usuario o quitarle el rol de vendedor requiere forecast.manage o la cuenta principal.
 */
export const checkLinkedAccountAuthorization = ({ editor, target, payload }) => {
  if (!editor) return 'No autenticado';
  if (!target) return null; // al crear, el vínculo ya lo controla checkOdooLinkAuthorization
  // La propia cuenta: ya tiene acceso a sus datos (el rol/permisos propios los protege checkUserManagementAuthorization).
  if (String(target.id) === String(editor.id)) return null;
  const linked = Boolean(Number(target.odoo_user_id)) || Boolean(effectiveOdooLink(payload));
  if (!linked || canManageForecastLinks(editor)) return null;
  const sensitive = changedAccessFields(target, payload).filter((field) => field !== 'tipo de cuenta');
  const leavesSeller = target.role === 'vendedor' && payload?.role !== 'vendedor';
  return sensitive.length || leavesSeller ? LINKED_ACCOUNT_FORBIDDEN : null;
};

/** F2: borrar una cuenta vinculada con Odoo requiere forecast.manage o la cuenta principal. */
export const checkLinkedDeleteAuthorization = ({ editor, target }) => {
  if (!editor) return 'No autenticado';
  if (!Number(target?.odoo_user_id) || canManageForecastLinks(editor)) return null;
  return LINKED_ACCOUNT_FORBIDDEN;
};
