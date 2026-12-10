import { Link, useNavigate } from 'react-router-dom';
import { LuArrowLeft, LuCompass, LuHouse, LuLeaf } from 'react-icons/lu';
import './NotFound.css';

const SUGGESTIONS = [
  { to: '/vehicles', label: 'Vehículos' },
  { to: '/drivers', label: 'Conductores' },
  { to: '/routes', label: 'Rutas' },
  { to: '/analytics', label: 'Análisis' }
];

function NotFound() {
  const navigate = useNavigate();

  const goBack = () => {
    if (window.history.length > 1) navigate(-1);
    else navigate('/');
  };

  return (
    <main className="vx-error-page" id="main-content">
      <div className="vx-error-card">
        <p className="vx-error-brand">
          <span className="vx-error-brand__mark" aria-hidden="true"><LuLeaf /></span>
          Verdemex · Fleet OS
        </p>

        <span className="vx-error-icon" aria-hidden="true"><LuCompass /></span>
        <p className="vx-error-code">Error 404</p>
        <h1>Página no encontrada</h1>
        <p className="vx-error-text">
          La página que buscas no existe o cambió de dirección. Verifica el enlace o vuelve a una sección conocida.
        </p>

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

        <nav className="vx-error-suggestions" aria-labelledby="not-found-suggestions">
          <p id="not-found-suggestions">Sitios frecuentes</p>
          <ul>
            {SUGGESTIONS.map((item) => (
              <li key={item.to}><Link to={item.to}>{item.label}</Link></li>
            ))}
          </ul>
        </nav>
      </div>
    </main>
  );
}

export default NotFound;
