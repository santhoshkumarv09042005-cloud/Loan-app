# FinancePro — Project Progress & AI Context

*Last updated: 2026-12-18*

## 1. Current State & Branch
- **Branch:** `ROMAABI` at `a31c319` (12 commits ahead of `origin/ROMAABI`; pending push & TL review → `main`). Working tree is clean.
- **Branding:** Product **FinancePro** | Operator **Atriowings Technologies** (tenant org names preserved per workspace).
- **Stack:** Node.js + Express + PostgreSQL (Neon) in `/home/spix/FinancePro/backend`; React + Vite + CSS design system in `/home/spix/FinancePro/frontend`.
- **Live DB State:** Neon PostgreSQL reset & seeded via `npm run db:seed:fresh` (`scripts/seedFreshData.js`): **1 Super Admin + 5 Organizations** (`SOLO`, `SMALL`, `MEDIUM`, `ENTERPRISE`), 9 branches, 31 staff users, 33 customers, 26 loans, 22 payments, 6 customer portal accounts. See [CREDENTIALS.md](file:///home/spix/FinancePro/CREDENTIALS.md).
- **Verification Status:** Backend `npm test` (**27/27 passing** across 5 suites); Frontend `npm run build` (**0 errors**, `2.77s`; Vite large-chunk warning on `index` & lazy `receiptFonts`).

## 2. Architecture & Guardrails
- **Multi-Tenant Isolation:** Every query and table enforces `organization_id` from `req.auth` (never trust client body/query/params). Non-super-admins ignore `X-Organization-Id`.
- **RBAC & Record Scopes:** Deny-by-default `requirePermission(module, action)` + `buildScopeFilter` (`own`, `assigned`, `branch`, `region`, `org`), `approval_limit` checks, and role-filtered navigation/landing routes across `super_admin`, `business_owner`, `branch_manager`, `loan_officer`, `collection_agent`, `auditor`, and `customer`.
- **PRD Support Access (Sec 3.1 & 21):** Super Admin `X-Organization-Id` requires an active, non-expired, non-revoked `support_access_sessions` row (`reason` >= 5 chars, `duration_minutes` 15/30/60, `scope`: `read_only` | `full_support`). `read_only` blocks all mutating API calls (`403`) and hides all write UI/FAB controls via `isReadOnlyMode` / `canPerformWrite`.
- **Immutable Financial & Audit Trail:** `audit_logs` protected by DB `prevent_audit_log_mutation()` triggers; mandatory reasons (>= 5 chars) on delete/deactivate/support-access/reversal; field-level `before → after` diffs (`metadata.changes`); hard delete allowed only when `can_hard_delete === true` (zero activity).
- **Connectivity Resilience:** `backend/src/db/index.js` falls back to public DNS (`8.8.8.8` / `1.1.1.1`) with TLS SNI when local router DNS returns `ENOTFOUND` for Neon.

## 3. Completed Milestones
- [x] **Phase 1 — Secure Adaptive Foundation:**
  - `001_phase1_foundation.sql`: `organizations`, `branches`, `roles`, `permissions`, `role_permissions`, `user_roles`, immutable `audit_logs`, and `GET /api/me/workspace` + `PATCH /api/me/workspace/settings`.
  - Admin-provisioned staff accounts (`POST /api/auth/register` disabled with `403`; `POST /api/users` gated to Super Admin / Business Owner).
  - Light + Neutral Zinc Dark themes, subtle `.glass` floating layers, `<Money />` semantic INR (`₹`, `en-IN`, `tabular-nums`), and `EN | தமிழ்` localization.
- [x] **Phase 2 — Core Loans, Customer 360°, Portal & Super Admin Console:**
  - **Loan Products & Pipeline (`002`):** `loan_products` (daily/weekly/monthly, flat/reducing, fees, grace, rounding in `loanMath.js`), full pipeline stages (`enquiry → verification → approved → disbursed → active → closed`), `approval_limit` enforcement, and immutable `loan_term_versions`.
  - **Customer 360° & Portal (`002`–`005`):** Guarantors/collateral/verifications, dynamic KYC (`pending` default) & dynamic `trust_score`, strict Indian mobile validation (`/^[6-9]\d{9}$/`), safe hard-delete vs soft-deactivate, and staff-provisioned Customer Portal login (`/api/customer-auth`, `/api/portal/me`) with forced first-login password change.
  - **Super Admin Platform Console (`006`–`007`):** Separate `Dashboard` (`PlatformDashboardView.jsx`), `Organizations` (`OrganizationsView.jsx` with accurate owner/branch/staff/customer/active-loan counts), `PlatformSystemSettingsView.jsx`, atomic org+owner onboarding, and time-bound/revocable `support_access_sessions` with live countdown banner and Business Owner visibility/revocation in `AuditLogsView.jsx`.
  - **UI/UX & Responsiveness:** Google Fonts (`Inter` + `Noto Sans Tamil`) with readable text scale (`14px–15px` base, `12px–13px` labels); streamlined `AuthScreen.jsx` (Admin & Team default + footer link for Customer Portal); role/page-scoped `+` FAB; and responsive Audit Logs.
- [x] **Phase 3 (Part 1) — Core Payments, Idempotency, Reversal & Gold PDF Receipts:**
  - `008_phase3_payments.sql` (+ `.down.sql`): Integer-paise `allocatePayment` (Penalty → Interest → Principal) shared by `POST /api/payments/preview` and `POST /api/payments`; `Idempotency-Key` + SHA-256 fingerprint (`200` replay / `422` mismatch); atomic `FP-YYYY-NNNN` `receipt_counters` with `SELECT ... FOR UPDATE`; `POST /api/payments/:id/reverse` with mandatory reason (`>= 5` chars), deterministic `recomputeLoanFromPayments` (`toIsoDate` `Date` normalization), `PAYMENT_REVERSED` audit diffs, and global UI `refreshKey` invalidation.
  - **Gold A4 PDF Receipt (`GET /api/payments/:id/receipt.pdf`):** Headless Chromium (`playwright-core`) rendering with embedded `Inter` + `Noto Sans Tamil` (accurate Tamil conjuncts/shaping), Indian-system amount in words (`lakh`/`crore`/`paise`), donut allocation chart, `REVERSED` stamp/reason, and strict 1-page A4 fit.
- [x] **Phase 3 (Part 2) — Agent Cashbook, Handovers & Core Reports:**
  - `009_phase3_cashbook.sql` (+ `.down.sql`): `cash_handovers`, `GET /api/cashbook`, `POST /api/cashbook/handovers`, `POST /api/cashbook/handovers/:id/verify` (`CASH_HANDOVER_CREATED` / `CASH_HANDOVER_VERIFIED`), and `CashbookView.jsx`.
  - **Core Reports (`backend/src/routes/reports.js`, `ReportsView.jsx`, `pdfReport.js`):** Tabbed `Collections`, `Overdue`, and `Portfolio` reports with date/agent/mode filters, UTF-8 BOM CSV export, and branded A4 PDF export.

## 4. Pending Before Launch (Phase 4A) & Post-Launch
- [ ] **Phase 4A — Pre-Launch QA & Production Readiness:**
  - End-to-end UI/UX smoke pass across all 7 roles (`super_admin`, `business_owner`, `branch_manager`, `loan_officer`, `collection_agent`, `auditor`, `customer`) at `360px` mobile and `1440px` desktop, verifying EN/Tamil completeness.
  - Production environment hardening: strong `JWT_SECRET`, strict `CORS` origin whitelist, verify `CHROMIUM_PATH` / headless Chromium on target production host, and configure production `VITE_API_URL` / reverse proxy.
  - Push `ROMAABI` (`12` local commits ahead of `origin/ROMAABI`), complete TL review, and merge into `main`.
- [ ] **Post-Launch (Phase 4B+):**
  - Public receipt QR verification endpoint (`GET /api/public/receipts/:receipt_number/verify`, rate-limited, non-PII) + QR block on Gold Receipt.
  - WhatsApp / SMS gateway integration & automated reminder schedules.
  - Multi-level Enterprise approval chains & scheduled branch EOD analytics.
