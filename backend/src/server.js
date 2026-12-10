// Carga .env y valida JWT_SECRET antes que cualquier otro módulo (falla rápido al arrancar).
import 'dotenv/config';
import './config/jwt.js';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { logRequest } from './middleware/requestLogger.js';
import { errorHandler, sanitizeServerErrors } from './middleware/errorHandler.js';
import { apiLimiter } from './middleware/rateLimiters.js';
import authRoutes from './routes/authRoutes.js';
import driverRoutes from './routes/driverRoutes.js';
import userRoutes from './routes/userRoutes.js';
import vehicleRoutes from './routes/vehicleRoutes.js';
import gasolineRoutes from './routes/gasolineRoutes.js';
import maintenanceRoutes from './routes/maintenanceRoutes.js';
import inventoryRoutes from './routes/inventoryRoutes.js';
import expedienteRoutes from './routes/expedienteRoutes.js';
import uploadRoutes from './routes/uploadRoutes.js';
import routeRoutes from './routes/routeRoutes.js';
import auditLogRoutes from './routes/auditLogRoutes.js';
import salesRoutes from './routes/salesRoutes.js';
import forecastRoutes from './routes/forecastRoutes.js';
import { auditLogger } from './middleware/auditLogger.js';

const app = express();
app.disable('x-powered-by');
// Proxies de confianza delante de la app, para obtener la IP real del cliente en
// el rate limit. Por defecto 2: en producción el tráfico llega por el rewrite de
// Vercel (/api/*) y luego por el balanceador de Render. Usa 1 si el frontend llama
// a Render directamente (ver .env.example).
// Un valor mayor al real permite falsificar la IP con X-Forwarded-For; aun así,
// la fuerza bruta queda acotada por los límites por cuenta, que no dependen de la IP.
const trustProxyHops = Number.parseInt(process.env.TRUST_PROXY_HOPS ?? '2', 10);
app.set('trust proxy', Number.isInteger(trustProxyHops) && trustProxyHops >= 0 ? trustProxyHops : 2);
const PORT = process.env.PORT || 3000;
const configuredOrigins = [
  process.env.FRONTEND_URL,
  process.env.CORS_ORIGIN
]
  .filter(Boolean)
  .flatMap((value) => value.split(',').map((origin) => origin.trim()).filter(Boolean));

// CORS configurado explícitamente
const corsOptions = {
  origin: (origin, callback) => {
    const allowedOrigins = [
      'http://localhost:5173',
      'http://localhost:5174', 
      'http://localhost:5175',
      'http://localhost:3000',
      'http://127.0.0.1:5173',
      'http://127.0.0.1:5174',
      'http://127.0.0.1:5175',
      ...configuredOrigins
    ];
    
    if (!origin || allowedOrigins.includes(origin)) {
      callback(null, true);
    } else {
      const corsError = new Error('Origen no permitido');
      corsError.status = 403;
      callback(corsError);
    }
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
};

// Middleware
// helmet usa Cross-Origin-Resource-Policy: same-origin. Funciona porque el
// frontend llama a la API por la misma origen ('/api' vía rewrite de Vercel o
// proxy de Vite) y los download_url son relativos. VITE_API_URL debe seguir
// siendo relativo ('/api'); si apuntara a otro dominio, las <img> de descargas fallarían.
app.use(helmet());
app.use(cors(corsOptions));
app.use(sanitizeServerErrors);
app.use('/api', apiLimiter);
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));
app.use(logRequest);
app.use(auditLogger);

// Health check
app.get('/health', (req, res) => {
  res.json({
    status: 'OK',
    timestamp: new Date().toISOString()
  });
});

// Rutas
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/drivers', driverRoutes);
app.use('/api/vehicles', vehicleRoutes);
app.use('/api/gasoline-records', gasolineRoutes);
app.use('/api/maintenance-records', maintenanceRoutes);
app.use('/api/inventory', inventoryRoutes);
app.use('/api/expedientes', expedienteRoutes);
app.use('/api/uploads', uploadRoutes);
app.use('/api/routes', routeRoutes);
app.use('/api/audit-logs', auditLogRoutes);
app.use('/api/sales', salesRoutes);
app.use('/api/forecast', forecastRoutes);

// Error handler (DEBE SER AL FINAL)
app.use(errorHandler);

// Iniciar servidor
app.listen(PORT, () => {
  console.log(`🚀 Servidor en http://localhost:${PORT}`);
  console.log(`📊 Health: GET http://localhost:${PORT}/health`);
});
