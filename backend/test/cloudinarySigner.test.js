import test from 'node:test';
import assert from 'node:assert/strict';
import {
  generatePublicId,
  getAllowedFolderPrefixes,
  sanitizeFilenameForPublicId,
  validateUploadFolder
} from '../src/utils/cloudinarySigner.js';

const prefixes = getAllowedFolderPrefixes({});

test('getAllowedFolderPrefixes usa las variables o los valores por defecto', () => {
  assert.deepEqual(prefixes, ['verdemex/documentos/', 'verdemex/vehiculos/fotos/']);
  assert.deepEqual(
    getAllowedFolderPrefixes({ CLOUDINARY_DOCUMENTS_FOLDER: '/docs/', CLOUDINARY_VEHICLE_PHOTOS_FOLDER: 'fotos' }),
    ['docs/', 'fotos/']
  );
});

test('validateUploadFolder acepta carpetas dentro de los prefijos', () => {
  assert.equal(validateUploadFolder('verdemex/documentos', prefixes), 'verdemex/documentos');
  assert.equal(validateUploadFolder('verdemex/documentos/vehiculo_12/', prefixes), 'verdemex/documentos/vehiculo_12');
  assert.equal(validateUploadFolder('verdemex/vehiculos/fotos/abc-1', prefixes), 'verdemex/vehiculos/fotos/abc-1');
});

test('validateUploadFolder rechaza recorridos, prefijos parecidos y caracteres raros', () => {
  for (const folder of [
    'verdemex/documentos/../otra',
    '/verdemex/documentos',
    'verdemex//documentos',
    'verdemex/documentosX',
    'otra/carpeta',
    'verdemex/documentos/a b',
    'verdemex/documentos/<script>',
    '',
    `verdemex/documentos/${'a'.repeat(200)}`,
    null,
    42
  ]) {
    assert.equal(validateUploadFolder(folder, prefixes), null, String(folder));
  }
});

test('sanitizeFilenameForPublicId', () => {
  assert.equal(sanitizeFilenameForPublicId('Póliza de seguro (2026).pdf'), 'Poliza_de_seguro_2026');
  assert.equal(sanitizeFilenameForPublicId('../../etc/passwd'), 'etc_passwd');
  assert.equal(sanitizeFilenameForPublicId('x'.repeat(100)).length, 60);
  assert.equal(sanitizeFilenameForPublicId(), '');
});

test('generatePublicId es único y lo decide el servidor', () => {
  assert.equal(generatePublicId('factura.pdf', 1700000000000, 'abcdef123456'), 'factura_1700000000000_abcdef123456');
  assert.equal(generatePublicId('???.pdf', 1, 'ff'), 'documento_1_ff');
  const a = generatePublicId('a.pdf');
  const b = generatePublicId('a.pdf');
  assert.notEqual(a, b);
  assert.match(a, /^a_\d+_[0-9a-f]{12}$/);
});
