import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  API_URL,
  ApiError,
  AUTH_EXPIRED_EVENT,
  AUTH_TOKEN_KEY,
  AUTH_USER_KEY,
  apiRequest,
  clearAuthStorage,
  getAuthToken
} from './apiClient';

const APP_ORIGIN = 'http://localhost:5173';

const createStorage = () => {
  const store = new Map();
  return {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: (key) => store.delete(key),
    clear: () => store.clear()
  };
};

const jsonResponse = (status, body) => ({
  ok: status >= 200 && status < 300,
  status,
  json: () => (body === undefined ? Promise.reject(new Error('sin cuerpo')) : Promise.resolve(body))
});

const resolveUrl = (path) => `${API_URL}${path}`;

let fetchMock;
let dispatchEvent;

beforeEach(() => {
  fetchMock = vi.fn();
  dispatchEvent = vi.fn();
  vi.stubGlobal('localStorage', createStorage());
  vi.stubGlobal('fetch', fetchMock);
  vi.stubGlobal('window', { location: { origin: APP_ORIGIN }, dispatchEvent });
  localStorage.setItem(AUTH_TOKEN_KEY, 'token-de-sesion');
  localStorage.setItem(AUTH_USER_KEY, '{"id":1}');
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('apiRequest: petición', () => {
  it('agrega el token de sesión y antepone API_URL', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { ok: true }));
    const data = await apiRequest('/users');

    expect(data).toEqual({ ok: true });
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe(resolveUrl('/users'));
    expect(options.method).toBe('GET');
    expect(options.headers.Authorization).toBe('Bearer token-de-sesion');
  });

  it('agrega la diagonal inicial si la ruta no la trae', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, {}));
    await apiRequest('routes');
    expect(fetchMock.mock.calls[0][0]).toBe(resolveUrl('/routes'));
  });

  it('serializa objetos como JSON', async () => {
    fetchMock.mockResolvedValue(jsonResponse(201, { id: 5 }));
    await apiRequest('/routes', { method: 'POST', body: { origen: 'A' } });

    const [, options] = fetchMock.mock.calls[0];
    expect(options.body).toBe('{"origen":"A"}');
    expect(options.headers['Content-Type']).toBe('application/json');
  });

  it('envía FormData sin tocarla ni fijar Content-Type', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, {}));
    const form = new FormData();
    form.append('campo', 'valor');
    await apiRequest('/uploads', { method: 'POST', body: form });

    const [, options] = fetchMock.mock.calls[0];
    expect(options.body).toBe(form);
    expect(options.headers['Content-Type']).toBeUndefined();
  });

  it('no envía el token con auth:false', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, {}));
    await apiRequest('/auth/login', { method: 'POST', body: {}, auth: false });
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBeUndefined();
  });

  it('no envía Authorization si no hay sesión', async () => {
    localStorage.clear();
    fetchMock.mockResolvedValue(jsonResponse(200, {}));
    await apiRequest('/users');
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBeUndefined();
  });

  it('devuelve {} cuando la respuesta no tiene cuerpo JSON', async () => {
    fetchMock.mockResolvedValue(jsonResponse(204, undefined));
    await expect(apiRequest('/routes/1', { method: 'DELETE' })).resolves.toEqual({});
  });
});

describe('apiRequest: URLs absolutas', () => {
  it('rechaza dominios ajenos sin llamar a fetch (no filtra el token)', async () => {
    for (const url of ['https://evil.example.com/robar', '//evil.example.com/x', 'javascript:alert(1)', 'data:text/html,hola']) {
      await expect(apiRequest(url)).rejects.toBeInstanceOf(ApiError);
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('acepta URLs absolutas del mismo origen', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, {}));
    await apiRequest(`${APP_ORIGIN}/api/users`);
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe(`${APP_ORIGIN}/api/users`);
    expect(options.headers.Authorization).toBe('Bearer token-de-sesion');
  });
});

