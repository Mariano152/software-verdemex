import { lazy } from 'react';
import { Navigate } from 'react-router-dom';
import { ProtectedRoute } from '../components/ProtectedRoute/ProtectedRoute';
// Login es la primera pantalla: se carga de inmediato. Las demás páginas se descargan bajo demanda.
import Login from '../components/Login/Login';
const Dashboard = lazy(() => import('../pages/Dashboard/Dashboard'));
const GasolineDashboard = lazy(() => import('../pages/Gasoline/GasolineDashboard'));
const InventoryDashboard = lazy(() => import('../pages/Inventory/InventoryDashboard'));
const MaintenanceDashboard = lazy(() => import('../pages/Maintenance/MaintenanceDashboard'));

const VehiclesList = lazy(() => import('../pages/Vehicles/VehiclesList'));
const VehicleCreate = lazy(() => import('../pages/Vehicles/VehicleCreate'));
const VehicleEdit = lazy(() => import('../pages/Vehicles/VehicleEdit'));
const VehicleDetail = lazy(() => import('../pages/Vehicles/VehicleDetail'));
const VehicleFile = lazy(() => import('../pages/Vehicles/VehicleFile'));
const VehicleEventCreate = lazy(() => import('../pages/Vehicles/VehicleEventCreate'));
const VehicleStatusHistory = lazy(() => import('../pages/Vehicles/VehicleStatusHistory'));
const VehicleQRView = lazy(() => import('../pages/Vehicles/VehicleQRView'));

const DriversList = lazy(() => import('../pages/Drivers/DriversList'));
const DriverCreate = lazy(() => import('../pages/Drivers/DriverCreate'));
const DriverEdit = lazy(() => import('../pages/Drivers/DriverEdit'));
const DriverDetail = lazy(() => import('../pages/Drivers/DriverDetail'));
const DriverAssignments = lazy(() => import('../pages/Drivers/DriverAssignments'));
const DriverRatings = lazy(() => import('../pages/Drivers/DriverRatings'));
const DriverGlobalRatingPage = lazy(() => import('../pages/Drivers/DriverGlobalRatingPage'));

const OrdersList = lazy(() => import('../pages/Orders/OrdersList'));
const OrderCreate = lazy(() => import('../pages/Orders/OrderCreate'));
const OrderEdit = lazy(() => import('../pages/Orders/OrderEdit'));
const OrderDetail = lazy(() => import('../pages/Orders/OrderDetail'));
const OrdersBoard = lazy(() => import('../pages/Orders/OrdersBoard'));

const AnalyticsDashboard = lazy(() => import('../pages/Analytics/AnalyticsDashboard'));
const VehicleReports = lazy(() => import('../pages/Reports/VehicleReports'));
const DriverReports = lazy(() => import('../pages/Reports/DriverReports'));
const OrderReports = lazy(() => import('../pages/Reports/OrderReports'));

const UsersList = lazy(() => import('../pages/Users/UsersList'));
const UserCreate = lazy(() => import('../pages/Users/UserCreate'));
const UserEdit = lazy(() => import('../pages/Users/UserEdit'));
const Profile = lazy(() => import('../pages/Users/Profile'));
const AuditLogDashboard = lazy(() => import('../pages/Notifications/AuditLogDashboard'));
const SalesDashboard = lazy(() => import('../pages/Sales/SalesDashboard'));
const ForecastDashboard = lazy(() => import('../pages/Forecast/ForecastDashboard'));

const NotFound = lazy(() => import('../pages/Errors/NotFound'));
const Unauthorized = lazy(() => import('../pages/Errors/Unauthorized'));

const APP_ADMIN_ROLES = ['admin', 'operador'];

