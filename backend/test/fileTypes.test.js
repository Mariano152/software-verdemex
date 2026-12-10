import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFileHeaders,
  isAllowedDocumentFile,
  isCloudinaryDeliveryUrl,
  normalizeMime,
  setFileHeaders
} from '../src/utils/fileTypes.js';

test('normalizeMime', () => {
  assert.equal(normalizeMime('Text/HTML; charset=utf-8'), 'text/html');
  assert.equal(normalizeMime(undefined), '');
});

test('isAllowedDocumentFile acepta documentos comunes', () => {
  assert.equal(isAllowedDocumentFile({ originalname: 'factura.PDF', mimetype: 'application/pdf' }), true);
  assert.equal(isAllowedDocumentFile({ originalname: 'foto.jpg', mimetype: 'image/jpeg' }), true);
  assert.equal(isAllowedDocumentFile({ originalname: 'cfdi.xml', mimetype: 'text/xml' }), true);
  // MIME genérico permitido si la extensión está en la lista
  assert.equal(isAllowedDocumentFile({ originalname: 'tabla.xlsx', mimetype: 'application/octet-stream' }), true);
  assert.equal(isAllowedDocumentFile({ originalname: 'tabla.xlsx', mimetype: '' }), true);
});

test('isAllowedDocumentFile bloquea HTML, SVG, scripts y MIME que no coincide', () => {
  assert.equal(isAllowedDocumentFile({ originalname: 'x.html', mimetype: 'text/html' }), false);
  assert.equal(isAllowedDocumentFile({ originalname: 'x.svg', mimetype: 'image/svg+xml' }), false);
  assert.equal(isAllowedDocumentFile({ originalname: 'x.exe', mimetype: 'application/octet-stream' }), false);
  assert.equal(isAllowedDocumentFile({ originalname: 'x.pdf', mimetype: 'text/html' }), false);
  assert.equal(isAllowedDocumentFile({ originalname: 'sin-extension', mimetype: 'application/pdf' }), false);
  assert.equal(isAllowedDocumentFile(null), false);
});

test('buildFileHeaders: inline solo para imágenes y PDF', () => {
  const pdf = buildFileHeaders({ mimeType: 'application/pdf', fileName: 'a.pdf', size: 10, inline: true });
  assert.match(pdf['Content-Disposition'], /^inline;/);
  assert.equal(pdf['Content-Type'], 'application/pdf');
  assert.equal(pdf['Content-Length'], '10');
  assert.equal(pdf['X-Content-Type-Options'], 'nosniff');

  const html = buildFileHeaders({ mimeType: 'text/html', fileName: 'a.html', inline: true });
  assert.match(html['Content-Disposition'], /^attachment;/);
  assert.equal(html['Content-Type'], 'application/octet-stream');
  assert.equal(html['Content-Length'], undefined);

  const jpg = buildFileHeaders({ mimeType: 'image/jpg', fileName: 'a.jpg', inline: true });
  assert.equal(jpg['Content-Type'], 'image/jpeg');
});

test('buildFileHeaders: nombre sin comillas ni saltos y filename* codificado', () => {
  const headers = buildFileHeaders({ mimeType: 'application/pdf', fileName: 'Pólíza "x"\r\nSet-Cookie: a(1)\'!*.pdf' });
  const value = headers['Content-Disposition'];
  assert.ok(!/[\r\n]/.test(value));
  const ascii = /filename="([^"]*)"/.exec(value)[1];
  assert.ok(!ascii.includes('"'));
  assert.match(ascii, /^Poliza x/);
  const encoded = /filename\*=UTF-8''(.*)$/.exec(value)[1];
  assert.ok(!/['()*!]/.test(encoded), encoded);
  assert.match(encoded, /P%C3%B3l%C3%ADza/);
  assert.match(encoded, /%28/);
});

test('buildFileHeaders: valores por defecto', () => {
  const headers = buildFileHeaders({});
  assert.match(headers['Content-Disposition'], /filename="archivo"/);
});

test('setFileHeaders aplica cada cabecera', () => {
  const set = {};
  setFileHeaders({ setHeader: (name, value) => { set[name] = value; } }, { mimeType: 'image/png', fileName: 'a.png', size: 3 });
  assert.equal(set['Content-Type'], 'image/png');
  assert.equal(set['Content-Length'], '3');
});

test('isCloudinaryDeliveryUrl solo acepta https://res.cloudinary.com', () => {
  assert.equal(isCloudinaryDeliveryUrl('https://res.cloudinary.com/demo/raw/upload/v1/a.pdf'), true);
  assert.equal(isCloudinaryDeliveryUrl('http://res.cloudinary.com/demo/a.pdf'), false);
  assert.equal(isCloudinaryDeliveryUrl('https://evil.com/res.cloudinary.com'), false);
  assert.equal(isCloudinaryDeliveryUrl('https://res.cloudinary.com.evil.com/a'), false);
  assert.equal(isCloudinaryDeliveryUrl('https://user:pw@res.cloudinary.com/a'), false);
  assert.equal(isCloudinaryDeliveryUrl('javascript:alert(1)'), false);
  assert.equal(isCloudinaryDeliveryUrl('uploads/a.pdf'), false);
  assert.equal(isCloudinaryDeliveryUrl(null), false);
});
