# CIVICCARE — Project Implementation & Security Report

## 1. Existing Architecture Preserved
CIVICCARE keeps its original full-stack architecture without replacing the database, ORM, or web framework:
- **Frontend**: React 19, Vite 8, React Router 7, Lucide React, Leaflet / React Leaflet, Recharts, and existing CSS (`src/App.css`).
- **Backend**: Node.js (>=20), Express 5, Prisma ORM (`backend/prisma/schema.prisma`, existing migrations, and `backend/prisma/seed.js`), PostgreSQL, JWT auth, `bcryptjs` password hashing, Multer uploads, Zod 4 validation, Helmet, CORS, and `express-rate-limit`.
- **Single-process hosting**: Root `/server.js` serves the Express API, authorized media routes, and Vite dev middleware (or production `dist/` static build with SPA fallback) on `0.0.0.0:3000`.
- **Honest database handling**: `backend/src/config/db.js` preserves the real `PrismaClient`. When `DATABASE_URL` or generated Prisma client bindings are absent in the runtime environment, protected/data endpoints return HTTP `503` instead of crashing or returning fake records.

## 2. Key Changes Made

### Backend Hardening & Workflow Integrity
- **Central security utilities** (`backend/src/utils/security.js`): CSPRNG complaint numbers (`CC-YYYY-XXXXXX`), strict UUID checks, role-aware complaint status transition rules, magic-byte image detection (`JPEG`, `PNG`, `GIF`, `WebP`), safe upload path confinement, HTTPS-only external URL checks blocking localhost/private/metadata IP ranges, and CSV formula neutralization.
- **Strict verification workflow**:
  - `PENDING → IN_PROGRESS → RESOLVED` (alternative: `REJECTED`).
  - Officers can **never** set `RESOLVED` or `REJECTED` directly (`officer.controller.js`, `complaint.controller.js`, `validateComplaintTransition`).
  - Submitting a resolution report keeps `status: 'IN_PROGRESS'`, sets `resolutionSubmittedAt`, clears verification timestamps, and notifies citizens and admins.
  - Only an admin calling `POST /api/admin/complaints/:id/verify` (`approved: true`) promotes a complaint to `RESOLVED` with `verifiedAt`, `verifiedBy`, and `resolvedAt`.
  - Rejecting verification returns the complaint to `IN_PROGRESS` and clears `resolutionSubmittedAt` so officers can resubmit rework.
  - Duplicate assignment acceptance and duplicate resolution submission are blocked with HTTP `409`.
  - Citizen feedback requires `status === 'RESOLVED'` and a non-null `verifiedAt`.
- **Authentication & session handling** (`auth.controller.js`, `settings.controller.js`, `admin.routes.js`, `prisma/seed.js`):
  - Replaced native `argon2` addon with pure-JS `bcryptjs` so installations work cleanly across container platforms; removed `argon2` from `backend/package.json`.
  - Minimum 8-character password enforcement across registration, password change, and officer provisioning.
  - Uniform login error messages and dummy password comparison to prevent account enumeration.
  - `HttpOnly` refresh cookie (`cc_refresh`) with CSRF protection (`Origin`/`Host` or `X-Requested-With: CIVICCARE`).
- **Authorized media serving** (`backend/src/routes/media.routes.js`, `backend/src/app.js`):
  - Replaced unrestricted `express.static('/uploads')` with an authorized media route mounted at `/uploads` and `/api/uploads`.
  - Blocks path traversal (`400`), non-image extensions (`400`), unauthenticated access to private evidence (`401`), and cross-user access (`403`). Allows public access only for the platform logo and admin-verified resolved showcase images. Sets `X-Content-Type-Options: nosniff` and appropriate `Cache-Control`.
- **Upload verification** (`upload.middleware.js` + routes `complaints`, `officers`, `settings`, `system`):
  - Generates random temporary filenames instead of trusting client filenames.
  - Reads binary magic bytes after upload, rejects spoofed content, renames with content-derived extension, and deletes invalid/errored uploads automatically.
- **Validation, SSRF guard & Express 5 / Zod 4 compatibility**:
  - Updated `validate.middleware.js` for Zod 4 (`issues`) and Express 5 read-only `req.query`.
  - Updated `z.record(z.string(), z.boolean())` in `validators/index.js`.
  - Wired Zod validation into department updates, department head assignment, assignment creation, and all officer workflow actions.
  - Removed citizen-supplied `priority` from `createComplaintSchema` to block mass assignment.
  - Added HTTPS/private-IP blocking (`validateSafeExternalUrl`) to `ai.service.js`, `ai.controller.js`, and `system.controller.js`.
  - Allowlisted writable `SystemSettings` keys in `system.controller.js`.
  - Transactional assignment creation with `ComplaintStatusHistory` and active-officer enforcement in `assignments.routes.js`.
  - Public overview (`public.controller.js`) exposes resolution/before/after photos and counts as resolved only when `status === 'RESOLVED' && verifiedAt`.

