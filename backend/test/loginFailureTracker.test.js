import test from 'node:test';
import assert from 'node:assert/strict';
import { createLoginFailureTracker } from '../src/utils/loginFailureTracker.js';

test('bloquea la cuenta al llegar al límite de fallos', () => {
  const tracker = createLoginFailureTracker({ limit: 3, windowMs: 1000, now: () => 0 });
  assert.equal(tracker.isBlocked(1), false);
  tracker.recordFailure(1);
  tracker.recordFailure('1'); // mismo id aunque llegue como texto
  assert.equal(tracker.isBlocked(1), false);
  tracker.recordFailure(1);
  assert.equal(tracker.isBlocked(1), true);
  assert.equal(tracker.failureCount(1), 3);
  assert.equal(tracker.isBlocked(2), false);
});

test('la ventana expira', () => {
  let clock = 0;
  const tracker = createLoginFailureTracker({ limit: 2, windowMs: 1000, now: () => clock });
  tracker.recordFailure('u');
  tracker.recordFailure('u');
  assert.equal(tracker.isBlocked('u'), true);
  clock = 1000;
  assert.equal(tracker.isBlocked('u'), false);
  assert.equal(tracker.failureCount('u'), 0);
});

test('ignora ids vacíos', () => {
  const tracker = createLoginFailureTracker({ limit: 1 });
  tracker.recordFailure(null);
  tracker.recordFailure(undefined);
  assert.equal(tracker.isBlocked(null), false);
});

test('no crece sin límite en memoria', () => {
  const tracker = createLoginFailureTracker({ limit: 5, windowMs: 1000, now: () => 0, maxEntries: 3 });
  for (let id = 0; id < 10; id += 1) tracker.recordFailure(id);
  const tracked = [...Array(10).keys()].filter((id) => tracker.failureCount(id) > 0);
  assert.ok(tracked.length <= 3, String(tracked.length));
  assert.ok(tracked.includes(9));
});

test('límite por cuenta: 100 por defecto y configurable', async () => {
  const { DEFAULT_LOGIN_ACCOUNT_LIMIT, getLoginAccountLimit } = await import('../src/utils/loginFailureTracker.js');
  assert.equal(DEFAULT_LOGIN_ACCOUNT_LIMIT, 100);
  assert.equal(getLoginAccountLimit({}), 100);
  assert.equal(getLoginAccountLimit({ LOGIN_ACCOUNT_RATE_LIMIT: '250' }), 250);
  assert.equal(getLoginAccountLimit({ LOGIN_ACCOUNT_RATE_LIMIT: '0' }), 100);
  assert.equal(getLoginAccountLimit({ LOGIN_ACCOUNT_RATE_LIMIT: 'abc' }), 100);
  const tracker = createLoginFailureTracker({ now: () => 0 });
  for (let i = 0; i < 99; i += 1) tracker.recordFailure('admin');
  assert.equal(tracker.isBlocked('admin'), false);
  tracker.recordFailure('admin');
  assert.equal(tracker.isBlocked('admin'), true);
});

test('el mensaje de bloqueo por cuenta habla de una hora', async () => {
  const { LOGIN_ACCOUNT_BLOCKED_BODY } = await import('../src/utils/loginFailureTracker.js');
  assert.deepEqual(LOGIN_ACCOUNT_BLOCKED_BODY, {
    error: 'Demasiados intentos para esta cuenta. Inténtalo de nuevo en una hora.',
    message: 'Demasiados intentos para esta cuenta. Inténtalo de nuevo en una hora.'
  });
});
