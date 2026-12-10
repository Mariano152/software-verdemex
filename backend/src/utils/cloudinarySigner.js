import crypto from 'node:crypto';

const DEFAULT_DOCUMENTS_FOLDER = 'verdemex/documentos';
const DEFAULT_VEHICLE_PHOTOS_FOLDER = 'verdemex/vehiculos/fotos';

// Formatos que Cloudinary aceptará en una carga firmada.
export const ALLOWED_UPLOAD_FORMATS = 'pdf,jpg,jpeg,png,webp,doc,docx,xls,xlsx';
const SAFE_FOLDER_PATTERN = /^[a-zA-Z0-9_\-/]+$/;

const normalizePrefix = (value) => {
  const trimmed = String(value || '').trim().replace(/^\/+|\/+$/g, '');
  return trimmed ? `${trimmed}/` : null;
};

/**
 * Prefijos de carpeta permitidos para la firma de Cloudinary: solo las carpetas
 * configuradas (o sus valores por defecto si no hay variables de entorno).
 */
export const getAllowedFolderPrefixes = (env = process.env) => [
  normalizePrefix(env?.CLOUDINARY_DOCUMENTS_FOLDER || DEFAULT_DOCUMENTS_FOLDER),
  normalizePrefix(env?.CLOUDINARY_VEHICLE_PHOTOS_FOLDER || DEFAULT_VEHICLE_PHOTOS_FOLDER)
].filter(Boolean);

/**
 * Valida la carpeta solicitada. Devuelve la carpeta normalizada o null si no
 * está permitida (fuera de los prefijos, con '..', caracteres extraños, etc.).
 */
export const validateUploadFolder = (folder, allowedPrefixes = getAllowedFolderPrefixes()) => {
  if (typeof folder !== 'string') return null;
  const normalized = folder.trim().replace(/\/+$/g, '');
  if (!normalized || normalized.length > 200) return null;
  if (normalized.startsWith('/') || normalized.includes('..') || normalized.includes('//')) return null;
  if (!SAFE_FOLDER_PATTERN.test(normalized)) return null;
  const withSlash = `${normalized}/`;
  return allowedPrefixes.some((prefix) => withSlash.startsWith(prefix)) ? normalized : null;
};

/**
 * Limpia un nombre de archivo para usarlo como parte de un public_id.
 */
export const sanitizeFilenameForPublicId = (value = '') =>
  String(value)
    .replace(/\.[^/.]+$/, '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60);

/**
 * Genera un public_id único del lado del servidor (el cliente no lo elige),
 * para que nunca se pueda sobrescribir un archivo existente.
 */
export const generatePublicId = (filename, now = Date.now(), randomHex = crypto.randomBytes(6).toString('hex')) => {
  const base = sanitizeFilenameForPublicId(filename) || 'documento';
  return `${base}_${now}_${randomHex}`;
};
