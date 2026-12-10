import multer from 'multer';
import { isAllowedDocumentFile } from '../utils/fileTypes.js';

// Usar memory storage en lugar de disk storage
const storage = multer.memoryStorage();

export const MAX_DOCUMENT_SIZE_MB = 25;

// Los modulos (gasolina, mantenimiento, conductores, etc.) aceptan documentos y
// evidencias comunes (PDF, imagenes, Office, XML de CFDI, comprimidos). Se usa
// una lista permitida por extension + MIME (ver utils/fileTypes.js), lo que
// bloquea HTML, SVG, scripts y ejecutables.
const fileFilter = (req, file, cb) => {
  if (!file) {
    cb(Object.assign(new Error('Archivo inválido.'), { isUploadValidationError: true }), false);
    return;
  }

  if (!isAllowedDocumentFile(file)) {
    cb(Object.assign(
      new Error('Tipo de archivo no permitido. Sube PDF, imágenes, documentos de Office, XML, CSV, TXT o ZIP.'),
      { isUploadValidationError: true }
    ), false);
    return;
  }

  cb(null, true);
};

// Crear instancia de multer para documentos (memory storage)
const uploadDocuments = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: MAX_DOCUMENT_SIZE_MB * 1024 * 1024, // 25MB max por archivo
    files: 5 // Max 5 documentos por request
  }
});

// Middleware para documentos individuales. Los errores (tamaño, tipo) se
// delegan al errorHandler global, que responde 413/400 con mensaje en español.
export const documentUploadMiddleware = (req, res, next) => {
  uploadDocuments.array('documento', 5)(req, res, (err) => {
    if (err) {
      return next(err);
    }
    next();
  });
};

export default documentUploadMiddleware;
