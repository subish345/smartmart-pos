# SmartMart POS — Deployment & Operations Guide

## 1. Supabase Database & Security Setup

1. Create a Supabase project and note your **Project URL** and **Publishable / Anon Key** (never expose `service_role` in frontend code or `.env` committed to Git).
2. Apply migrations in order using the Supabase CLI or SQL Editor:
   - `supabase/migrations/202612140001_core_schema.sql`
   - `supabase/migrations/202612140002_rls_and_security.sql`
   - `supabase/migrations/202612140003_pos_functions.sql`
3. Seed default roles & permissions:
   - `supabase/seed.sql`
4. Verify multi-tenant RLS & checkout security inside a rolled-back transaction:
   - Run `supabase/tests/rls_security.test.sql` against your database.

## 2. Web Deployment on Cloudflare

1. Build the production SPA bundle:
   ```bash
   npm ci
   npm run typecheck
   npm run lint
   npm test
   npm run build
   ```
2. Configure environment variables in Cloudflare (Production & Preview):
   - `VITE_APP_MODE=supabase` (or `demo` for public preview)
   - `VITE_SUPABASE_URL=https://<your-project>.supabase.co`
   - `VITE_SUPABASE_ANON_KEY=<your-anon-key>`
   - `VITE_DEFAULT_CURRENCY=INR`
   - `VITE_DEFAULT_LOCALE=en-IN`
3. Deploy via Wrangler (`wrangler.toml`):
   ```bash
   npx wrangler deploy
   ```
4. Attach your custom domain in the Cloudflare dashboard with **Full (Strict) SSL/TLS**, **Always Use HTTPS**, and automatic DNS proxying. Security headers in `public/_headers` enforce CSP, HSTS, and frame protection.

## 3. Desktop Application (Tauri 2 — Windows & Linux)

The desktop app reuses `dist/` directly via `src-tauri/tauri.conf.json` with a strict CSP and least-privilege capabilities (`src-tauri/capabilities/default.json` — no arbitrary filesystem or shell access).

### Fedora / Linux Prerequisites
```bash
sudo dnf install webkit2gtk4.1-devel openssl-devel curl wget file libappindicator-gtk3-devel librsvg2-devel
```

### Build Desktop Installer
```bash
npm install --save-dev @tauri-apps/cli
npx tauri build
```
