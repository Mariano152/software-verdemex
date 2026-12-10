import { Suspense } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import Layout from '../Layout/Layout';
import { PageLoader } from '../PageLoader/PageLoader';
import { RouteErrorBoundary } from '../PageLoader/RouteErrorBoundary';

// allowIf(user): excepción opcional al permiso (p. ej. un admin vinculado a Odoo entra a Forecast a capturar lo suyo).
export function ProtectedRoute({ element, allowedRoles = null, requiredPermission = null, permissionRoles = null, allowIf = null }) {
  const { isAuthenticated, loadingAuth, authStatusMessage, user } = useAuth();
  const location = useLocation();

  if (loadingAuth) {
    return <PageLoader fullScreen message={authStatusMessage} />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  if (Array.isArray(allowedRoles) && allowedRoles.length > 0 && !allowedRoles.includes(user?.role)) {
    return <Navigate to="/unauthorized" replace />;
  }

  const requiredPermissions = Array.isArray(requiredPermission) ? requiredPermission : [requiredPermission].filter(Boolean);
  const permissionApplies = !Array.isArray(permissionRoles) || permissionRoles.includes(user?.role);
  if (permissionApplies && !allowIf?.(user) && requiredPermissions.length && user?.permissions !== 'all' && !requiredPermissions.some((permission) => user?.permissions?.includes(permission))) {
    return <Navigate to="/unauthorized" replace />;
  }

  // El menú lateral se mantiene visible mientras se descarga el código de la página.
  return (
    <Layout>
      <RouteErrorBoundary resetKey={location.pathname}>
        <Suspense fallback={<PageLoader />}>{element}</Suspense>
      </RouteErrorBoundary>
    </Layout>
  );
}
