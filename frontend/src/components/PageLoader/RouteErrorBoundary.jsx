import { Component } from 'react';
import './RouteErrorBoundary.css';

// Detecta el fallo al descargar el código de una página (p. ej. tras un nuevo
// despliegue los archivos anteriores ya no existen) y ofrece recargar en lugar
// de dejar la pantalla en blanco.
const CHUNK_ERROR_PATTERN = /dynamically imported module|Importing a module script failed|error loading dynamically imported module|ChunkLoadError|Loading chunk|Unable to preload CSS/i;

const isChunkLoadError = (error) => Boolean(error) && (
  error.name === 'ChunkLoadError' || CHUNK_ERROR_PATTERN.test(String(error.message || error))
);

export class RouteErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null, resetKey: props.resetKey };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  // Al navegar a otra ruta se limpia el error para intentar de nuevo.
  static getDerivedStateFromProps(props, state) {
    if (props.resetKey !== state.resetKey) {
      return { error: null, resetKey: props.resetKey };
    }
    return null;
  }

  componentDidCatch(error, info) {
    if (import.meta.env.DEV) console.error('Error al mostrar la página:', error, info);
  }

  handleReload = () => {
    window.location.reload();
  };

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;

    const chunkError = isChunkLoadError(error);

    return (
      <div className="route-error" role="alert">
        <h1 className="route-error__title">
          {chunkError ? 'Actualización disponible' : 'No se pudo mostrar esta página'}
        </h1>
        <p className="route-error__text">
          {chunkError
            ? 'La aplicación se actualizó. Recarga para continuar con la versión más reciente.'
            : 'Ocurrió un problema inesperado. Recarga la página e inténtalo de nuevo.'}
        </p>
        <button type="button" className="btn btn-primary route-error__action" onClick={this.handleReload}>
          {chunkError ? 'Hay una nueva versión. Recargar' : 'Recargar'}
        </button>
      </div>
    );
  }
}

export default RouteErrorBoundary;
