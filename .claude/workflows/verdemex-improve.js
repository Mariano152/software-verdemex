export const meta = {
  name: 'verdemex-improve',
  description: 'Verdemex improvement loop: per phase, an implementer plus 4 reviewer personas (code, client, hacker, a11y/perf), iterating until all pass',
  phases: [
    { title: 'P0 Security' }, { title: 'P1 Cleanup' }, { title: 'P2 Performance' },
    { title: 'P3 Design system' }, { title: 'P4 Mobile-first layout' }, { title: 'P5 Accessibility' },
    { title: 'P6a Dashboards' }, { title: 'P6b Vehicles' }, { title: 'P6c Fuel & maintenance' },
    { title: 'P6d People & routes' }, { title: 'P7 Tests' }, { title: 'FINAL Whole review' },
  ],
}

const MAX_ITER = 4
const ROOT = 'D:/Verdemex/software-verdemex'
const SCRATCH = 'C:/Users/maria/AppData/Local/Temp/claude/s/880353536423/scratchpad'

const GROUND_RULES = `
You are working in the Verdemex Fleet OS repo at ${ROOT} (React 19 + Vite frontend in frontend/, Express 5 + pg backend in backend/).
FIRST read ${ROOT}/CLAUDE.md and ${ROOT}/.claude/skills/verdemex-db-safety/SKILL.md and obey them.
ABSOLUTE RULES:
- NEVER touch the database: no migrations, no DB scripts, no psql, no starting the backend, no reading backend/.env, no destructive SQL. The DB holds irreplaceable production data. A hook blocks these; do not try to get around it.
- NEVER run git commit, push, stash, reset, clean, checkout, or restore. Do not delete or revert other people's work.
- NEVER remove an existing feature, route, field, button, or data the users currently see. Improve; don't amputate.
- Do not install new npm packages. Already available: helmet, express-rate-limit, multer@2 (backend); xlsx 0.20.3, react-icons, eslint-plugin-jsx-a11y, vitest (frontend).
- All user-visible copy is Spanish. No alert()/confirm().
- Windows machine; use the Bash tool (Git Bash) with forward-slash paths.
`

