# Verdemex — Sistema de Gestión de Flotilla ("Fleet OS")

Internal, login-only web app for Verdemex (Mexico) staff. It covers the fleet (vehicles, documents,
photos, maintenance), diesel loads and tanker ("pipa") inventory, drivers and their weekly ratings,
routes, analytics, Odoo sales, and the sales forecast. Roles: `admin` (granular permissions;
superuser = `admin@verdemex.local`), `operador`, `conductor` (driver portal at `/profile`), `vendedor`
(forecast only). Everything users see is written in **Spanish**.

## Stack
- **frontend/**: React 19 + Vite 7, react-router 7, plain CSS (one `.css` file per component), `fetch`,
  react-icons, xlsx. Deployed on Vercel; `vercel.json` proxies `/api/*` to Render.
- **backend/**: Node 20, Express 5 (ESM), `pg` (Supabase/Postgres), JWT + bcrypt, multer (memory),
  Cloudinary, winston. Deployed on Render. Odoo is reached via JSON-RPC (`services/odooService.js`).
- DB schema lives in `backend/src/migrations/NNN_*.sql`, numbered sequentially. Add new files; never edit applied ones.

## Structure
- `frontend/src/pages/<Module>/`: page components, their CSS, and a per-module API helper (`driverApi.js`, ...)
- `frontend/src/components/`: Layout (sidebar), Login, ConfirmDialog, NotificationModal, ProtectedRoute
- `frontend/src/router/routes.jsx`: every route, with `allowedRoles` and `requiredPermission`
- `backend/src/{routes,controllers,models,middleware,services,config}`: layered. Permissions are in `config/permissions.js`.
- Frontend aliases: `@components`, `@pages`, `@hooks`, `@context`

## Design style
- Green "eco-operational" look. The tokens are in `frontend/src/index.css` `:root`: primary `#43b02a`,
  primary-dark `#1a4d26`, accent `#97d700`, bg `#f8fbf6`, text `#203126`, danger `#c24132`.
- Soft green-tinted shadows (`--shadow-sm/md/lg`), rounded corners (`--radius-sm/md/lg` = 10/16/22px), gradient primary buttons.
- Font: system stack (`Segoe UI`, Tahoma...). Tone: professional, concise, Spanish copy.
- Always use the CSS variables. Don't hard-code new colors.

## Rules
- **NEVER touch the database.** It holds production data. Don't run migrations, DB scripts or destructive SQL, and don't start the backend.
  New schema changes go in additive, unrun migration files. See the `verdemex-db-safety` skill; `.claude/hooks/db-guard.mjs` enforces this.
- Skills: `verdemex-design`, `verdemex-security`, `verdemex-review-personas`, `verdemex-improve-loop`.
- Third-party `ecc-*` skills (Everything Claude Code: coding-standards, verification-loop, react-patterns, react-testing, backend-patterns, error-handling, api-design, frontend-a11y) are generic guidance; project rules and `verdemex-db-safety` override them.
- **No `alert()` or `confirm()` in the browser.** Use `NotificationModal` / `ConfirmDialogProvider` (see `REGLA_UI_FRONTEND_CALIDAD.md`).
  Show users friendly errors. Never show stack traces or URLs.
- Mobile-first: design small screens first, then use `min-width` media queries. Touch targets are at least 44px.
- Accessible (WCAG AA): text contrast at least 4.5:1, a visible `:focus-visible`, labels on every input, `aria-label`
  on icon-only buttons, real `<button>`/`<a>`, and modals that trap focus and close on Esc.
- Fast (Lighthouse 90+): lazy-load routes with `React.lazy`, keep the initial JS small, and import heavy libs (xlsx) dynamically.
- SEO basics: `lang="es"`, a meaningful `<title>`, a real favicon. This app is private, so use `noindex`.
- Security: every new backend route gets `verifyToken` plus `requirePermission(...)`. Use parameterized SQL only (`$1`).
  Never use `VITE_*` for secrets.
- Add no unnecessary dependencies. Ask before adding any package.

## Commands
```bash
# backend (needs backend/.env, see .env.example)
cd backend && npm install && npm run dev      # OWNER ONLY (live DB). Claude/agents: node --check + npm test
# frontend (Vite proxies /api -> :3000)
cd frontend && npm install && npm run dev     # http://localhost:5173
npm run lint                                  # ESLint
npm run build && npm run preview              # production build + local preview
```
