import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { fetchDrivers } from '../Drivers/driverApi';
import { fetchUserById, updateUser } from './userApi';
import './UserForm.css';
import { PermissionSelector } from './permissions.js';
import { getForecastCatalog } from '../Forecast/forecastApi';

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
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [isProtectedAdmin, setIsProtectedAdmin] = useState(false);
  const selectableOdooSellers = odooSellers.filter((seller) => !seller.hasAccount || String(seller.accountUserId) === String(id));
  const pendingOdooSellers = odooSellers.filter((seller) => !seller.hasAccount);

  useEffect(() => {
    const loadData = async () => {
      try {
        setLoading(true);
        const [user, driverOptions, catalog] = await Promise.all([
          fetchUserById(id),
          fetchDrivers(), getForecastCatalog()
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
        setOdooSellers(catalog.odooSellers || []);
        setIsProtectedAdmin(Boolean(user.isSuperuser));
      } catch (loadError) {
        setError(loadError.message);
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, [id]);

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
    return <div className="user-form"><p>Cargando usuario...</p></div>;
  }

  return (
    <div className="user-form">
      <div className="form-header">
        <div>
          <h1>Editar Usuario</h1>
          <p className="subtitle">Modifica la informacion de acceso</p>
        </div>
        <Link to="/users" className="btn btn-secondary">
          Volver
        </Link>
      </div>

      <form onSubmit={handleSubmit} className="form-content">
        {error ? <div className="alert alert-danger">{error}</div> : null}

        <section className="form-section">
          <h3>Informacion Personal</h3>
          <div className="form-row">
            <div className="form-group">
              <label>Nombre *</label>
              <input type="text" name="firstName" value={formData.firstName} onChange={handleChange} disabled={isProtectedAdmin} required />
            </div>
            <div className="form-group">
              <label>Apellido *</label>
              <input type="text" name="lastName" value={formData.lastName} onChange={handleChange} disabled={isProtectedAdmin} required />
            </div>
          </div>
          <div className="form-row">
            <div className="form-group">
              <label>Correo *</label>
              <input type="email" name="email" value={formData.email} onChange={handleChange} disabled={isProtectedAdmin} required />
            </div>
            <div className="form-group">
              <label>Username *</label>
              <input type="text" name="username" value={formData.username} onChange={handleChange} disabled={isProtectedAdmin} required />
            </div>
          </div>
        </section>

        {formData.role === 'admin' && !isProtectedAdmin ? <PermissionSelector value={formData.permissions} onChange={(permissions) => setFormData((current) => ({ ...current, permissions }))} /> : null}

        <section className="form-section">
          <h3>Configuracion de Acceso</h3>
          <div className="form-row">
            <div className="form-group">
              <label>Tipo de usuario *</label>
              <select name="role" value={formData.role} onChange={handleChange} disabled={isProtectedAdmin} required>
                <option value="conductor">Conductor</option>
                <option value="vendedor">Vendedor</option>
                <option value="admin">Admin</option>
              </select>
            </div>
            <div className="form-group">
              <label>Conductor asignado</label>
              <select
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
            <div className="odoo-seller-grid edit-seller-grid">
              {formData.role === 'admin' ? <button type="button" className={`odoo-seller-card admin-only-card ${!formData.odooUserId ? 'selected' : ''}`} onClick={() => selectOdooSeller('')}><div className="seller-card-heading"><strong>Sólo administrador</strong><em>Sin cartera</em></div><span>Mantiene sus permisos administrativos, pero no captura clientes propios.</span><small>{!formData.odooUserId ? 'Opción seleccionada' : 'Seleccionar esta opción'}</small></button> : null}
              {selectableOdooSellers.map((seller) => {
                const selected = String(formData.odooUserId) === String(seller.id);
                return <button type="button" key={seller.id} className={`odoo-seller-card ${selected ? 'selected' : ''}`} onClick={() => selectOdooSeller(seller.id)}><div className="seller-card-heading"><strong>{seller.name}</strong>{seller.isOdooAdmin ? <em>Administrador en Odoo</em> : null}</div><span>{seller.login || 'Sin correo registrado en Odoo'}</span><small>{selected ? (formData.role === 'admin' ? 'Admin · también vendedor' : 'Vendedor vinculado') : 'Seleccionar y vincular'}</small></button>;
              })}
            </div>
            {formData.role === 'vendedor' && !formData.odooUserId ? <div className="link-required-message">Selecciona una tarjeta para poder guardar esta cuenta de vendedor.</div> : null}
            <input type="hidden" name="odooUserId" value={formData.odooUserId} required={formData.role === 'vendedor'} />
          </> : null}
        </section>

        <section className="form-section">
          <h3>Cambiar Contrasena</h3>
          <div className="form-row">
            <div className="form-group">
              <label>Nueva contrasena</label>
              <input type="password" name="password" value={formData.password} onChange={handleChange} minLength="6" disabled={isProtectedAdmin} />
            </div>
          </div>
        </section>

        <div className="form-actions">
          <button type="button" onClick={() => navigate('/users')} className="btn btn-secondary">
            Cancelar
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving || (formData.role === 'vendedor' && !formData.odooUserId)}>
            {saving ? 'Guardando...' : 'Guardar Cambios'}
          </button>
        </div>
      </form>
    </div>
  );
}
