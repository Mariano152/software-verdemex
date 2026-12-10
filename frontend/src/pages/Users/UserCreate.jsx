import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LuArrowLeft } from 'react-icons/lu';
import { PageHeader } from '../../components/PageState/PageState';
import { fetchDrivers } from '../Drivers/driverApi';
import { createUser, fetchOdooSellers } from './userApi';
import './UserForm.css';
import { PermissionSelector } from './PermissionSelector.jsx';
import { useAuth } from '../../hooks/useAuth';
import { ODOO_LINK_LOCKED_HELP, canManageOdooLink } from './permissions';

const EMPTY_FORM = {
  firstName: '',
  lastName: '',
  email: '',
  username: '',
  role: '',
  driverId: '',
  odooUserId: '',
  password: '',
  confirmPassword: '',
  permissions: []
};

export default function UserCreate() {
  const navigate = useNavigate();
  const [formData, setFormData] = useState(EMPTY_FORM);
  const [drivers, setDrivers] = useState([]);
  const [odooSellers, setOdooSellers] = useState([]);
  const { user: currentUser } = useAuth();
  // Crear vendedores o vincular con Odoo da acceso al forecast: requiere forecast.manage.
  const canLink = canManageOdooLink(currentUser);
  const [odooError, setOdooError] = useState('');
  const [error, setError] = useState('');
  const errorRef = useRef(null);

  // Lleva el foco al mensaje de error para que se vea (también en móvil) y lo lean los lectores de pantalla.
  useEffect(() => {
    if (!error || !errorRef.current) return;
    errorRef.current.focus({ preventScroll: true });
    errorRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [error]);
  const [saving, setSaving] = useState(false);
  const pendingOdooSellers = odooSellers.filter((seller) => !seller.hasAccount);

  useEffect(() => {
    const loadDrivers = async () => {
      // Conductores y vendedores de Odoo se cargan por separado: si Odoo falla, el resto del formulario sigue funcionando.
      const [driversResult, sellersResult] = await Promise.allSettled([fetchDrivers(), fetchOdooSellers()]);
      setDrivers(driversResult.status === 'fulfilled' ? driversResult.value : []);
      if (sellersResult.status === 'fulfilled') { setOdooSellers(sellersResult.value); setOdooError(''); }
      else setOdooError(sellersResult.reason?.message || 'No pudimos consultar los vendedores de Odoo.');
    };

    loadDrivers();
  }, []);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setFormData((current) => ({
      ...current,
      [name]: value,
      ...(name === 'role' && value !== 'conductor' ? { driverId: '' } : {}),
      ...(name === 'role' && !['vendedor', 'admin'].includes(value) ? { odooUserId: '' } : {})
    }));
  };

  const selectOdooSeller = (seller) => {
    const nameParts = String(seller.name || '').trim().split(/\s+/);
    const firstName = nameParts.shift() || '';
    const lastName = nameParts.join(' ') || 'Vendedor';
    const login = String(seller.login || '').trim().toLowerCase();
    setFormData((current) => ({
      ...current,
      odooUserId: String(seller.id),
      firstName,
      lastName,
      email: login.includes('@') ? login : current.email,
      username: login ? login.split('@')[0].replace(/[^a-z0-9._-]/g, '') : current.username
    }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');

    if (formData.password !== formData.confirmPassword) {
      setError('Las contraseñas no coinciden');
      return;
    }

    try {
      setSaving(true);
      await createUser({
        firstName: formData.firstName,
        lastName: formData.lastName,
        email: formData.email,
        username: formData.username,
        role: formData.role,
        driverId: formData.role === 'conductor' ? formData.driverId : null,
        odooUserId: ['vendedor', 'admin'].includes(formData.role) ? (formData.odooUserId || null) : null,
        password: formData.password,
        permissions: formData.role === 'admin' ? formData.permissions : []
      });
      navigate('/users');
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="user-form">
      <PageHeader
        eyebrow="Administración"
        title="Crear nuevo usuario"
        caption="Registra una cuenta admin, vendedor o conductor."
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
          <h2 className="form-section-title">1. Tipo de usuario</h2>
          <p className="form-help">Primero selecciona qué tipo de cuenta vas a crear.</p>
          <div className="user-type-grid">
            {[['vendedor', 'Vendedor', 'Se vincula obligatoriamente con un vendedor existente en Odoo.'], ['admin', 'Administrador', 'Puede consultar y administrar los módulos autorizados.'], ['conductor', 'Conductor', 'Se vincula con un conductor del sistema.']].map(([value, title, description]) => <button key={value} type="button" className={`user-type-card ${formData.role === value ? 'selected' : ''}`} aria-pressed={formData.role === value} disabled={value === 'vendedor' && !canLink} aria-describedby={value === 'vendedor' && !canLink ? 'user-create-link-help' : undefined} onClick={() => handleChange({ target: { name: 'role', value } })}><strong>{title}</strong><span>{description}</span></button>)}
          </div>
          {!canLink ? <p id="user-create-link-help" className="form-help">{ODOO_LINK_LOCKED_HELP} Por eso no puedes crear vendedores ni vincular administradores con Odoo.</p> : null}

          {canLink && ['vendedor', 'admin'].includes(formData.role) ? <div className="odoo-link-step">
            <div className="seller-account-status"><div><strong>2. {formData.role === 'admin' ? '¿Este administrador también vende?' : 'Elige el vendedor que vas a vincular'}</strong><span>{pendingOdooSellers.length} pendientes</span></div><p>{formData.role === 'admin' ? 'Si también es responsable de clientes, selecciónalo en Odoo. Mantendrá toda la vista de administrador y además capturará su forecast.' : 'Esta cuenta quedará ligada al ID del vendedor en Odoo. No se puede escribir un vendedor manualmente.'}</p></div>
            {formData.role === 'admin' && formData.odooUserId ? <button type="button" className="unlink-odoo" onClick={() => setFormData((current) => ({ ...current, odooUserId: '' }))}>Quitar responsabilidad de vendedor</button> : null}
            {odooError ? <div className="link-required-message" role="alert">{odooError} Recarga la página para intentarlo de nuevo.</div> : pendingOdooSellers.length ? <div className="odoo-seller-grid">{pendingOdooSellers.map((seller) => <button type="button" key={seller.id} className={`odoo-seller-card ${String(formData.odooUserId) === String(seller.id) ? 'selected' : ''}`} aria-pressed={String(formData.odooUserId) === String(seller.id)} onClick={() => selectOdooSeller(seller)}><div className="seller-card-heading"><strong>{seller.name}</strong>{seller.isOdooAdmin ? <em>Administrador en Odoo</em> : null}</div><span>{seller.login || 'Sin correo en Odoo'}</span><small>{String(formData.odooUserId) === String(seller.id) ? (formData.role === 'admin' ? 'Admin · también vendedor' : 'Vinculado a esta nueva cuenta') : 'Seleccionar y vincular'}</small></button>)}</div> : <div className="seller-account-status"><p>Todos los vendedores activos de Odoo ya tienen cuenta. Si falta alguien, primero debes crearlo como vendedor en Odoo.</p></div>}
            <input type="hidden" name="odooUserId" value={formData.odooUserId} required={formData.role === 'vendedor'} />
          </div> : null}

          {formData.role === 'conductor' ? <div className="form-row conductor-link"><div className="form-group"><label htmlFor="user-create-driver">Conductor asignado *</label><select id="user-create-driver" name="driverId" value={formData.driverId} onChange={handleChange} required><option value="">Selecciona un conductor</option>{drivers.map((driver) => <option key={driver.id} value={driver.id}>{driver.nombre}</option>)}</select></div></div> : null}
        </section>

        {formData.role ? <>
        <section className="form-section">
          <h2 className="form-section-title">Información personal</h2>
          <div className="form-row">
            <div className="form-group">
              <label htmlFor="user-create-first-name">Nombre *</label>
              <input id="user-create-first-name" type="text" name="firstName" value={formData.firstName} onChange={handleChange} required />
            </div>
            <div className="form-group">
              <label htmlFor="user-create-last-name">Apellido *</label>
              <input id="user-create-last-name" type="text" name="lastName" value={formData.lastName} onChange={handleChange} required />
            </div>
          </div>
          <div className="form-row">
            <div className="form-group">
              <label htmlFor="user-create-email">Correo *</label>
              <input id="user-create-email" type="email" name="email" value={formData.email} onChange={handleChange} required />
            </div>
            <div className="form-group">
              <label htmlFor="user-create-username">Nombre de usuario *</label>
              <input id="user-create-username" type="text" name="username" value={formData.username} onChange={handleChange} autoComplete="off" aria-describedby="user-create-username-hint" required />
              <small id="user-create-username-hint" className="field-hint">Sin espacios ni "@".</small>
            </div>
          </div>
        </section>

        {formData.role === 'admin' ? <PermissionSelector value={formData.permissions} onChange={(permissions) => setFormData((current) => ({ ...current, permissions }))} /> : null}

        <section className="form-section">
          <h2 className="form-section-title">Contraseña</h2>
          <div className="form-row">
            <div className="form-group">
              <label htmlFor="user-create-password">Contraseña *</label>
              <input id="user-create-password" type="password" name="password" value={formData.password} onChange={handleChange} minLength="8" autoComplete="new-password" aria-describedby="user-create-password-hint" required />
              <small id="user-create-password-hint" className="field-hint">Mínimo 8 caracteres.</small>
            </div>
            <div className="form-group">
              <label htmlFor="user-create-password-confirm">Confirmar contraseña *</label>
              <input id="user-create-password-confirm" type="password" name="confirmPassword" value={formData.confirmPassword} onChange={handleChange} minLength="8" autoComplete="new-password" required />
            </div>
          </div>
        </section>
        </> : null}

        <div className="form-actions">
          <button type="button" onClick={() => navigate('/users')} className="btn btn-outline">
            Cancelar
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving || !formData.role || (formData.role === 'vendedor' && !formData.odooUserId)}>
            {saving ? 'Guardando…' : 'Crear usuario'}
          </button>
        </div>
      </form>
    </div>
  );
}
