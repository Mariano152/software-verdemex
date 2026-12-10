import { Suspense } from 'react';
import { BrowserRouter as Router, useLocation, useRoutes } from 'react-router-dom';
import { AuthProvider } from './context/AuthProvider';
import { ConfirmDialogProvider } from './context/ConfirmDialogProvider';
import { PageLoader } from './components/PageLoader/PageLoader';
import { RouteErrorBoundary } from './components/PageLoader/RouteErrorBoundary';
import { routes } from './router/routes';
import './App.css';

// Respaldo para las páginas públicas cargadas bajo demanda (404, sin autorización).
// Las páginas protegidas tienen su propio Suspense dentro del Layout.
function AppRoutes() {
  const location = useLocation();
  const element = useRoutes(routes);

  return (
    <RouteErrorBoundary resetKey={location.pathname}>
      <Suspense fallback={<PageLoader fullScreen />}>{element}</Suspense>
    </RouteErrorBoundary>
  );
}

function App() {
  return (
    <AuthProvider>
      <ConfirmDialogProvider>
        <Router>
          <AppRoutes />
        </Router>
      </ConfirmDialogProvider>
    </AuthProvider>
  );
}

export default App;