### Frontend Security, Workflow & UX
- **Token storage & API client** (`src/authStorage.js`, `src/api.js`): Keeps access tokens in module memory instead of `localStorage`, purges legacy token keys, sends `credentials: 'include'` and `X-Requested-With: CIVICCARE`, defaults API calls to same-origin `/api`, adds silent session hydration via the `HttpOnly` refresh cookie, and dispatches a `civiccare:unauthorized` event for SPA navigation instead of hard reloads.
- **Protected images & safe maps** (`src/components/SharedUI.jsx`): Added `AuthImage` (fetches protected `/uploads/*` media with Bearer auth into revocable blob URLs), `sanitizeCsvCell`, `Pending Verification` badge state, and updated `MapPicker` so unset coordinates browse neutrally without placing a fake reported pin.
- **Citizen Portal** (`src/pages/CitizenPages.jsx`): Starts report coordinates as `null` (requiring explicit GPS capture or manual map pin before submit), auto-suggests department from category, displays read-only priority notice, replaces `window.confirm` with inline withdrawal confirmation, shows Pending Verification banner/step, gates feedback on admin-verified resolution, and uses `AuthImage`.
- **Officer Portal** (`src/pages/OfficerPages.jsx`): Displays Pending Admin Verification count/banner, locks duplicate resolution submissions while awaiting review, updates copy to "Submit Resolution for Verification", and uses `AuthImage`.
- **Admin Portal** (`src/pages/AdminPages.jsx`): Adds Pending Verification metric card and filter option, formula-safe CSV exports in both Analytics and Complaints views, locks assignment fields on closed complaints, shows Approve & Resolve / Reject & Reopen verification panel for submitted resolutions, and uses `AuthImage`.
- **Landing Page & Reliability** (`src/pages/LandingPage.jsx`, `src/App.jsx`, `src/App.css`): Honest offline database banner (`DB Offline` when API returns 503), React `ErrorBoundary`, responsive polish, accessible focus styles, and `prefers-reduced-motion` support.

## 3. Security Issues Found & Fixed
| Area | Finding | Fix Applied |
| --- | --- | --- |
| Workflow integrity | Officers could mark complaints `RESOLVED` directly and unlock citizen feedback without review | Officers submit for verification only; admin verification endpoint required to set `RESOLVED` and `verifiedAt` |
| Private media | `/uploads` served all evidence files publicly via `express.static` | Replaced with authorized `/uploads` and `/api/uploads` route verifying ownership, assignment, admin role, or public verified status |
| File uploads | Uploads relied on client MIME type and original file extensions | Random filenames + magic-byte inspection + content-derived extensions + automatic cleanup on errors |
| Access control & mass assignment | Unassigned officers could read feedback; non-admins saw department complaints; citizens could pass `priority` | Enforced role/ownership/assignment checks in controllers and stripped `priority` from citizen creation schema |
| Outbound requests | Admin-configured `openai_base_url` fetched without URL/host checks | Enforced HTTPS-only public host validation before outbound requests and on settings save |
| CSV exports | Analytics CSV export lacked formula neutralization | Neutralized leading `=`, `+`, `-`, `@`, `\t`, `\r` in both backend helper and frontend exports |
| Client token storage | Access & refresh tokens persisted in `localStorage` | Moved access token to module memory; refresh handled via `HttpOnly` cookie with CSRF check |
| Maps | Citizen report form defaulted to hardcoded coordinates `12.8704, 74.8429` | Defaulted to `null`; requires explicit GPS capture or manual map pin |

## 4. Database & Migrations
- `backend/prisma/schema.prisma`, `backend/prisma/migrations/*`, and `backend/prisma/seed.js` are preserved without destructive edits.
- Pending verification uses the existing `resolutionSubmittedAt`, `verifiedAt`, and `verifiedBy` fields—no enum or migration changes were needed.
- `backend/prisma/seed.js` now uses `bcryptjs` and reads optional `SEED_ADMIN_PASSWORD`, `SEED_OFFICER_PASSWORD`, and `SEED_CITIZEN_PASSWORD` overrides.

## 5. Verification Performed
- **Automated tests** (`node --test tests/*.test.js`): 14/14 passing (workflow transitions, CSPRNG IDs, UUID check, magic-byte validation, path traversal blocking, external URL guard, CSV neutralization, Zod 4 validation, and live Express HTTP smoke tests for `/api/health`, 401 on protected/admin routes, 400 on path traversal and SVG extension, 400 on invalid login, and honest 503 when `DATABASE_URL` is unset).
- **Syntax checks**: `node --check server.js` and all 42 files in `backend/src/` passed.
- **Build & Lint**: `vite build` (`compile_applet`) succeeded and `oxlint` (`lint_applet`) finished with 0 errors (35 pre-existing React hook/style warnings).

## 6. Environment Limitations & Deployment Requirements
- This preview sandbox does not provide a live PostgreSQL database (`DATABASE_URL` is unset). Because PostgreSQL/Prisma was explicitly preserved without mock databases, live authentication, complaint creation, assignments, and uploads require connecting a PostgreSQL instance.
- **To run with live PostgreSQL**:
  1. Set `DATABASE_URL`, `JWT_SECRET`, `JWT_REFRESH_SECRET`, and `CORS_ORIGIN` in your environment (never commit real secrets).
  2. Install backend packages in `/backend` (or keep root dependencies) and run `npx prisma generate --schema=backend/prisma/schema.prisma`.
  3. Apply existing migrations: `npx prisma migrate deploy --schema=backend/prisma/schema.prisma`.
  4. Optionally seed initial departments and accounts: `node backend/prisma/seed.js` (override default passwords via `SEED_*_PASSWORD` env vars).
  5. Start the single-process server with `npm run build && npm start` (listens on `0.0.0.0:3000`).
- Live database-backed end-to-end tests (full citizen → officer → admin verify → feedback round-trip with real uploads and PostgreSQL rows) should be executed once `DATABASE_URL` is connected.
