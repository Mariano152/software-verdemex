---
name: verdemex-security
description: Security hardening standards and attacker checklist for the Verdemex Express API and React app. Use when changing auth, routes, uploads, permissions, or when reviewing as an attacker.
---

# Verdemex security standards

## Access model
- Roles: `admin` (granular `permissions[]`), `operador`, `conductor`, `vendedor`. The superuser is identified in `config/permissions.js`.
- **Account creation is admin-only** (`POST /api/users` behind `users.manage`). The public `/api/auth/register` must not
  create accounts.
- Every route needs `verifyToken` plus `requirePermission(...)`, `requireRole(...)`, or `requireForecastAccess`.
  Checks in the frontend are cosmetic. The backend is the authority.
- Ownership: a `conductor` only sees their own driver record, and a `vendedor` only their own forecast rows.
  Check for IDOR on every `/:id`.

## Backend checklist
- `JWT_SECRET` is required. The server refuses to start without it, with no fallback string.
- `helmet()` is on, and `express-rate-limit` is applied to `/api/auth/login` (about 10 attempts per 15 minutes per IP and identifier).
- `express.json({ limit })` is set (about 1mb). Multer limits are realistic: about 25MB for documents and 10MB for photos,
  with a MIME allowlist.
- The Cloudinary upload signer only allows folders under the configured `verdemex/` prefix. It generates the `public_id` itself
  (the client cannot choose one, so existing files can't be overwritten) and sets `overwrite:false`.
- SQL is parameterized only (`$n`). Dynamic `ORDER BY` and column names come from an allowlist.
- Errors: the 500 response body has a generic Spanish message. Log the details on the server only. No stack traces outside development.
- CORS: list exact origins only. `credentials` stays as configured.
- Don't log passwords, tokens or API keys. The audit logger must redact `password`, `token` and `api_key` fields.
- Passwords are at least 8 characters. bcrypt cost stays at 10 or more. Login always answers "Invalid credentials", with no hint about which part was wrong.

## Frontend checklist
- No secrets in `VITE_*`. No `dangerouslySetInnerHTML` with server or user data.
- Tokens in query strings (`downloadToken`) are only accepted on download routes and must be short-lived.
- On a 401 from the API, clear the session and redirect to login.
- External links use `rel="noopener noreferrer"`.

## Attacker perspective: try to break it (statically)
1. Without a token: list every route and check each one is protected.
2. As a `conductor` or `vendedor` token: what admin data or mutation can you reach? Tamper with IDs (IDOR).
3. As an admin with few permissions: find routes missing `requirePermission`, or routes whose required permission is too weak.
4. Uploads: wrong MIME type, a huge file, path traversal in the folder or public_id, overwriting another file.
5. Injection: string-built SQL, `ORDER BY` from the query string, Odoo RPC domain built from user input.
6. JWT: `alg:none`, a weak or default secret, no expiry, a stale role after a permission change.
7. Denial of service: unbounded `limit` params, giant JSON bodies, regex on user input.
8. Data loss: any endpoint that deletes in bulk or cascades without a confirmation step or permission.

Verify statically or with unit tests. **Never start the server against the real DB** (see `verdemex-db-safety`).
