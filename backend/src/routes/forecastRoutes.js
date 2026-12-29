import express from 'express';
import { forecastController } from '../controllers/forecastController.js';
import { verifyToken, requireForecastAccess, requirePermission } from '../middleware/auth.js';
import { forecastReadLimiter } from '../middleware/rateLimiters.js';

const router = express.Router();
// Todas: sesión + acceso a Forecast (vendedor vinculado, admin con forecast.view o admin vinculado a Odoo).
router.use(verifyToken, requireForecastAccess);
// Express 5 deja req.body en undefined si no llega JSON: se normaliza a {} para responder 400 y no un 500.
router.use((req, _res, next) => {
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) req.body = {};
  next();
});

const manage = requirePermission('forecast.manage');

router.get('/catalog', forecastController.catalog);
router.get('/', forecastReadLimiter, forecastController.dashboard);
// Capturas: solo las propias (el controlador ignora/rechaza otro vendedor).
router.put('/forecast', forecastController.saveForecast);
router.put('/what-if', forecastController.saveWhatIf);
router.post('/client-products', forecastController.createClientProduct);
router.patch('/client-products/:id/plant', forecastController.setClientProductPlant);
router.put('/product-forecast', forecastController.saveProductForecast);
router.put('/product-what-if', forecastController.saveProductWhatIf);
router.put('/plant-target', manage, forecastController.savePlantTarget);
router.patch('/plant-target', manage, forecastController.savePlantTarget);
router.delete('/plant-target', manage, forecastController.savePlantTarget);
// Cierre/apertura del mes y reaperturas individuales: solo forecast.manage.
router.patch('/lock', manage, forecastController.setLock);
router.get('/unlocks', manage, forecastController.listUnlocks);
router.post('/unlocks', manage, forecastController.grantUnlock);
router.patch('/unlocks/:type/:id/revoke', manage, forecastController.revokeUnlock);

export default router;
