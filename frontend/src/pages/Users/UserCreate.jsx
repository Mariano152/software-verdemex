import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { fetchDrivers } from '../Drivers/driverApi';
import { createUser } from './userApi';
import './UserForm.css';
import { PermissionSelector } from './permissions.js';
import { getForecastCatalog } from '../Forecast/forecastApi';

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
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const pendingOdooSellers = odooSellers.filter((seller) => !seller.hasAccount);

  useEffect(() => {
    const loadDrivers = async () => {
      try {
        const [data, catalog] = await Promise.all([fetchDrivers(), getForecastCatalog()]);
        setDrivers(data); setOdooSellers(catalog.odooSellers || []);
      } catch {
        setDrivers([]);
      }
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
      setError('Las contrasenas no coinciden');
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
      <div className="form-header">
        <div>
          <h1>Crear Nuevo Usuario</h1>
          <p className="subtitle">Registra una cuenta admin, vendedor o conductor</p>
        </div>
        <Link to="/users" className="btn btn-secondary">
          Volver
        </Link>
      </div>

      <form onSubmit={handleSubmit} className="form-content">
        {error ? <div className="alert alert-danger">{error}</div> : null}

        <section className="form-section">
          <h3>1. Tipo de usuario</h3>
          <p className="form-help">Primero selecciona qué tipo de cuenta vas a crear.</p>
          <div className="user-type-grid">
            {[['vendedor', 'Vendedor', 'Se vincula obligatoriamente con un vendedor existente en Odoo.'], ['admin', 'Administrador', 'Puede consultar y administrar los módulos autorizados.'], ['conductor', 'Conductor', 'Se vincula con un conductor del sistema.']].map(([value, title, description]) => <button key={value} type="button" className={`user-type-card ${formData.role === value ? 'selected' : ''}`} onClick={() => handleChange({ target: { name: 'role', value } })}><strong>{title}</strong><span>{description}</span></button>)}
          </div>

          {['vendedor', 'admin'].includes(formData.role) ? <div className="odoo-link-step">
            <div className="seller-account-status"><div><strong>2. {formData.role === 'admin' ? '¿Este administrador también vende?' : 'Elige el vendedor que vas a vincular'}</strong><span>{pendingOdooSellers.length} pendientes</span></div><p>{formData.role === 'admin' ? 'Si también es responsable de clientes, selecciónalo en Odoo. Mantendrá toda la vista de administrador y además capturará su forecast.' : 'Esta cuenta quedará ligada al ID del vendedor en Odoo. No se puede escribir un vendedor manualmente.'}</p></div>
            {formData.role === 'admin' && formData.odooUserId ? <button type="button" className="unlink-odoo" onClick={() => setFormData((current) => ({ ...current, odooUserId: '' }))}>Quitar responsabilidad de vendedor</button> : null}
            {pendingOdooSellers.length ? <div className="odoo-seller-grid">{pendingOdooSellers.map((seller) => <button type="button" key={seller.id} className={`odoo-seller-card ${String(formData.odooUserId) === String(seller.id) ? 'selected' : ''}`} onClick={() => selectOdooSeller(seller)}><div className="seller-card-heading"><strong>{seller.name}</strong>{seller.isOdooAdmin ? <em>Administrador en Odoo</em> : null}</div><span>{seller.login || 'Sin correo en Odoo'}</span><small>{String(formData.odooUserId) === String(seller.id) ? (formData.role === 'admin' ? 'Admin · también vendedor' : 'Vinculado a esta nueva cuenta') : 'Seleccionar y vincular'}</small></button>)}</div> : <div className="seller-account-status"><p>Todos los vendedores activos de Odoo ya tienen cuenta. Si falta alguien, primero debes crearlo como vendedor en Odoo.</p></div>}
            <input type="hidden" name="odooUserId" value={formData.odooUserId} required={formData.role === 'vendedor'} />
          </div> : null}

          {formData.role === 'conductor' ? <div className="form-row conductor-link"><div className="form-group"><label>Conductor asignado *</label><select name="driverId" value={formData.driverId} onChange={handleChange} required><option value="">Selecciona un conductor</option>{drivers.map((driver) => <option key={driver.id} value={driver.id}>{driver.nombre}</option>)}</select></div></div> : null}
        </section>

        {formData.role ? <>
        <section className="form-section">
          <h3>Informacion Personal</h3>
          <div className="form-row">
            <div className="form-group">
              <label>Nombre *</label>
              <input type="text" name="firstName" value={formData.firstName} onChange={handleChange} required />
            </div>
            <div className="form-group">
              <label>Apellido *</label>
              <input type="text" name="lastName" value={formData.lastName} onChange={handleChange} required />
            </div>
          </div>
          <div className="form-row">
            <div className="form-group">
              <label>Correo *</label>
              <input type="email" name="email" value={formData.email} onChange={handleChange} required />
            </div>
            <div className="form-group">
              <label>Username *</label>
              <input type="text" name="username" value={formData.username} onChange={handleChange} required />
            </div>
          </div>
        </section>

        {formData.role === 'admin' ? <PermissionSelector value={formData.permissions} onChange={(permissions) => setFormData((current) => ({ ...current, permissions }))} /> : null}

        <section className="form-section">
          <h3>Contrasena</h3>
          <div className="form-row">
            <div className="form-group">
              <label>Contrasena *</label>
              <input type="password" name="password" value={formData.password} onChange={handleChange} minLength="6" required />
            </div>
            <div className="form-group">
              <label>Confirmar contrasena *</label>
              <input type="password" name="confirmPassword" value={formData.confirmPassword} onChange={handleChange} minLength="6" required />
            </div>
          </div>
        </section>
        </> : null}

        <div className="form-actions">
          <button type="button" onClick={() => navigate('/users')} className="btn btn-secondary">
            Cancelar
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving || !formData.role || (formData.role === 'vendedor' && !formData.odooUserId)}>
            {saving ? 'Guardando...' : 'Crear Usuario'}
          </button>
        </div>
      </form>
    </div>
  );
}
