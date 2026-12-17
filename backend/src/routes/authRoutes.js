import express from 'express';
import { authController } from '../controllers/authController.js';
import { requireConductor, verifyToken } from '../middleware/auth.js';
import { loginAccountLimiter, loginIpLimiter, loginLimiter } from '../middleware/rateLimiters.js';

const router = express.Router();

/**
 * POST /api/auth/register
 * Deshabilitado (403). Las cuentas solo se crean desde POST /api/users (users.manage).
 */
router.post('/register', authController.register);

/**
 * POST /api/auth/login
 * Iniciar sesión
 */
router.post('/login', loginIpLimiter, loginLimiter, loginAccountLimiter, authController.login);

/**
 * POST /api/auth/logout
 * Cerrar sesión (requerido token)
 */
router.post('/logout', verifyToken, authController.logout);

/** Cambiar la contraseña de la propia cuenta. */
router.post('/change-password', verifyToken, authController.changePassword);

/**
 * GET /api/auth/me
 * Obtener perfil del usuario autenticado
 */
router.get('/me', verifyToken, authController.getProfile);

router.get('/driver-profile', verifyToken, requireConductor, authController.getDriverProfile);

/**
 * POST /api/auth/download-token
 * Token corto (15 min) solo para descargas por URL (?downloadToken=).
 */
router.post('/download-token', verifyToken, authController.createDownloadToken);

/**
 * POST /api/auth/verify
 * Verificar si token es válido
 */
router.post('/verify', verifyToken, authController.verifyToken);

export default router;