const PHASES = [
  { id: 'P0', title: 'P0 Security', skills: ['verdemex-security'], task: `
Backend security hardening (backend/src):
1. Admin-only accounts: make POST /api/auth/register stop creating accounts (respond 403 with a Spanish message, e.g. "El registro público está deshabilitado. Solicita una cuenta a un administrador."). Remove the unused register() from frontend/src/context/AuthProvider.jsx if nothing uses it. User creation stays via POST /api/users (users.manage). Check that userController.createUser validates role/permissions via sanitizePermissions and requires password >= 8 chars (also on update when a password is set).
2. JWT_SECRET: remove every fallback secret ('your-secret-key...') in middleware/auth.js and controllers/authController.js. Centralize in a small config/jwt.js that throws at startup if JWT_SECRET is missing or shorter than 32 chars. Import it in server.js early so boot fails fast.
3. server.js: add helmet() (API only, so the defaults are fine; disable crossOriginResourcePolicy only if downloads need it), app.disable('x-powered-by'), express.json({limit:'2mb'}) and urlencoded limit, and trust proxy 1 (Render). Remove the emoji message from /health (keep status OK).
4. Rate limit: express-rate-limit on POST /api/auth/login (windowMs 15min, limit 10, standardHeaders, Spanish JSON message). Also a general API limiter (e.g. 600 req / 15 min / IP).
5. Uploads: documentUpload fileSize 500MB -> 25MB; check photoUpload/driverUpload limits (<=10MB) and MIME allowlists. Handle MulterError LIMIT_FILE_SIZE in errorHandler with a 413 Spanish message.
6. controllers/uploadController.js Cloudinary signer: only allow folder values that start with the configured CLOUDINARY_DOCUMENTS_FOLDER / CLOUDINARY_VEHICLE_PHOTOS_FOLDER prefixes or 'verdemex/' (reject '..'); ignore client public_id and generate a unique one server-side (sanitized filename + timestamp + random); include overwrite:false in the signed params and return it so the frontend sends it. Then update the frontend code that calls /uploads/cloudinary-signature so it sends overwrite exactly as signed (grep for cloudinary-signature). Behavior must keep working.
7. errorHandler: for 5xx, return a generic Spanish message (no err.message from pg); keep 4xx messages. Stack only when NODE_ENV==='development'.
8. middleware/auth.js: accept downloadToken query only on GET download routes (keep current behavior otherwise). Check that the auditLogger redacts password/token/api_key/secret fields before saving.
9. Grep all routes again: every route must have verifyToken plus a permission/role guard. Fix any gap.
Verify: node --check on every changed backend file; cd frontend && npm run lint (no NEW errors) && npm run build.` },

  { id: 'P1', title: 'P1 Cleanup', skills: [], task: `
Code quality cleanup:
1. Fix ALL ESLint errors (currently 22) and as many warnings as is safe. vite.config.js __dirname: use fileURLToPath(new URL('.', import.meta.url)) or path.dirname(fileURLToPath(import.meta.url)). Fix react-hooks warnings carefully (no behavior change, no infinite loops).
2. Add eslint-plugin-jsx-a11y to frontend/eslint.config.js using its flat recommended config, but downgrade its rules to 'warn' for now (P5 fixes them). npm run lint must exit 0 with zero errors.
3. Remove dead files only after a grep proves they are unused: frontend/src/context/AuthContext.jsx (marked unused), frontend/src/components/Layout/Untitled-1.txt, frontend/src/data/mockData.js, frontend/src/assets/react.svg, and duplicate frontend/src/pages/Users/permissions.js vs permissions.jsx (keep the one that is imported; merge if both are). Also root temp_test_document.pdf and backend/test-table.js (a DB script; delete the file, never run it). Do NOT delete check-tables.js/check-users.js/setup-triggers.js; leave them.
4. Create frontend/src/lib/apiClient.js: a fetch wrapper that uses VITE_API_URL, adds the Authorization Bearer token from localStorage, parses JSON, throws Error objects with a friendly Spanish message plus status, and on 401 clears the auth storage and dispatches a window 'auth:expired' event (AuthProvider listens and logs out). Use it in AuthProvider and in the per-module api helpers (driverApi.js, routeApi.js, userApi.js, forecastApi.js) ONLY where the behavior stays identical. Do not mass-rewrite pages.
5. Remove frontend console.log calls (keep console.error inside catch blocks, or guard with import.meta.env.DEV).
Verify: npm run lint (0 errors) and npm run build.` },

  { id: 'P2', title: 'P2 Performance', skills: ['verdemex-design'], task: `
Frontend performance (target: entry JS chunk < 250 kB minified; Lighthouse 90+):
1. frontend/src/router/routes.jsx: convert every page import except Login to React.lazy, and wrap the route elements in <Suspense> with a lightweight, accessible page-loading fallback (role="status", Spanish "Cargando…", skeleton style using existing tokens). Create the fallback component in components/PageLoader/.
2. xlsx: grep its imports (utils/excelImport.js and others) and switch to dynamic import('xlsx') at the moment of use, so it lands in its own chunk.
3. vite.config.js: build.rollupOptions.output.manualChunks to split 'react-vendor' (react, react-dom, react-router-dom) and react-icons if it is big. Keep the aliases.
4. Check for obvious render waste on the heaviest pages (AnalyticsDashboard, GasolineDashboard): expensive computations in render without useMemo over large arrays. Fix only clear, safe cases.
5. index.html: add <link rel="preconnect"> only if there is a known external origin (Cloudinary res.cloudinary.com is used for images).
Verify: npm run build. Report the sizes of the entry chunk and the largest chunks in your summary.` },

  { id: 'P3', title: 'P3 Design system', skills: ['verdemex-design'], task: `
Design-system refresh. Follow .claude/skills/verdemex-design/SKILL.md exactly.
1. frontend/src/index.css :root: add --color-primary-strong #2b7a1e, --color-warning-text #b45309, set --color-text-light to #5d6b5c, add spacing tokens --space-1..8, a type scale, --focus-ring, and --transition-fast/base. Change the font stack to system-ui, 'Segoe UI', Roboto, sans-serif.
2. Fix AA contrast app-wide: links and .btn-primary background use --color-primary-strong (keep the gradient feel with primary-strong to primary-dark), and so do text that uses --color-primary on light backgrounds (grep the CSS for var(--color-primary) used as 'color:' and for the hex #43b02a used as text). Warning text uses --color-warning-text.
3. Global :focus-visible ring for a, button, input, select, textarea, [tabindex]; remove any 'outline: none' that has no replacement (grep).
4. @media (prefers-reduced-motion: reduce) disables animations and transitions globally.
5. Replace the emoji icons in Layout.jsx (menu + logo), Login.jsx (logo + decorative leaves) and NotificationModal/ConfirmDialog with react-icons (Lucide 'react-icons/lu' preferred), aria-hidden on decorative ones. Keep the look intentional and cohesive.
6. Brand: create frontend/public/favicon.svg (a simple leaf mark in #2b7a1e/#97d700), and reference it in index.html. Delete public/vite.svg once it is unreferenced. index.html: <meta name="robots" content="noindex, nofollow">, <meta name="theme-color" content="#1a4d26">, <meta name="description" content="Sistema de gestión de flotilla de Verdemex">, title "Verdemex · Gestión de Flotilla". Add public/robots.txt with Disallow: /.
7. Login: remove the placeholder that reveals the admin account ("admin o admin@verdemex.local" becomes "usuario o correo"). Polish the login screen into a striking, professional first impression with the tokens.
Verify: npm run lint and npm run build. List any color pairs you introduced, with their computed contrast.` },

  { id: 'P4', title: 'P4 Mobile-first layout', skills: ['verdemex-design'], task: `
Mobile-first responsive shell. Desktop (>=1024px) must look at least as good as today.
1. Remove the forced 1440px viewport hack from frontend/index.html (the inline script) and from Layout.jsx (the useEffect that rewrites the viewport meta). The viewport stays width=device-width, initial-scale=1 (no maximum-scale restriction).
2. Layout.jsx/Layout.css: below 1024px the sidebar is an off-canvas drawer: a sticky top bar with a hamburger button (aria-expanded, aria-controls, aria-label "Abrir menú"), a backdrop, Esc and backdrop click close it, it closes on navigation, focus moves into it when it opens and returns to the button when it closes, and body scroll is locked while it is open. At >=1024px keep the collapsible sidebar. Add <main id="main-content"> and a skip link "Saltar al contenido".
3. Make every page container fluid: grep the page CSS for fixed widths (width: NNNpx, min-width over 360px) and grids that overflow; convert them to mobile-first (minmax, flex-wrap, auto-fit). Wrap every <table> that can be wide in a container with overflow-x:auto (create a reusable .table-scroll class in index.css and apply it). There must be no horizontal page scroll at 360px.
4. Touch targets >= 44px for buttons and nav items; inputs font-size >= 16px on mobile.
5. Give priority to the screens used on phones: Login, /profile (driver portal: Profile.jsx/.css), /forecast for sellers (ForecastDashboard), and /calificar. Make them excellent at 360–430px.
6. Modals (all *Modal.jsx and their CSS): on small screens use full-width, max-height 100dvh, an internal scroll, and keep the actions visible.
Verify: npm run lint and npm run build. Explain the breakpoints you used.` },

  { id: 'P5', title: 'P5 Accessibility', skills: ['verdemex-design'], task: `
Accessibility pass (WCAG 2.2 AA):
1. Create a reusable hook frontend/src/hooks/useDialogA11y.js (focus trap, initial focus, Esc to close, restore focus to the opener, body scroll lock) and apply it to ConfirmDialog, NotificationModal, and every custom modal in pages/** (grep for 'modal-overlay' and '*Modal.jsx'). Add role="dialog", aria-modal="true", aria-labelledby.
2. Fix every eslint-plugin-jsx-a11y warning (labels associated with controls, click handlers on non-interactive elements become buttons or get keyboard support, alt text, and so on). Then switch the jsx-a11y rules back from 'warn' to the recommended 'error' in eslint.config.js. Lint must exit 0.
3. Forms: required fields marked with aria-required, error messages linked through aria-describedby, and status/error banners using role="status"/role="alert".
4. Headings: one h1 per page and no skipped levels in the main pages.
5. Spanish accents in VISIBLE copy only (JSX text, labels, placeholders, aria-label, title, button text, and the Layout SECTION_METADATA captions/labels): Contraseña, Vehículos, Gestión, Bitácora, Administración, Información, Calificación, Próximos, Máxima, Operación, Planeación, Sesión, etc. NEVER change object keys, enum/status values, values sent to or compared with the API or DB, route paths, CSS class names, or column names parsed by excelImport.js or the CSV export headers that might be parsed elsewhere. When in doubt, leave it.
Verify: npm run lint (0 errors) and npm run build.` },

  { id: 'P6a', title: 'P6a Dashboards', skills: ['verdemex-design'], task: `
Polish these pages to a premium, cohesive standard with the design system, mobile-first, without removing any data or feature: Dashboard (pages/Dashboard), Analytics (pages/Analytics, 2.6k lines), DriverAnalytics, PipasAnalytics, RouteAnalytics, Sales (Odoo), Forecast, Notifications/AuditLogDashboard.
- Consistent page header (h1 + caption + primary action), KPI tiles with tabular numbers and es-MX formatting, card spacing on the token scale, skeleton loading states, meaningful empty and error states (Spanish, with an action).
- Charts: keep the existing chart implementation; make colors use the tokens, add text alternatives/visible values where missing, and make them responsive.
- If AnalyticsDashboard.jsx can be split safely into subcomponents in the same folder (pure moves of JSX plus props), do so to improve maintainability; otherwise leave the structure.
Verify: npm run lint and npm run build.` },

  { id: 'P6b', title: 'P6b Vehicles', skills: ['verdemex-design'], task: `
Polish the Vehicles module (pages/Vehicles/** including Sections/**, plus Reports/VehicleReports): list, create (multi-step form), detail, edit, file/expediente, QR view, status history, photos/documents/maintenance/gasoline/parameter sections and their modals.
- Consistent headers, form layout (labels above the input, clear required markers, inline validation messages), step indicator accessibility, responsive galleries and tables, consistent status badges (with text, not color only), document-expiry indicators readable without color.
- No feature, field or data removed. No API contract changes.
Verify: npm run lint and npm run build.` },

  { id: 'P6c', title: 'P6c Fuel & maintenance', skills: ['verdemex-design'], task: `
Polish Diesel (pages/Gasoline/**), Inventory/pipas (pages/Inventory/**), and Maintenance (pages/Maintenance/**): dashboards, global record modals, filters and tables.
- Filters collapse into a toggleable panel on mobile, tables use .table-scroll or cards on small screens, numeric columns are right-aligned with tabular-nums, liters/km/currency are formatted es-MX, and the record modals get clear sections and visible actions.
- No feature, field or data removed. No API contract changes.
Verify: npm run lint and npm run build.` },

  { id: 'P6d', title: 'P6d People & routes', skills: ['verdemex-design'], task: `
Polish Drivers (pages/Drivers/**: list, create/edit, detail, documents, emergency contacts, history, ratings, global rating page /calificar), Routes (pages/Orders/**: list, board, create/edit/detail; Reports/OrderReports, DriverReports), Users (pages/Users/**: list, create/edit forms, permissions UI, Profile driver portal), and Errors (NotFound, Unauthorized).
- Rating inputs are keyboard and screen-reader friendly, the permissions checklist is grouped and readable, the board view is usable on mobile (horizontal scroll with snap), and the error pages are friendly and branded with a way back.
- No feature, field or data removed. No API contract changes.
Verify: npm run lint and npm run build.` },

  { id: 'P7', title: 'P7 Tests', skills: [], task: `
Add automated tests (no DB, no network):
1. Frontend: vitest (already installed). Add "test": "vitest run" to frontend/package.json and a minimal config if needed (environment node is enough). Write tests for pure utils: utils/gasolinePerformance.js, pages/Drivers/driverRatingWeeks.js, pages/Vehicles/Sections/documentExpiryUtils.js, utils/vehicleLabels.js, pages/Users/permissions.*, pages/Orders/routeHelpers.js, lib/apiClient.js (mock global fetch and localStorage).
2. Backend: built-in node:test (no new dependency). Add "test": "node --test" to backend/package.json and tests in backend/test/*.test.js for config/permissions.js (sanitizePermissions, isSuperuser), utils/driverRatingWeek.js, config/jwt.js (throws without a secret), and the upload signer's folder validation and public_id generation (extract a pure function if needed; never import config/database.js in tests).
3. All tests pass: cd frontend && npm test; cd backend && npm test.` },
]

