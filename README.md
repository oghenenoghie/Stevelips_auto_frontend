# SteveLips Auto — Dealership Web Portal (Next.js / TypeScript)

Standalone Next.js frontend for the SteveLips Auto dealership platform. It consumes the separate Django REST API (`/api/v1/`). Deploy this repository from its root directory on Vercel. The Next.js API proxy forwards requests to `BACKEND_INTERNAL_URL`; the backend URL is not exposed to browser JavaScript.

## Quickstart

1. Ensure the backend API is running (`make run`) and optionally seed demo data (`make seed-demo`).
2. For Vercel, leave `NEXT_PUBLIC_API_URL` unset so browser requests use the same-origin `/api/v1` proxy. Set `BACKEND_INTERNAL_URL` to the Railway backend origin (for example, `https://stevelipsauto-production.up.railway.app`). For local development, set `NEXT_PUBLIC_API_URL=http://localhost:8000/api/v1`.
3. Install dependencies and start the development server:
   ```bash
   npm install
   npm run dev
   ```
4. Sign in at `http://localhost:3000/login` (use the account created by your backend setup process)..

## Included modules

- **Overview & Reports (`/`):** Executive KPIs, stock ageing distribution, vehicle gross margins, and audited CSV exports.
- **Vehicle Inventory (`/inventory`):** Searchable vehicle catalogue, lifecycle filter pills, inline transitions, and vehicle registration.
- **Procurement & Inspections (`/procurement`):** Suppliers directory, vehicle acquisitions with landed cost breakdown and receive/approve workflow, multi-point inspections with findings and publish/approve actions, and market valuations that apply directly to asking prices.
- **CRM & Sales (`/sales`):** Customers, leads, quotations with discount approval, vehicle reservations with cancellation/release, sales orders with confirmation, trade-in attachment/approval, and handover checklist completion.
- **Finance & Ledger (`/finance`):** Reconciled Trial Balance, Profit & Loss, Balance Sheet, idempotent payment recording/reconciliation/refunds, operating expenses submission & approval, and immutable double-entry journal entries with reversals.
- **Documents & Inbox (`/documents`):** Private S3/R2 presigned document vault with audited signed downloads, plus in-app notifications inbox with read tracking and notification dispatch.
- **Organisation & Audit (`/admin`):** Dealership branches, staff RBAC memberships management, platform super-admin tenant onboarding, and immutable audit trail.

