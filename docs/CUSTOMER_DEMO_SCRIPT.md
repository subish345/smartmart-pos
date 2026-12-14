# SmartMart POS — Customer Demonstration Script

## Pre-Demo Environment Check

- Confirm `.env.local` has `VITE_APP_MODE=demo` (or leave unset to default to Demonstration Mode).
- Start the application (`npm run dev`) and confirm the top **DEMONSTRATION MODE** banner is visible.
- Active Demo Store: **SmartMart Supermarket** (`BLR-01 · Main Branch — Indiranagar` and `BLR-02 · Jayanagar Express`), Currency: **INR (₹)**.

---

## Walkthrough Script (10 Minutes)

### 1. Executive Store Dashboard (`/`)
- Point out the live KPIs: **Today's Revenue (`₹48,250`)**, **Total Transactions (`186`)**, **Active Products**, and **Low Stock Alerts** (`Tata Salt 1kg` at 3 left, `Colgate Toothpaste` at 4 left, `Amul Butter 500g` at 6 left).
- Switch the Sales Overview chart between **This Week** and **This Month**.
- Highlight **Top-Selling Products** and **Recent Inventory Movements**.

### 2. Fast Supermarket Billing Terminal (`/billing`)
- Click **New Sale** from the header.
- **Barcode / SKU Speed:** Type `8901725123451` and press **Enter** — *Aashirvaad Atta 5kg* (5% exclusive GST) adds immediately.
- **Mixed GST Rates:** Click *Coca Cola 750ml* (28% inclusive MRP GST) and *Tata Salt 1kg* (0% exempt).
- Show **CGST / SGST** split, **Item Discount**, **Bill Discount**, **Nearest-₹1 Rounding**, and **Walk-in Customer** vs registered customer lookup (*Arun Kumar*).
- Demonstrate **Split Payment** (e.g. Cash + UPI) or **Cash**, then click **Complete Sale**.
- **Printable Demo Invoice:** Toggle between **80mm Thermal** and **A4 Tax Invoice**, point out the explicit **`TAX INVOICE — DEMO`** badge and disclaimer, and click **Print / Save PDF**.

### 3. Live Dashboard & Inventory Sync
- Return to **Dashboard (`/`)**: point out that Today's Revenue, Total Transactions, and Recent Transactions updated immediately.
- Open **Inventory (`/inventory`)** → **Movement Ledger**: show the automatic `-sale` ledger entries, then switch branch to `BLR-02 · Jayanagar Express` to show branch-isolated stock.

### 4. Product Catalog & Safe Archiving (`/products`)
- Search/filter products, open **Add Product** (Zod-validated), export CSV, or attempt to archive *Aashirvaad Atta 5kg* to show it is safely archived (not deleted) because historical invoices reference it.

### 5. Sales History, Refunds & RBAC Security (`/sales`, `/employees`, `/reports`, `/settings`)
- In **Sales History**, view an invoice or record a **Return / Refund** showing that original invoice line items remain immutable.
- In **Employees**, switch **Preview as: Cashier** and verify that Settings, Stock Adjustments, and Refunds are blocked — explaining that production enforcement runs inside PostgreSQL RLS (`supabase/migrations/`).
- In **Reports**, highlight the explicit distinction between **Gross Revenue**, **Net Sales (Excl. GST)**, and **Estimated Gross Margin**.