const FINAL = {
  id: 'FINAL', title: 'FINAL Whole review', skills: ['verdemex-security', 'verdemex-design'], task: `
Final integration pass over the ENTIRE change set (git diff HEAD, staged and unstaged). Fix any remaining blocker/major issue. Make sure lint, build and all tests pass. Make sure no feature was lost and the DB safety rules were respected everywhere (no new destructive SQL, no edited old migrations).`,
}

const REVIEW_SCHEMA = {
  type: 'object',
  properties: {
    persona: { type: 'string' },
    verdict: { type: 'string', enum: ['pass', 'fail'] },
    findings: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          severity: { type: 'string', enum: ['blocker', 'major', 'minor'] },
          file: { type: 'string' }, line: { type: 'number' },
          issue: { type: 'string' }, fix: { type: 'string' },
        },
        required: ['severity', 'issue'],
      },
    },
  },
  required: ['persona', 'verdict', 'findings'],
}

const IMPL_SCHEMA = {
  type: 'object',
  properties: {
    summary: { type: 'string' },
    filesChanged: { type: 'array', items: { type: 'string' } },
    checks: { type: 'string', description: 'lint/build/test commands run and their results' },
    manualSteps: { type: 'array', items: { type: 'string' }, description: 'Things the owner must do by hand (env vars, unrun migrations, deploy notes)' },
    notDone: { type: 'array', items: { type: 'string' } },
  },
  required: ['summary', 'filesChanged', 'checks'],
}

