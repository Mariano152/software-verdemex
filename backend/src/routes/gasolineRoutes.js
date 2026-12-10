import express from 'express';
import { vehicleController } from '../controllers/vehicleController.js';
import { requireConductor, requirePermission, requirePermissionOrConductorOwner, verifyToken } from '../middleware/auth.js';
import { vehicleModel } from '../models/vehicleModel.js';
import { documentUploadMiddleware } from '../middleware/documentUpload.js';

const router = express.Router();

router.use(verifyToken);

router.get('/', requirePermission('gasoline.view', 'dashboard.view', 'analytics.view'), vehicleController.listGlobalGasolineRecords);
router.post('/:gasolineId/signature', requireConductor, documentUploadMiddleware, vehicleController.submitGlobalGasolineSignature);
// Lectura: admins con gasoline.view, o el conductor asignado a la carga (según la BD).
const isAssignedConductor = async (req, user) => {
  const record = await vehicleModel.getGlobalGasolineRecordById(req.params.gasolineId);
  return Boolean(record?.conductor_id) && String(record.conductor_id) === String(user.driver_id);
};

router.get('/:gasolineId/signature-download', requirePermissionOrConductorOwner(['gasoline.view'], isAssignedConductor), vehicleController.downloadGlobalGasolineSignatureFile);
router.get('/:gasolineId', requirePermission('gasoline.view'), vehicleController.getGlobalGasolineRecordById);
router.post('/', requirePermission('gasoline.manage'), documentUploadMiddleware, vehicleController.createGlobalGasolineRecord);
router.put('/:gasolineId', requirePermission('gasoline.manage'), documentUploadMiddleware, vehicleController.updateGlobalGasolineRecord);
router.delete('/:gasolineId', requirePermission('gasoline.manage'), vehicleController.deleteGlobalGasolineRecord);
router.delete('/:gasolineId/files/:fileId', requirePermission('gasoline.manage'), vehicleController.deleteGlobalGasolineFile);
router.get('/:gasolineId/download', requirePermission('gasoline.view'), vehicleController.downloadGlobalGasolineFile);

export default router;