export const routes = [
  {
    path: '/',
    element: <Login />
  },
  {
    path: '/dashboard',
    element: <ProtectedRoute element={<Dashboard />} allowedRoles={APP_ADMIN_ROLES} requiredPermission='dashboard.view' />
  },
  {
    path: '/gasoline',
    element: <ProtectedRoute element={<GasolineDashboard />} allowedRoles={APP_ADMIN_ROLES} requiredPermission='gasoline.view' />
  },
  {
    path: '/inventory',
    element: <ProtectedRoute element={<InventoryDashboard />} allowedRoles={APP_ADMIN_ROLES} requiredPermission='inventory.view' />
  },
  {
    path: '/maintenance',
    element: <ProtectedRoute element={<MaintenanceDashboard />} allowedRoles={APP_ADMIN_ROLES} requiredPermission='vehicles.maintenance' />
  },
  {
    path: '/vehicles',
    element: <ProtectedRoute element={<VehiclesList />} allowedRoles={APP_ADMIN_ROLES} requiredPermission='vehicles.view' />
  },
  {
    path: '/vehicles/create',
    element: <ProtectedRoute element={<VehicleCreate />} allowedRoles={APP_ADMIN_ROLES} requiredPermission='vehicles.create' />
  },
  {
    path: '/vehicles/:id',
    element: <ProtectedRoute element={<VehicleDetail />} allowedRoles={APP_ADMIN_ROLES} requiredPermission='vehicles.view' />
  },
  {
    path: '/vehicles/:id/edit',
    element: <ProtectedRoute element={<VehicleEdit />} allowedRoles={APP_ADMIN_ROLES} requiredPermission={['vehicles.edit', 'vehicles.parameters', 'vehicles.maintenance', 'vehicles.photos', 'vehicles.documents', 'gasoline.manage']} />
  },
  {
    path: '/vehicles/:id/file',
    element: <ProtectedRoute element={<VehicleFile />} allowedRoles={APP_ADMIN_ROLES} />
  },
  {
    path: '/vehicles/:id/event',
    element: <ProtectedRoute element={<VehicleEventCreate />} allowedRoles={APP_ADMIN_ROLES} />
  },
  {
    path: '/vehicles/:id/history',
    element: <ProtectedRoute element={<VehicleStatusHistory />} allowedRoles={APP_ADMIN_ROLES} />
  },
  {
    path: '/vehicles/:id/qr',
    element: <ProtectedRoute element={<VehicleQRView />} allowedRoles={APP_ADMIN_ROLES} />
  },
  {
    path: '/drivers',
    element: <ProtectedRoute element={<DriversList />} allowedRoles={APP_ADMIN_ROLES} requiredPermission='drivers.view' />
  },
  {
    path: '/calificar',
    element: <ProtectedRoute element={<DriverGlobalRatingPage />} allowedRoles={APP_ADMIN_ROLES} requiredPermission='drivers.rate' />
  },
  {
    path: '/drivers/create',
    element: <ProtectedRoute element={<DriverCreate />} allowedRoles={APP_ADMIN_ROLES} requiredPermission='drivers.manage' />
  },
  {
    path: '/drivers/:id',
    element: <ProtectedRoute element={<DriverDetail />} allowedRoles={APP_ADMIN_ROLES} requiredPermission='drivers.view' />
  },
  {
    path: '/drivers/:id/edit',
    element: <ProtectedRoute element={<DriverEdit />} allowedRoles={APP_ADMIN_ROLES} requiredPermission='drivers.manage' />
  },
  {
    path: '/drivers/:id/assignments',
    element: <ProtectedRoute element={<DriverAssignments />} allowedRoles={APP_ADMIN_ROLES} />
  },
  {
    path: '/drivers/:id/ratings',
    element: <ProtectedRoute element={<DriverRatings />} allowedRoles={APP_ADMIN_ROLES} />
  },
  {
    path: '/routes',
    element: <ProtectedRoute element={<OrdersList />} allowedRoles={APP_ADMIN_ROLES} requiredPermission='routes.view' />
  },
  {
    path: '/routes/create',
    element: <ProtectedRoute element={<OrderCreate />} allowedRoles={APP_ADMIN_ROLES} requiredPermission='routes.manage' />
  },
  {
    path: '/routes/:id',
    element: <ProtectedRoute element={<OrderDetail />} allowedRoles={APP_ADMIN_ROLES} requiredPermission='routes.view' />
  },
  {
    path: '/routes/:id/edit',
    element: <ProtectedRoute element={<OrderEdit />} allowedRoles={APP_ADMIN_ROLES} requiredPermission='routes.manage' />
  },
  {
    path: '/routes/board',
    element: <ProtectedRoute element={<OrdersBoard />} allowedRoles={APP_ADMIN_ROLES} />
  },
  {
    path: '/sales',
    element: <ProtectedRoute element={<SalesDashboard />} allowedRoles={APP_ADMIN_ROLES} requiredPermission='sales.view' />
  },
  {
    path: '/forecast',
    element: <ProtectedRoute element={<ForecastDashboard />} allowedRoles={['admin', 'vendedor']} requiredPermission='forecast.view' permissionRoles={['admin']} allowIf={(user) => Boolean(user?.odooUserId)} />
  },
  {
    path: '/analytics',
    element: <ProtectedRoute element={<AnalyticsDashboard />} allowedRoles={APP_ADMIN_ROLES} requiredPermission='analytics.view' />
  },
  {
    path: '/reports/vehicles',
    element: <ProtectedRoute element={<VehicleReports />} allowedRoles={APP_ADMIN_ROLES} />
  },
  {
    path: '/reports/drivers',
    element: <ProtectedRoute element={<DriverReports />} allowedRoles={APP_ADMIN_ROLES} />
  },
  {
    path: '/reports/routes',
    element: <ProtectedRoute element={<OrderReports />} allowedRoles={APP_ADMIN_ROLES} />
  },
  {
    path: '/users',
    element: <ProtectedRoute element={<UsersList />} allowedRoles={['admin']} requiredPermission='users.manage' />
  },
  {
    path: '/notifications',
    element: <ProtectedRoute element={<AuditLogDashboard />} allowedRoles={['admin']} requiredPermission='notifications.view' />
  },
  {
    path: '/users/create',
    element: <ProtectedRoute element={<UserCreate />} allowedRoles={['admin']} requiredPermission='users.manage' />
  },
  {
    path: '/users/:id/edit',
    element: <ProtectedRoute element={<UserEdit />} allowedRoles={['admin']} requiredPermission='users.manage' />
  },
  {
    path: '/profile',
    element: <ProtectedRoute element={<Profile />} allowedRoles={['admin', 'operador', 'conductor']} />
  },
  {
    path: '/unauthorized',
    element: <Unauthorized />
  },
  {
    path: '/404',
    element: <NotFound />
  },
  {
    path: '/*',
    element: <Navigate to='/404' replace />
  }
];
