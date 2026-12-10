import { useEffect, useState } from 'react';
import './PageLoader.css';

// Indicador ligero mientras se descarga el código de una página (React.lazy).
// `message` (opcional) muestra un aviso visible, p. ej. "Conectando con el servidor…".
export function PageLoader({ fullScreen = false, message = null }) {
  // La región role=status existe primero y el texto se agrega un instante después,
  // para que los lectores de pantalla sí anuncien "Cargando…".
  const [announce, setAnnounce] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setAnnounce(true), 50);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div
      className={`page-loader${fullScreen ? ' page-loader--full' : ''}`}
      role="status"
      aria-live="polite"
    >
      {message ? (
        <p className="page-loader__message">
          <span className="page-loader__spinner" aria-hidden="true" />
          {announce ? message : ''}
        </p>
      ) : (
        <span className="page-loader__sr">{announce ? 'Cargando…' : ''}</span>
      )}
      <div className="page-loader__skeleton" aria-hidden="true">
        <div className="page-loader__bar page-loader__bar--title" />
        <div className="page-loader__bar page-loader__bar--caption" />
        <div className="page-loader__grid">
          <div className="page-loader__card" />
          <div className="page-loader__card" />
          <div className="page-loader__card" />
        </div>
        <div className="page-loader__panel" />
      </div>
    </div>
  );
}

export default PageLoader;