const PERSONAS = [
  { key: 'code', name: 'Code reviewer', focus: 'Section 1 (Code reviewer). You MUST run: cd frontend && npm run lint && npm run build, and backend node --check on changed files (and npm test where it exists). Any failure is a blocker. Also check for any lost feature or behavior change versus HEAD (compare with git diff).' },
  { key: 'client', name: 'Client / end user', focus: 'Section 2 (Client). Judge the changed UI as the admin (1440px desktop), the operador (tablet), the conductor (360px phone) and the vendedor (iPhone). Read the JSX and CSS to evaluate layout at those widths, copy quality (Spanish), clarity, and polish. Flag anything that looks broken, confusing, cramped, inconsistent, or missing compared with before.' },
  { key: 'hacker', name: 'Hacker', focus: 'Section 3 (Hacker), plus the attacker checklist in .claude/skills/verdemex-security/SKILL.md. Try to find auth bypasses, IDOR, injection, upload abuse, secret leaks, XSS, DoS, and ANY path to deleting or corrupting DB data. Static analysis only; never start the server.' },
  { key: 'a11yperf', name: 'Accessibility & performance auditor', focus: `Section 4. Compute the contrast of the color pairs you see changed (write a tiny node script in ${SCRATCH} if needed). For bundle size, run: cd frontend && npx vite build --outDir ${SCRATCH}/perfbuild --emptyOutDir (never build into frontend/dist concurrently).` },
]

