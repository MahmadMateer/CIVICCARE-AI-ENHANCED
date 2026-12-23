# CIVICCARE — Citizen-Centric Civic Issue Reporting & Resolution Platform

CIVICCARE is a full-stack civic grievance reporting and municipal operations platform built with React 19 + Vite, Node.js + Express, PostgreSQL + Prisma ORM, Leaflet maps, and Recharts.

## Project Structure
- `src/` — React frontend (Citizen, Officer, Admin portals, CIVICCARE Assistant chatbot, Role Settings, i18n `en`/`kn`/`hi`)
- `backend/` — Express REST API, Prisma schema/migrations/seed, Multer uploads, AI service

## Prerequisites
- Node.js >= 20
- PostgreSQL 15+ (with `citext` extension support)

## Backend Setup
1. `cd backend`
2. `npm install`
3. Copy `backend/.env.example` to `backend/.env` and configure `DATABASE_URL`, `JWT_SECRET`, and `JWT_REFRESH_SECRET`.
   - Leave `OPENAI_API_KEY` empty to run the CIVICCARE Assistant in **Demo Mode** (database-backed intent & complaint lookup without an external LLM).
   - Set `OPENAI_API_KEY` and `AI_PROVIDER=openai` (or configure them securely in **Admin Settings -> AI Configuration**) to enable live LLM responses.
4. Run database migrations and seed:
   ```bash
   npx prisma generate
   npx prisma migrate deploy
   npm run prisma:seed
   ```
5. Start the backend server:
   ```bash
   npm run dev
   ```

## Frontend Setup
1. From the repository root:
   ```bash
   npm install
   ```
2. Optionally copy `.env.example` to `.env` if your backend is not at `http://localhost:5000/api`.
3. Start the frontend dev server:
   ```bash
   npm run dev
   ```

## Seeded Accounts (after running `npm run prisma:seed`)
- **Admin**: `admin@civiccare.in` / `Admin@123`
- **Officer**: `arjun.naik@civiccare.in` (or `EMP-4101`) / `Officer@123`
- **Citizen**: `ananya@civiccare.in` / `Citizen@123`

Change seeded passwords after initial login in a shared or production environment.
