import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LuSearchX, LuUserPlus, LuUsers } from 'react-icons/lu';
import { PageHeader, PageSkeleton, PageState } from '../../components/PageState/PageState';
import { fetchUsers } from './userApi';
import './UsersList.css';

const getRoleColor = (role) => {
  switch (role) {
    case 'admin':
      return '#dc2626';
    case 'conductor':
      return '#2d7a3e';
    case 'vendedor':
      return '#2563eb';
    default:
      return '#6b7280';
  }
};

export default function UsersList() {
  const navigate = useNavigate();
  const [users, setUsers] = useState([]);
  const [filter, setFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const loadUsers = async () => {
      try {
        setLoading(true);
        const data = await fetchUsers();
        setUsers(data);
        setError(null);
      } catch (loadError) {
        setUsers([]);
        setError(loadError.message);
      } finally {
        setLoading(false);
      }
    };

    loadUsers();
  }, []);

  const filteredUsers = useMemo(() => (
    filter === 'all' ? users : users.filter((user) => user.role === filter)
  ), [users, filter]);

  const handleEdit = (userId) => {
    navigate(`/users/${userId}/edit`);
  };

  const handleView = (userId) => {
    navigate(`/users/${userId}/edit`);
  };

  return (
    <div className="users-page">
      <PageHeader
        eyebrow="Administración"
        title="Gestión de usuarios"
        caption="Administra cuentas internas, vendedores y conductores."
        actions={(
          <Link to="/users/create" className="btn btn-primary">
            <LuUserPlus aria-hidden="true" />
            Nuevo usuario
          </Link>
        )}
      />

      <div className="card mb-3">
        <div className="card-body">
          <div className="users-toolbar">
            <div className="user-filter">
              <label htmlFor="users-filter-role">Rol</label>
              <select
                id="users-filter-role"
                value={filter}
                onChange={(event) => setFilter(event.target.value)}
              >
                <option value="all">Todos</option>
                <option value="admin">Admin</option>
                <option value="conductor">Conductor</option>
                <option value="vendedor">Vendedor</option>
              </select>
            </div>

            <div className="users-toolbar-copy">
              <p className="results-copy vx-num" aria-live="polite">
                {filteredUsers.length} usuario{filteredUsers.length === 1 ? '' : 's'} visible{filteredUsers.length === 1 ? '' : 's'}
              </p>
              <p className="toolbar-hint">Selecciona una fila o usa Editar para abrir el usuario.</p>
            </div>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-body">
          {loading ? (
            <PageSkeleton tiles={0} panels={0} rows={5} label="Cargando usuarios…" />
          ) : error ? (
            <PageState
              variant="error"
              title="No pudimos cargar los usuarios"
              text={error}
              action={<button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>Reintentar</button>}
            />
          ) : filteredUsers.length > 0 ? (
            <div className="table-scroll" tabIndex={0} role="region" aria-label="Tabla de usuarios">
              <table className="user-table vx-card-table">
                <thead>
                  <tr>
                    <th scope="col">Nombre</th>
                    <th scope="col">Username</th>
                    <th scope="col">Correo</th>
                    <th scope="col">Rol</th>
                    <th scope="col">Perfil vinculado</th>
                    <th scope="col">Fecha de registro</th>
                    <th scope="col">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredUsers.map((user) => (
                    <tr
                      key={user.id}
                      className="user-row"
                      onClick={() => handleEdit(user.id)}
                    >
                      <td className="vx-card-table__lead">
                        <div className="user-name">{user.name || `${user.firstName} ${user.lastName}`}</div>
                        <div className="user-muted">
                          {user.role === 'admin' && user.odooUserId ? 'Admin · también vendedor' : (user.driverName || `ID: ${user.id}`)}
                        </div>
                      </td>
                      <td data-label="Username">@{user.username}</td>
                      <td data-label="Correo">{user.email}</td>
                      <td data-label="Rol">
                        <span className="role-badge" style={{ backgroundColor: getRoleColor(user.role) }}>
                          {user.role}
                        </span>
                      </td>
                      <td data-label="Perfil vinculado">{user.odooUserId ? <span className="role-badge" style={{ backgroundColor: user.role === 'admin' ? '#7c3aed' : '#2563eb' }}>{user.role === 'admin' ? 'Admin · vendedor' : `Odoo #${user.odooUserId}`}</span> : (user.driverName || 'Sin asignar')}</td>
                      <td data-label="Registro" className="vx-num">{new Date(user.createdAt).toLocaleDateString('es-MX')}</td>
                      <td className="vx-card-table__actions">
                        <div className="user-actions">
                          <button
                            type="button"
                            className="btn btn-outline"
                            aria-label={`Ver a ${user.name || user.username}`}
                            onClick={(event) => {
                              event.stopPropagation();
                              handleView(user.id);
                            }}
                          >
                            Ver
                          </button>
                          <button
                            type="button"
                            className="btn btn-primary"
                            aria-label={`Editar a ${user.name || user.username}`}
                            onClick={(event) => {
                              event.stopPropagation();
                              handleEdit(user.id);
                            }}
                          >
                            Editar
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <PageState
              icon={users.length === 0 ? LuUsers : LuSearchX}
              title={users.length === 0 ? 'Aún no hay usuarios' : 'Sin coincidencias'}
              text={users.length === 0 ? 'Crea la primera cuenta para dar acceso al sistema.' : 'No se encontraron usuarios con el filtro actual.'}
              action={users.length === 0 ? (
                <Link to="/users/create" className="btn btn-primary">Crear el primero</Link>
              ) : (
                <button type="button" className="btn btn-outline" onClick={() => setFilter('all')}>Ver todos</button>
              )}
            />
          )}
        </div>
      </div>
    </div>
  );
}
