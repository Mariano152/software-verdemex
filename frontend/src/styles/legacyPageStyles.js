// Hojas de estilo de todas las páginas, cargadas al inicio y en el MISMO orden en que
// las cargaba el bundle único anterior (antes de React.lazy). Muchas páginas reutilizan
// clases definidas en el CSS de otras (p. ej. .empty-state), así que el código JS se
// descarga bajo demanda pero la cascada CSS se mantiene idéntica a la original.
// index.css se importa antes, en main.jsx. Al agregar una página nueva, agrega aquí su CSS.

import '../components/ConfirmDialog/ConfirmDialog.css';
import '../components/Layout/Layout.css';
import '../pages/Dashboard/Dashboard.css';
import '../components/Notifications/NotificationModal.css';
import '../pages/Vehicles/Sections/MaintenanceRecordModal.css';
import '../pages/Gasoline/GlobalGasolineRecordModal.css';
import '../pages/Gasoline/GasolineDashboard.css';
import '../pages/Inventory/InventoryDashboard.css';
import '../pages/Vehicles/Sections/VehicleMaintenanceSection.css';
import '../pages/Maintenance/MaintenanceDashboard.css';
import '../components/Login/Login.css';
import '../pages/Vehicles/VehiclesList.css';
import '../pages/Vehicles/VehicleCreate.css';
import '../pages/Vehicles/Sections/ExpedienteSection.css';
import '../pages/Vehicles/VehicleDetailView.css';
import '../pages/Vehicles/Sections/DocumentModal.css';
import '../pages/Vehicles/Sections/VehicleDocumentsSection.css';
import '../pages/Vehicles/Sections/VehicleGasolineSection.css';
import '../pages/Vehicles/Sections/VehiclePhotosSection.css';
import '../pages/Vehicles/Sections/VehicleParametersSection.css';
import '../pages/Vehicles/VehicleEdit.css';
import '../pages/Vehicles/VehicleDetail.css';
import '../pages/Vehicles/VehicleFile.css';
import '../pages/Vehicles/VehicleEventCreate.css';
import '../pages/Vehicles/VehicleStatusHistory.css';
import '../pages/Vehicles/VehicleQRView.css';
import '../pages/Drivers/DriversList.css';
import '../pages/Drivers/DriverCreate.css';
import '../pages/Drivers/DriverEdit.css';
import '../pages/Drivers/DriverEmergencyContactsSection.css';
import '../pages/Drivers/DriverDocumentsSection.css';
import '../pages/Drivers/DriverHistorySection.css';
import '../pages/Drivers/DriverRatingSection.css';
import '../pages/Drivers/DriverDetail.css';
import '../pages/Drivers/DriverAssignments.css';
import '../pages/Drivers/DriverRatings.css';
import '../pages/Drivers/DriverGlobalRatingPage.css';
import '../pages/Orders/OrdersList.css';
import '../pages/Orders/OrderCreate.css';
import '../pages/Orders/OrderEdit.css';
import '../pages/Orders/OrderDetail.css';
import '../pages/Orders/OrdersBoard.css';
import '../pages/PipasAnalytics/PipasAnalyticsDashboard.css';
import '../pages/DriverAnalytics/DriverAnalyticsDashboard.css';
import '../pages/RouteAnalytics/RouteAnalyticsDashboard.css';
import '../pages/Analytics/AnalyticsDashboard.css';
import '../pages/Reports/Reports.css';
import '../pages/Users/UsersList.css';
import '../pages/Users/UserForm.css';
import '../pages/Users/Profile.css';
import '../pages/Notifications/AuditLogDashboard.css';
import '../pages/Sales/SalesDashboard.css';
import '../pages/Forecast/ForecastDashboard.css';
import '../pages/Forecast/ForecastChecklist.css';
import '../pages/Errors/NotFound.css';
import '../pages/Errors/Unauthorized.css';
import '../App.css';