function implementerPrompt(ph, iter, findings) {
  const skillList = ['verdemex-db-safety', ...ph.skills].map((s) => `${ROOT}/.claude/skills/${s}/SKILL.md`).join(', ')
  const start = iter === 1
    ? `STEP 0: run \`git add -A\` in ${ROOT} (this stages the previously approved work as a checkpoint, so reviewers only see this phase's changes in \`git diff\`).\n\nYOUR TASK (phase ${ph.id} — ${ph.title}):\n${ph.task}`
    : `You are fixing review findings for phase ${ph.id} — ${ph.title}. Do NOT run git add. The phase task was:\n${ph.task}\n\nREVIEWERS FOUND THESE ISSUES (fix every blocker and major; fix minors when cheap and safe; if you disagree with a finding, explain why in notDone):\n${JSON.stringify(findings, null, 2)}`
  return `${GROUND_RULES}\nAlso read these skills: ${skillList}.\n\n${start}\n\nWork carefully and completely. Run the verification commands and report honestly.`
}

function reviewerPrompt(ph, p, implReport) {
  return `${GROUND_RULES}
You are the **${p.name}** reviewer for phase ${ph.id} — ${ph.title}. You are READ-ONLY: never edit, create, or delete project files (scratch files are allowed only in ${SCRATCH}).
Read ${ROOT}/.claude/skills/verdemex-review-personas/SKILL.md and apply ${p.focus}
Changes to review: run \`git diff\` and \`git status --short\` in ${ROOT} (unstaged = this phase; staged = earlier approved work${ph.id === 'FINAL' ? '; for this FINAL review use `git diff HEAD` to see everything' : ''}). Read the surrounding code as needed.
The phase goal was:\n${ph.task}\n
The implementer reported:\n${JSON.stringify(implReport ?? {}, null, 2)}\n
Report only real, specific problems with file and line and a concrete fix. verdict = "fail" if any blocker or major finding exists, otherwise "pass".`
}

