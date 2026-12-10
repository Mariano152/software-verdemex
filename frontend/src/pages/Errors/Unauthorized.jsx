import { Link, useNavigate } from 'react-router-dom';
import { LuArrowLeft, LuHouse, LuLeaf, LuLock } from 'react-icons/lu';
import './NotFound.css';
import './Unauthorized.css';

function Unauthorized() {
  const navigate = useNavigate();

  const goBack = () => {
    if (window.history.length > 1) navigate(-1);
    else navigate('/');
  };

  return (
    <main className="vx-error-page vx-error-page--locked" id="main-content">
      <div className="vx-error-card">
        <p className="vx-error-brand">
          <span className="vx-error-brand__mark" aria-hidden="true"><LuLeaf /></span>
          Verdemex · Fleet OS
        </p>

        <span className="vx-error-icon" aria-hidden="true"><LuLock /></span>
        <p className="vx-error-code">Error 403</p>
        <h1>Acceso denegado</h1>
        <p className="vx-error-text">No tienes permiso para acceder a esta sección.</p>

        <div className="vx-error-actions">
          <Link to="/" className="btn btn-primary">
            <LuHouse aria-hidden="true" />
            Volver al inicio
          </Link>
          <button type="button" className="btn btn-outline" onClick={goBack}>
            <LuArrowLeft aria-hidden="true" />
            Atrás
          </button>
        </div>

        <div className="vx-error-details">
          <p><strong>Motivo común:</strong> tu rol de usuario no tiene permisos para esta sección.</p>
          <p><strong>Solución:</strong> solicita a un administrador que te otorgue el acceso. Si crees que es un error, contacta al administrador del sistema.</p>
        </div>
      </div>
    </main>
  );
}

export default Unauthorized;
