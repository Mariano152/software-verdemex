import test from 'node:test';
import assert from 'node:assert/strict';

process.env.JWT_SECRET = 'secreto-de-prueba-con-mas-de-32-caracteres!!';
const { default: jwt } = await import('jsonwebtoken');
const { apiKey, loginKey, normalizeLoginIdentifier } = await import('../src/middleware/rateLimiters.js');

const sign = (payload) => jwt.sign(payload, process.env.JWT_SECRET, { algorithm: 'HS256', expiresIn: '1h' });

test('normalizeLoginIdentifier usa identifier, luego username, luego email', () => {
  assert.equal(normalizeLoginIdentifier({ identifier: ' Ana ', username: 'x' }), 'ana');
  assert.equal(normalizeLoginIdentifier({ username: 'Pedro' }), 'pedro');
  assert.equal(normalizeLoginIdentifier({ email: 'A@B.MX' }), 'a@b.mx');
  assert.equal(normalizeLoginIdentifier({ identifier: { $ne: 1 } }), '');
  assert.equal(normalizeLoginIdentifier(undefined), '');
  assert.equal(normalizeLoginIdentifier({ identifier: 'x'.repeat(500) }).length, 200);
});

test('loginKey combina IP y cuenta', () => {
  const key = loginKey({ ip: '10.0.0.1', body: { identifier: 'Ana' } });
  assert.equal(key, '10.0.0.1|ana');
  assert.notEqual(loginKey({ ip: '10.0.0.2', body: { identifier: 'ana' } }), key);
});

test('apiKey usa el id del usuario con un token de sesión válido', () => {
  assert.equal(apiKey({ ip: '1.2.3.4', headers: { authorization: `Bearer ${sign({ id: 5 })}` } }), 'user:5');
});

test('apiKey usa la IP sin token, con token inválido o con token de descarga', () => {
  assert.equal(apiKey({ ip: '1.2.3.4', headers: {} }), 'ip:1.2.3.4');
  assert.equal(apiKey({ ip: '1.2.3.4', headers: { authorization: 'Bearer basura' } }), 'ip:1.2.3.4');
  assert.equal(apiKey({ ip: '1.2.3.4', headers: { authorization: `Bearer ${sign({ id: 5, purpose: 'download' })}` } }), 'ip:1.2.3.4');
});

test('loginAccountLimiter responde el mismo 429 que el contador por id (sin oráculo de cuentas)', async () => {
  const { loginAccountLimiter } = await import('../src/middleware/rateLimiters.js');
  const { LOGIN_ACCOUNT_BLOCKED_BODY, getLoginAccountLimit } = await import('../src/utils/loginFailureTracker.js');
  const limit = getLoginAccountLimit();
  assert.equal(limit, 100);

  const run = () => new Promise((resolve) => {
    const res = {
      statusCode: 200,
      headers: {},
      headersSent: false,
      setHeader(name, value) { this.headers[name] = value; },
      getHeader(name) { return this.headers[name]; },
      append() {},
      status(code) { this.statusCode = code; return this; },
      send(body) { resolve({ status: this.statusCode, body }); return this; },
      json(body) { resolve({ status: this.statusCode, body }); return this; },
      end() { resolve({ status: this.statusCode }); },
      on() {}
    };
    loginAccountLimiter({ ip: '9.9.9.9', method: 'POST', body: { identifier: 'cuenta-prueba' }, headers: {}, app: { get: () => false } }, res, () => resolve({ status: 'next' }));
  });

  for (let i = 0; i < limit; i += 1) {
    assert.equal((await run()).status, 'next');
  }
  const blocked = await run();
  assert.equal(blocked.status, 429);
  assert.deepEqual(blocked.body, { ...LOGIN_ACCOUNT_BLOCKED_BODY });
});
