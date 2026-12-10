import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { LuArrowLeft } from 'react-icons/lu';
import { PageHeader, PageSkeleton } from '../../components/PageState/PageState';
import { fetchDrivers } from '../Drivers/driverApi';
import { fetchOdooSellers, fetchUserById, updateUser } from './userApi';
import './UserForm.css';
import { PermissionSelector } from './PermissionSelector.jsx';
import { useAuth } from '../../hooks/useAuth';
import { LINKED_ACCESS_LOCKED_HELP, ODOO_LINK_LOCKED_HELP, canManageOdooLink } from './permissions';

const EMPTY_FORM = {
  firstName: '',
  lastName: '',
  email: '',
  username: '',
  role: 'conductor',
  driverId: '',
  odooUserId: '',
  password: '',
  permissions: []
};

export default function UserEdit() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [formData, setFormData] = useState(EMPTY_FORM);
  const [drivers, setDrivers] = useState([]);
  const [odooSellers, setOdooSellers] = useState([]);
  const [odooError, setOdooError] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const errorRef = useRef(null);

  // Lleva el foco al mensaje de error para que se vea (también en móvil) y lo lean los lectores de pantalla.
  useEffect(() => {
    if (!error || !errorRef.current) return;
    errorRef.current.focus({ preventScroll: true });
    errorRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [error]);
  const [saving, setSaving] = useState(false);
  const [isProtectedAdmin, setIsProtectedAdmin] = useState(false);
  const [originalRole, setOriginalRole] = useState('');
  const [originalOdooId, setOriginalOdooId] = useState('');
  const { user: currentUser } = useAuth();
  const selectableOdooSellers = odooSellers.filter((seller) => !seller.hasAccount || String(seller.accountUserId) === String(id));
  const pendingOdooSellers = odooSellers.filter((seller) => !seller.hasAccount);

  useEffect(() => {
    const loadData = async () => {
      try {
        setLoading(true);
        // Si Odoo falla, se puede editar el resto de la cuenta; el vínculo muestra el aviso.
        const [user, driverOptions, sellersResult] = await Promise.all([
          fetchUserById(id),
          fetchDrivers(),
          fetchOdooSellers().then((list) => ({ list }), (odooLoadError) => ({ list: [], error: odooLoadError.message }))
        ]);

        setFormData({
          firstName: user.firstName || '',
          lastName: user.lastName || '',
          email: user.email || '',
          username: user.username || '',
          role: user.role || 'conductor',
          driverId: user.driverId || '',
          odooUserId: user.odooUserId || '',
          password: '',
          permissions: Array.isArray(user.permissions) ? user.permissions : []
        });
        setDrivers(driverOptions);
        setOdooSellers(sellersResult.list);
        setOdooError(sellersResult.error || '');
        setIsProtectedAdmin(Boolean(user.isSuperuser));
        setOriginalRole(user.role || '');
        setOriginalOdooId(user.odooUserId ? String(user.odooUserId) : '');
      } catch (loadError) {
        setError(loadError.message);
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, [id]);

  // El backend rechaza que un admin (que no sea la cuenta principal) cambie la contraseña de otro admin.
  const isEditingSelf = currentUser?.id !== undefined && String(currentUser.id) === String(id);
  // Sin forecast.manage el vínculo con Odoo es de solo lectura (y no se puede cambiar el rol de una cuenta vinculada).
  const linkLocked = !canManageOdooLink(currentUser);
  const linkedSeller = odooSellers.find((seller) => String(seller.id) === String(formData.odooUserId));
  const passwordLockedForEditor = originalRole === 'admin' && !currentUser?.isSuperuser && !isEditingSelf;
  // F1: en cuentas vinculadas con Odoo, contraseña, correo y usuario solo los cambia quien tiene forecast.manage.
  const accessLocked = linkLocked && !isEditingSelf && Boolean(originalOdooId || formData.odooUserId);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setFormData((current) => ({
      ...current,
      [name]: value,
      ...(name === 'role' && value !== 'conductor' ? { driverId: '' } : {}),
      ...(name === 'role' && !['vendedor', 'admin'].includes(value) ? { odooUserId: '' } : {})
    }));
  };

  const selectOdooSeller = (sellerId) => {
    setFormData((current) => ({ ...current, odooUserId: sellerId ? String(sellerId) : '' }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');

    try {
      setSaving(true);
      await updateUser(id, {
        firstName: formData.firstName,
        lastName: formData.lastName,
        email: formData.email,
        username: formData.username,
        role: formData.role,
        driverId: formData.role === 'conductor' ? formData.driverId : null,
        odooUserId: ['vendedor', 'admin'].includes(formData.role) ? (formData.odooUserId || null) : null,
        password: formData.password || undefined,
        permissions: formData.role === 'admin' ? formData.permissions : []
      });
      navigate('/users');
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="user-form"><PageSkeleton tiles={0} panels={2} rows={2} label="Cargando usuario…" /></div>;
  }

  return (
    <div className="user-form">
      <PageHeader
        eyebrow="Administración"
        title="Editar usuario"
        caption="Modifica la información de acceso."
        actions={(
          <Link to="/users" className="btn btn-outline">
            <LuArrowLeft aria-hidden="true" />
            Volver
          </Link>
        )}
      />

      <form onSubmit={handleSubmit} className="form-content">
        {error ? <div ref={errorRef} className="alert alert-danger" role="alert" tabIndex={-1}>{error}</div> : null}

        <section className="form-section">
          <h2 className="form-section-title">Información personal</h2>
          <div className="form-row">
            <div className="form-group">
              <label htmlFor="user-edit-first-name">Nombre *</label>
              <input id="user-edit-first-name" type="text" name="firstName" value={formData.firstName} onChange={handleChange} disabled={isProtectedAdmin} required />
            </div>
            <div className="form-group">
              <label htmlFor="user-edit-last-name">Apellido *</label>
              <input id="user-edit-last-name" type="text" name="lastName" value={formData.lastName} onChange={handleChange} disabled={isProtectedAdmin} required />
            </div>
          </div>
          <div className="form-row">
            <div className="form-group">
              <label htmlFor="user-edit-email">Correo *</label>
              <input id="user-edit-email" type="email" name="email" value={formData.email} onChange={handleChange} disabled={isProtectedAdmin || accessLocked} aria-describedby={accessLocked ? 'user-edit-access-help' : undefined} required />
            </div>
            <div className="form-group">
              <label htmlFor="user-edit-username">Nombre de usuario *</label>
              <input id="user-edit-username" type="text" name="username" value={formData.username} onChange={handleChange} disabled={isProtectedAdmin || accessLocked} aria-describedby={accessLocked ? 'user-edit-access-help' : undefined} required />
            </div>
          </div>
          {accessLocked ? <p id="user-edit-access-help" className="form-help">Cuenta vinculada con Odoo: {LINKED_ACCESS_LOCKED_HELP}</p> : null}
        </section>

        {formData.role === 'admin' && !isProtectedAdmin ? <PermissionSelector value={formData.permissions} onChange={(permissions) => setFormData((current) => ({ ...current, permissions }))} /> : null}

        <section className="form-section">
          <h2 className="form-section-title">Configuración de acceso</h2>
          <div className="form-row">
            <div className="form-group">
              <label htmlFor="user-edit-role">Tipo de usuario *</label>
              <select id="user-edit-role" name="role" value={formData.role} onChange={handleChange} disabled={isProtectedAdmin || (linkLocked && Boolean(originalOdooId))} aria-describedby={linkLocked && originalOdooId ? 'user-edit-link-help' : undefined} required>
                <option value="conductor">Conductor</option>
                <option value="vendedor" disabled={linkLocked && !originalOdooId}>Vendedor</option>
                <option value="admin">Admin</option>
              </select>
            </div>
            <div className="form-group">
              <label htmlFor="user-edit-driver">Conductor asignado</label>
              <select
                id="user-edit-driver"
                name="driverId"
                value={formData.driverId}
                onChange={handleChange}
                disabled={formData.role !== 'conductor'}
                required={formData.role === 'conductor'}
              >
                <option value="">Selecciona un conductor</option>
                {drivers.map((driver) => (
                  <option key={driver.id} value={driver.id}>{driver.nombre}</option>
                ))}
              </select>
            </div>
          </div>
          {['vendedor', 'admin'].includes(formData.role) ? <>
            <div className="seller-account-status"><div><strong>{formData.role === 'admin' ? 'Responsabilidad comercial del administrador' : 'Vendedores todavía sin cuenta'}</strong><span>{pendingOdooSellers.length} pendientes</span></div><p>{formData.role === 'admin' ? 'Opcional: vincúlalo con Odoo si también debe llenar forecast y what-if de sus clientes.' : 'La cuenta debe estar vinculada con un vendedor activo de Odoo.'}</p></div>
            {linkLocked ? <div className="seller-account-status odoo-link-readonly">
              <p><strong>Vínculo con Odoo:</strong> {formData.odooUserId ? (linkedSeller?.name || `Vendedor #${formData.odooUserId}`) : 'Sin vínculo'}</p>
              <p id="user-edit-link-help" className="form-help">{ODOO_LINK_LOCKED_HELP}</p>
            </div> : <>
            {odooError ? <div className="link-required-message" role="alert">{odooError} El vínculo actual se conserva si no lo cambias.</div> : null}
            <div className="odoo-seller-grid edit-seller-grid">
              {formData.role === 'admin' ? <button type="button" className={`odoo-seller-card admin-only-card ${!formData.odooUserId ? 'selected' : ''}`} aria-pressed={!formData.odooUserId} onClick={() => selectOdooSeller('')}><div className="seller-card-heading"><strong>Sólo administrador</strong><em>Sin cartera</em></div><span>Mantiene sus permisos administrativos, pero no captura clientes propios.</span><small>{!formData.odooUserId ? 'Opción seleccionada' : 'Seleccionar esta opción'}</small></button> : null}
              {selectableOdooSellers.map((seller) => {
                const selected = String(formData.odooUserId) === String(seller.id);
                return <button type="button" key={seller.id} className={`odoo-seller-card ${selected ? 'selected' : ''}`} aria-pressed={selected} onClick={() => selectOdooSeller(seller.id)}><div className="seller-card-heading"><strong>{seller.name}</strong>{seller.isOdooAdmin ? <em>Administrador en Odoo</em> : null}</div><span>{seller.login || 'Sin correo registrado en Odoo'}</span><small>{selected ? (formData.role === 'admin' ? 'Admin · también vendedor' : 'Vendedor vinculado') : 'Seleccionar y vincular'}</small></button>;
              })}
            </div>
            {formData.role === 'vendedor' && !formData.odooUserId ? <div className="link-required-message">Selecciona una tarjeta para poder guardar esta cuenta de vendedor.</div> : null}
            </>}
            <input type="hidden" name="odooUserId" value={formData.odooUserId} required={formData.role === 'vendedor'} />
          </> : null}
        </section>

        <section className="form-section">
          <h2 className="form-section-title">Cambiar contraseña</h2>
          <div className="form-row">
            <div className="form-group">
              <label htmlFor="user-edit-password">Nueva contraseña</label>
              <input id="user-edit-password" type="password" name="password" value={formData.password} onChange={handleChange} minLength="8" autoComplete="new-password" aria-describedby="user-edit-password-hint" disabled={isProtectedAdmin || passwordLockedForEditor || accessLocked} />
              <small id="user-edit-password-hint" className="field-hint">{accessLocked ? LINKED_ACCESS_LOCKED_HELP : passwordLockedForEditor ? 'Solo la cuenta principal puede cambiar la contraseña de otro administrador.' : 'Mínimo 8 caracteres. Déjala vacía para conservar la actual.'}</small>
            </div>
          </div>
        </section>

        <div className="form-actions">
          <button type="button" onClick={() => navigate('/users')} className="btn btn-outline">
            Cancelar
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving || (formData.role === 'vendedor' && !formData.odooUserId)}>
            {saving ? 'Guardando…' : 'Guardar cambios'}
          </button>
        </div>
      </form>
    </div>
  );
}
