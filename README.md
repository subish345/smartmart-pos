# SmartMart POS

Commercial-grade Supermarket Point of Sale (POS) and Inventory Management SaaS built for Indian retail stores (INR ₹, multi-rate GST with CGST/SGST/IGST support, multi-branch & multi-tenant architecture).

## Tech Stack

- **Frontend:** React 19, TypeScript (strict), Vite, Tailwind CSS v4, Lucide React, Recharts, React Router, React Hook Form, Zod, TanStack Query
- **Backend & Security:** Supabase (PostgreSQL, Auth, Row Level Security, Transactional `SECURITY DEFINER` RPCs)
- **Desktop:** Tauri 2 (Windows & Linux, least-privilege capabilities & strict CSP)
- **Hosting:** Cloudflare Workers Static Assets (`wrangler.toml`, `public/_headers`)
- **Testing:** Vitest, Testing Library (`jsdom`), PostgreSQL RLS security test suite

## Key Modules

- **Authentication (`/auth/login`, `/auth/register`, `/auth/forgot-password`):** Supabase Auth integration with email verification & Demo Mode fallback.
- **Dashboard (`/`):** Live KPIs, revenue trend charts, low-stock alerts, top-selling products, and recent inventory movements.
- **Billing POS (`/billing`):** Instant name/SKU/barcode search (`Enter` quick-add), stock enforcement, per-item & bill-level discounts, inclusive/exclusive GST (CGST/SGST/IGST), rounding, Cash/UPI/Card/Split tender, idempotent checkout, and 80mm Thermal / A4 invoice printing.
- **Product Catalog (`/products`):** Zod-validated CRUD, CSV export, bulk CSV import, and safe archiving for products with sales history.
- **Inventory & Ledger (`/inventory`):** Multi-branch stock levels, purchase entries, damaged/expired/return adjustments, negative-stock policy, and immutable stock movement ledger.
- **Customers (`/customers`):** Customer directory, registration, loyalty points, and purchase history.
- **Sales History (`/sales`):** Searchable invoices, thermal/A4 re-printing, refunds, and authorized cancellations without mutating historical line snapshots.
- **Reports & Analytics (`/reports`):** Daily/weekly/monthly/annual summaries, category & payment breakdowns, inventory valuation, and clearly labelled estimated gross margin vs. accounting profit.
- **Employees & RBAC (`/employees`):** Role-based permissions (`super_admin`, `business_owner`, `manager`, `cashier`) and branch scoping.
- **Business Settings & Subscription (`/settings`):** Store profile, GSTIN, tax & invoice settings, branch management, SaaS tier entitlements, and append-only audit logs.

## Scripts

- `npm run dev` — Start Vite dev server
- `npm run typecheck` — Run TypeScript strict type-checking (`tsc -b --noEmit`)
- `npm run lint` — Run ESLint across the repository
- `npm run build` — Typecheck and build production bundle into `dist/`
- `npm test` — Run Vitest unit, component, and security validation tests

## Documentation

- [Deployment & Database Setup](docs/DEPLOYMENT.md)
- [Customer Demonstration Script](docs/CUSTOMER_DEMO_SCRIPT.md)
