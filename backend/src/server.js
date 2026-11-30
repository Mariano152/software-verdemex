import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { logRequest } from './middleware/requestLogger.js';
import { errorHandler } from './middleware/errorHandler.js';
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

dotenv.config();

const app = express();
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
      callback(new Error('Not allowed by CORS'));
    }
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
};

// Middleware
app.use(cors(corsOptions));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(logRequest);
app.use(auditLogger);

// Health check
app.get('/health', (req, res) => {
  res.json({ 
    status: 'OK', 
    timestamp: new Date().toISOString(),
    message: '✅ Backend corriendo'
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