describe('apiRequest: errores', () => {
  it('error de red: mensaje amigable y status 0', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    const error = await apiRequest('/users').catch((e) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error.status).toBe(0);
    expect(error.message).toMatch(/No se pudo conectar con el servidor/);
  });

  it('401: limpia la sesión y emite auth:expired', async () => {
    fetchMock.mockResolvedValue(jsonResponse(401, { error: 'Token inválido' }));
    const error = await apiRequest('/users').catch((e) => e);

    expect(error.status).toBe(401);
    expect(error.message).toBe('Tu sesión expiró. Inicia sesión de nuevo.');
    expect(getAuthToken()).toBeNull();
    expect(localStorage.getItem(AUTH_USER_KEY)).toBeNull();
    expect(dispatchEvent).toHaveBeenCalledTimes(1);
    expect(dispatchEvent.mock.calls[0][0].type).toBe(AUTH_EXPIRED_EVENT);
  });

  it('401 con auth:false: no cierra la sesión y muestra el mensaje del servidor', async () => {
    fetchMock.mockResolvedValue(jsonResponse(401, { error: 'Usuario o contraseña incorrectos.' }));
    const error = await apiRequest('/auth/login', { method: 'POST', body: {}, auth: false }).catch((e) => e);

    expect(error.message).toBe('Usuario o contraseña incorrectos.');
    expect(getAuthToken()).toBe('token-de-sesion');
    expect(dispatchEvent).not.toHaveBeenCalled();
  });

  it('usa el mensaje del servidor (message antes que error)', async () => {
    fetchMock.mockResolvedValue(jsonResponse(400, { message: 'Dato inválido', error: 'otro' }));
    const error = await apiRequest('/routes', { method: 'POST', body: {} }).catch((e) => e);
    expect(error.message).toBe('Dato inválido');
    expect(error.status).toBe(400);
    expect(error.data).toEqual({ message: 'Dato inválido', error: 'otro' });
  });

  it('respeta errorKeys', async () => {
    fetchMock.mockResolvedValue(jsonResponse(400, { message: 'genérico', detalle: 'específico' }));
    const error = await apiRequest('/x', { errorKeys: ['detalle'] }).catch((e) => e);
    expect(error.message).toBe('específico');
  });

  it('403/413/429 sin mensaje: prefiere el texto del status sobre fallbackMessage', async () => {
    const cases = {
      403: 'No tienes permiso para realizar esta acción.',
      413: 'El archivo es demasiado grande.',
      429: 'Demasiadas solicitudes. Espera un momento e inténtalo de nuevo.'
    };
    for (const [status, expected] of Object.entries(cases)) {
      fetchMock.mockResolvedValueOnce(jsonResponse(Number(status), {}));
      const error = await apiRequest('/x', { fallbackMessage: 'No se pudo guardar' }).catch((e) => e);
      expect(error.message).toBe(expected);
    }
  });

  it('500 sin mensaje: usa fallbackMessage y, sin él, el mensaje por defecto', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(500, {}));
    const withFallback = await apiRequest('/x', { fallbackMessage: 'No se pudo guardar la ruta' }).catch((e) => e);
    expect(withFallback.message).toBe('No se pudo guardar la ruta');

    fetchMock.mockResolvedValueOnce(jsonResponse(500, undefined));
    const withoutFallback = await apiRequest('/x').catch((e) => e);
    expect(withoutFallback.message).toBe('No se pudo completar la operación. Inténtalo de nuevo.');
  });

  it('404 sin mensaje ni fallback: texto del status', async () => {
    fetchMock.mockResolvedValue(jsonResponse(404, {}));
    const error = await apiRequest('/x').catch((e) => e);
    expect(error.message).toBe('No se encontró la información solicitada.');
  });

  it('ignora mensajes vacíos o que no son texto', async () => {
    fetchMock.mockResolvedValue(jsonResponse(400, { message: '   ', error: { code: 1 } }));
    const error = await apiRequest('/x', { fallbackMessage: 'Revisa los datos' }).catch((e) => e);
    expect(error.message).toBe('Revisa los datos');
  });
});

describe('clearAuthStorage', () => {
  it('borra token y usuario', () => {
    clearAuthStorage();
    expect(getAuthToken()).toBeNull();
    expect(localStorage.getItem(AUTH_USER_KEY)).toBeNull();
  });
});
