// Tipos de archivo permitidos y cabeceras seguras para servir archivos guardados.
// Puro (sin BD) para poder probarlo.

/** "text/html; charset=utf-8" -> "text/html" */
export const normalizeMime = (value) => String(value || '').split(';')[0].trim().toLowerCase();

const extensionOf = (name) => {
  const match = /\.([a-z0-9]{1,8})$/i.exec(String(name || '').trim());
  return match ? match[1].toLowerCase() : '';
};

// Evidencias y documentos que se suben hoy (los campos de documento no tienen
// `accept`, así que la lista es amplia: PDF, imágenes, Office, CFDI XML, comprimidos, video corto).
const ALLOWED_DOCUMENT_TYPES = {
  pdf: ['application/pdf'],
  png: ['image/png', 'image/x-png'],
  jpg: ['image/jpeg', 'image/pjpeg', 'image/jpg'],
  jpeg: ['image/jpeg', 'image/pjpeg', 'image/jpg'],
  jfif: ['image/jpeg', 'image/pjpeg', 'image/jpg'],
  webp: ['image/webp'],
  gif: ['image/gif'],
  bmp: ['image/bmp', 'image/x-ms-bmp'],
  tif: ['image/tiff'],
  tiff: ['image/tiff'],
  heic: ['image/heic', 'image/heif', 'image/heic-sequence'],
  heif: ['image/heif', 'image/heic', 'image/heif-sequence'],
  doc: ['application/msword'],
  docx: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
  xls: ['application/vnd.ms-excel'],
  xlsx: ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
  ppt: ['application/vnd.ms-powerpoint'],
  pptx: ['application/vnd.openxmlformats-officedocument.presentationml.presentation'],
  odt: ['application/vnd.oasis.opendocument.text'],
  ods: ['application/vnd.oasis.opendocument.spreadsheet'],
  rtf: ['application/rtf', 'text/rtf'],
  csv: ['text/csv', 'application/vnd.ms-excel', 'text/plain'],
  txt: ['text/plain'],
  xml: ['application/xml', 'text/xml'],
  zip: ['application/zip', 'application/x-zip-compressed'],
  rar: ['application/vnd.rar', 'application/x-rar-compressed', 'application/x-rar'],
  '7z': ['application/x-7z-compressed'],
  mp4: ['video/mp4'],
  mov: ['video/quicktime']
};

// Algunos navegadores/sistemas mandan un MIME genérico para tipos poco comunes.
const GENERIC_MIMES = new Set(['', 'application/octet-stream', 'binary/octet-stream']);

/**
 * Un documento se acepta si su extensión está en la lista y su MIME coincide
 * con esa extensión (o es genérico). Así se bloquean HTML, SVG, scripts y ejecutables.
 */
export const isAllowedDocumentFile = (file) => {
  const ext = extensionOf(file?.originalname);
  const allowedMimes = ALLOWED_DOCUMENT_TYPES[ext];
  if (!allowedMimes) return false;
  const mime = normalizeMime(file?.mimetype);
  return GENERIC_MIMES.has(mime) || allowedMimes.includes(mime);
};

export const ALLOWED_DOCUMENT_EXTENSIONS = Object.keys(ALLOWED_DOCUMENT_TYPES);

// Solo estos tipos se pueden mostrar en el navegador (inline); el resto se descarga.
const INLINE_SAFE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'application/pdf']);

const asciiFileName = (name) => String(name || 'archivo')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .replace(/[\r\n"\\;]/g, '')
  .replace(/[^\x20-\x7e]/g, '_')
  .trim()
  .slice(0, 150) || 'archivo';

/**
 * Cabeceras seguras para servir un archivo guardado.
 * - inline solo para imágenes comunes y PDF; lo demás se fuerza como descarga.
 * - Tipos fuera de la lista segura se envían como application/octet-stream.
 * - Nombre de archivo sin comillas ni saltos de línea, con filename* en UTF-8.
 */
export const buildFileHeaders = ({ mimeType, fileName, size, inline = false }) => {
  const ALIASES = { 'image/jpg': 'image/jpeg', 'image/pjpeg': 'image/jpeg', 'image/x-png': 'image/png' };
  const rawMime = normalizeMime(mimeType);
  const mime = ALIASES[rawMime] || rawMime;
  const isSafeType = INLINE_SAFE_MIMES.has(mime);
  const disposition = inline && isSafeType ? 'inline' : 'attachment';
  const cleanName = String(fileName || 'archivo').replace(/[\r\n]/g, '').slice(0, 200) || 'archivo';
  const headers = {
    'Content-Type': isSafeType ? mime : 'application/octet-stream',
    'Content-Disposition': `${disposition}; filename="${asciiFileName(cleanName)}"; filename*=UTF-8''${encodeURIComponent(cleanName).replace(/['()*!]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase())}`,
    'X-Content-Type-Options': 'nosniff'
  };
  if (Number.isFinite(Number(size)) && Number(size) > 0) {
    headers['Content-Length'] = String(Number(size));
  }
  return headers;
};

export const setFileHeaders = (res, options) => {
  Object.entries(buildFileHeaders(options)).forEach(([name, value]) => res.setHeader(name, value));
};

/**
 * Solo se redirige a archivos alojados en Cloudinary (https://res.cloudinary.com/...),
 * nunca a una URL arbitraria guardada en la base de datos (open redirect).
 */
export const isCloudinaryDeliveryUrl = (value) => {
  if (typeof value !== 'string' || !value) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.hostname === 'res.cloudinary.com' && !url.username && !url.password;
  } catch {
    return false;
  }
};
