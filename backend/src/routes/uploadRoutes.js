import express from 'express';
import { requirePermission, verifyToken } from '../middleware/auth.js';
import { uploadController } from '../controllers/uploadController.js';

const router = express.Router();

router.use(verifyToken);

// GET /api/uploads/cloudinary-signature
// Solo usuarios que pueden subir archivos en algún módulo.
router.get(
  '/cloudinary-signature',
  requirePermission(
    'vehicles.create', 'vehicles.edit', 'vehicles.photos', 'vehicles.documents', 'vehicles.maintenance',
    'gasoline.manage', 'inventory.manage', 'drivers.manage', 'drivers.rate'
  ),
  uploadController.getCloudinarySignature
);

export default router;
