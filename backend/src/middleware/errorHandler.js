import multer from 'multer';
import { MAX_DOCUMENT_SIZE_MB } from './documentUpload.js';

const GENERIC_SERVER_ERROR = 'Ocurrió un error interno. Inténtalo de nuevo más tarde.';
const isDevelopment = () => process.env.NODE_ENV === 'development';

const MULTER_MESSAGES = {
  LIMIT_FILE_COUNT: 'Se enviaron demasiados archivos en una sola solicitud.',
  LIMIT_UNEXPECTED_FILE: 'Se recibió un archivo en un campo no permitido.',
  LIMIT_FIELD_VALUE: 'Uno de los campos enviados es demasiado grande.',
  LIMIT_PART_COUNT: 'La solicitud contiene demasiadas partes.',
  LIMIT_FIELD_COUNT: 'La solicitud contiene demasiados campos.',
  LIMIT_FIELD_KEY: 'El nombre de uno de los campos es demasiado largo.'
};

/**
 * Convierte un error de multer en { statusCode, message } amigable en español.
 * Devuelve null si no es un error de carga de archivos.
 */
export const describeUploadError = (err) => {
  if (!err) return null;
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      const maxMb = Number(err.maxFileSizeMb) || MAX_DOCUMENT_SIZE_MB;
      return { statusCode: 413, message: `El archivo supera el máximo de ${maxMb} MB. Reduce su tamaño e inténtalo de nuevo.` };
    }
    return {
      statusCode: 400,
      message: MULTER_MESSAGES[err.code] || 'No se pudieron procesar los archivos enviados.'
    };
  }
  if (err.isUploadValidationError) {
    return { statusCode: 400, message: err.message };
  }
  return null;
};

// Mensajes típicos de PostgreSQL / Node que nunca deben llegar al usuario.
const INTERNAL_ERROR_PATTERN = /relation\s|column\s|violates|syntax error|duplicate key|does not exist|invalid input syntax|null value|deadlock|timeout|ECONN|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|\bSQL\b|\bpg\b|\bat\s+\S+\s+\(|https?:\/\//i;
export const looksLikeInternalError = (text) => INTERNAL_ERROR_PATTERN.test(String(text || ''));

/**
 * Evita que las respuestas 5xx expongan detalles internos (mensajes de pg,
 * rutas, stack). Se conserva el `message` escrito por el controlador y se
 * elimina el campo `error` con el detalle técnico. En desarrollo no se toca.
 */
export const sanitizeServerErrors = (req, res, next) => {
  const originalJson = res.json.bind(res);
  res.json = (payload) => {
    if (res.statusCode >= 500 && !isDevelopment() && payload && typeof payload === 'object' && !Array.isArray(payload)) {
      const { error, stack, severity, detail, hint, ...rest } = payload;
      const safe = { ...rest };
      if (typeof safe.message !== 'string' || !safe.message.trim() || looksLikeInternalError(safe.message)) {
        safe.message = GENERIC_SERVER_ERROR;
      }
      if (error !== undefined) {
        // Los clientes leen `error` como texto: se reemplaza el detalle técnico por el mensaje.
        safe.error = safe.message;
      }
      return originalJson(safe);
    }
    return originalJson(payload);
  };
  next();
};

/**
 * Middleware de manejo de errores global
 * Captura errores de todas las rutas y los retorna en un formato consistente
 */
// eslint-disable-next-line no-unused-vars
export const errorHandler = (err, req, res, next) => {
  const uploadError = describeUploadError(err);
  if (uploadError) {
    return res.status(uploadError.statusCode).json({
      error: uploadError.message,
      statusCode: uploadError.statusCode,
      message: uploadError.message
    });
  }

  // Cuerpo JSON demasiado grande o malformado
  if (err?.type === 'entity.too.large') {
    const message = 'La información enviada es demasiado grande.';
    return res.status(413).json({ error: message, statusCode: 413, message });
  }
  if (err?.type === 'entity.parse.failed') {
    const message = 'La información enviada no tiene un formato válido.';
    return res.status(400).json({ error: message, statusCode: 400, message });
  }

  console.error('Error no controlado:', err);

  const rawStatus = Number(err?.statusCode || err?.status);
  const statusCode = Number.isInteger(rawStatus) && rawStatus >= 400 && rawStatus <= 599 ? rawStatus : 500;
  // Errores marcados con publicMessage (p. ej. Odoo caído, 503) traen un texto amigable sin detalles internos.
  const message = typeof err?.publicMessage === 'string' ? err.publicMessage
    : statusCode >= 500 ? GENERIC_SERVER_ERROR
      : (err?.message || 'Solicitud no válida.');

  res.status(statusCode).json({
    error: message,
    statusCode,
    message,
    ...(isDevelopment() && { stack: err?.stack, detail: err?.message })
  });
};

export default errorHandler;
