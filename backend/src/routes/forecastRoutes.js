import express from 'express';
import { forecastController } from '../controllers/forecastController.js';
import { verifyToken, requireForecastAccess } from '../middleware/auth.js';

const router=express.Router();
router.use(verifyToken, requireForecastAccess);
router.get('/catalog',forecastController.catalog);
router.get('/',forecastController.dashboard);
router.put('/forecast',forecastController.saveForecast);
router.put('/what-if',forecastController.saveWhatIf);
router.patch('/lock',forecastController.setLock);
export default router;