async function runPhase(ph) {
  let findings = null
  let impl = null
  const history = []
  for (let iter = 1; iter <= MAX_ITER; iter++) {
    impl = await agent(implementerPrompt(ph, iter, findings), { label: `${ph.id}:implement#${iter}`, phase: ph.title, schema: IMPL_SCHEMA })
    const reviews = await parallel(PERSONAS.map((p) => () =>
      agent(reviewerPrompt(ph, p, impl), { label: `${ph.id}:${p.key}#${iter}`, phase: ph.title, schema: REVIEW_SCHEMA })))
    const valid = reviews.filter(Boolean)
    const serious = valid.flatMap((r) => (r.findings || [])
      .filter((f) => f.severity === 'blocker' || f.severity === 'major')
      .map((f) => ({ persona: r.persona, ...f })))
    const minors = valid.flatMap((r) => (r.findings || []).filter((f) => f.severity === 'minor').map((f) => ({ persona: r.persona, ...f })))
    history.push({ iter, serious: serious.length, minors: minors.length, missingReviews: reviews.length - valid.length })
    if (serious.length === 0 && valid.length === PERSONAS.length) {
      return { id: ph.id, status: 'passed', iterations: iter, impl, minorsLeft: minors, history }
    }
    findings = serious.length ? [...serious, ...minors.slice(0, 15)] : minors
  }
  return { id: ph.id, status: 'unresolved', iterations: MAX_ITER, impl, unresolved: findings, history }
}

const only = Array.isArray(args?.only) ? args.only : null
const selected = [...PHASES, FINAL].filter((p) => !only || only.includes(p.id))
const results = []
for (const ph of selected) {
  results.push(await runPhase(ph))
}

return {
  summary: results.map((r) => ({ id: r.id, status: r.status, iterations: r.iterations, history: r.history })),
  manualSteps: results.flatMap((r) => r.impl?.manualSteps || []),
  notDone: results.flatMap((r) => (r.impl?.notDone || []).map((n) => `${r.id}: ${n}`)),
  unresolved: results.filter((r) => r.status === 'unresolved').map((r) => ({ id: r.id, findings: r.unresolved })),
  minorsLeft: results.flatMap((r) => (r.minorsLeft || []).map((m) => ({ phase: r.id, ...m }))),
  checks: results.map((r) => ({ id: r.id, checks: r.impl?.checks })),
}
