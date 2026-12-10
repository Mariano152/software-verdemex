import test from 'node:test';
import assert from 'node:assert/strict';

process.env.JWT_SECRET = 'secreto-de-prueba-con-mas-de-32-caracteres!!';
const { default: jwt } = await import('jsonwebtoken');
const {
  authenticateRequest,
  isDownloadRequest,
  signDownloadToken,
  verifyJwt
} = await import('../src/middleware/tokenAuth.js');

const sessionToken = (payload = { id: 7, role: 'admin' }, options = {}) =>
  jwt.sign(payload, process.env.JWT_SECRET, { algorithm: 'HS256', expiresIn: '1h', ...options });

const req = ({ method = 'GET', url = '/api/users', token, query = {} } = {}) => ({
  method,
  originalUrl: url,
  headers: token ? { authorization: `Bearer ${token}` } : {},
  query
});

test('isDownloadRequest solo acepta GET a rutas de descarga', () => {
  assert.equal(isDownloadRequest(req({ url: '/api/vehicles/1/documents/2/download' })), true);
  assert.equal(isDownloadRequest(req({ url: '/api/vehicles/1/documents/2/download?fileIndex=0' })), true);
  assert.equal(isDownloadRequest(req({ url: '/api/gasoline-records/5/signature-download' })), true);
  assert.equal(isDownloadRequest(req({ method: 'POST', url: '/api/vehicles/1/documents/2/download' })), false);
  assert.equal(isDownloadRequest(req({ url: '/api/vehicles/download' })), false);
  assert.equal(isDownloadRequest(req({ url: '/api/users' })), false);
});

test('token de sesión en el encabezado', () => {
  const result = authenticateRequest(req({ token: sessionToken() }));
  assert.equal(result.user.id, 7);
});

test('sin token: 401', () => {
  assert.deepEqual(authenticateRequest(req()), { status: 401, error: 'Sesión no iniciada' });
});

test('token inválido, vencido o con otro algoritmo: 401 (sesión expirada)', () => {
  assert.deepEqual(authenticateRequest(req({ token: 'basura' })), { status: 401, error: 'Tu sesión expiró o no es válida. Inicia sesión de nuevo.' });
  assert.equal(authenticateRequest(req({ token: sessionToken({ id: 1 }, { expiresIn: -10 }) })).status, 401);
  const otherSecret = jwt.sign({ id: 1 }, 'otro-secreto-cualquiera-de-32-caracteres!!');
  assert.equal(authenticateRequest(req({ token: otherSecret })).status, 401);
  const hs512 = jwt.sign({ id: 1 }, process.env.JWT_SECRET, { algorithm: 'HS512' });
  assert.equal(authenticateRequest(req({ token: hs512 })).status, 401);
});

test('un token de descarga no sirve como sesión', () => {
  const downloadToken = signDownloadToken({ id: 7, role: 'admin' });
  const result = authenticateRequest(req({ token: downloadToken }));
  assert.deepEqual(result, { status: 403, error: 'Token no válido para esta operación' });
});

test('downloadToken por query solo en descargas GET y con purpose=download', () => {
  const downloadToken = signDownloadToken({ id: 7, role: 'conductor', driver_id: 3 });
  const ok = authenticateRequest(req({ url: '/api/drivers/3/documents/1/download', query: { downloadToken } }));
  assert.equal(ok.user.id, 7);
  assert.equal(ok.user.driverId, 3);
  assert.equal(ok.user.purpose, 'download');

  // En una ruta que no es de descarga se ignora (401).
  assert.equal(authenticateRequest(req({ url: '/api/users', query: { downloadToken } })).status, 401);
  // Un token de sesión por query no se acepta.
  const viaQuery = authenticateRequest(req({ url: '/api/drivers/3/documents/1/download', query: { downloadToken: sessionToken() } }));
  assert.deepEqual(viaQuery, { status: 403, error: 'Enlace de descarga no válido' });
  // Valores que no son texto se ignoran.
  assert.equal(authenticateRequest(req({ url: '/api/drivers/3/documents/1/download', query: { downloadToken: ['a'] } })).status, 401);
});

test('el token de descarga dura 15 minutos', () => {
  const decoded = verifyJwt(signDownloadToken({ id: 1, role: 'admin' }));
  assert.equal(decoded.exp - decoded.iat, 15 * 60);
});

test('authenticateRequest acepta un verificador inyectado', () => {
  const result = authenticateRequest(req({ token: 'x' }), () => ({ id: 99 }));
  assert.deepEqual(result, { user: { id: 99 } });
});
