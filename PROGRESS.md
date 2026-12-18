# FinancePro — Project Progress & AI Context

*Last updated: 2026-12-17*

## 1. Current State & Branch
- **Branch:** `ROMAABI` (merged `feat/role-based-navbar-atriowings` & closed feature branch; pending TL review → `main`).
- **Branding:** Product **FinancePro** | Operator **Atriowings Technologies** (tenant org names preserved per workspace).
- **Stack:** Node.js + Express + PostgreSQL (Neon) in `/home/spix/FinancePro/backend`; React + Vite + CSS design system in `/home/spix/FinancePro/frontend`.
- **Live DB State:** Neon PostgreSQL reset & seeded via `npm run db:seed:fresh` (`scripts/seedFreshData.js`): **1 Super Admin + 5 Organizations** (`SOLO`, `SMALL`, `MEDIUM`, `ENTERPRISE`), 9 branches, 31 staff users, 33 customers, 26 loans, 22 payments, 6 customer portal accounts. See [CREDENTIALS.md](file:///home/spix/FinancePro/CREDENTIALS.md).
- **Verification Status:** Backend `npm test` (15/15 passing across Phase 1 & Phase 2 suites); Frontend `npm run build` (0 errors).

## 2. Architecture & Guardrails
- **Multi-Tenant Isolation:** Every query and table enforces `organization_id` from `req.auth` (never trust client body/query/params). Non-super-admins ignore `X-Organization-Id`.
- **RBAC & Record Scopes:** Deny-by-default `requirePermission(module, action)` + `buildScopeFilter` (`own`, `assigned`, `branch`, `region`, `org`), `approval_limit` checks, and role-filtered navigation/landing routes across `super_admin`, `business_owner`, `branch_manager`, `loan_officer`, `collection_agent`, `auditor`, and `customer`.
- **PRD Support Access (Sec 3.1 & 21):** Super Admin `X-Organization-Id` requires an active, non-expired, non-revoked `support_access_sessions` row (`reason` >= 5 chars, `duration_minutes` 15/30/60, `scope`: `read_only` | `full_support`). `read_only` blocks all mutating API calls (`403`) and hides all write UI/FAB controls via `isReadOnlyMode` / `canPerformWrite`.
- **Immutable Financial & Audit Trail:** `audit_logs` protected by DB `prevent_audit_log_mutation()` triggers; mandatory reasons (>= 5 chars) on delete/deactivate/support-access; field-level `before → after` diffs (`metadata.changes`); hard delete allowed only when `can_hard_delete === true` (zero activity).

## 3. Completed Phases (Phase 1 & Phase 2)
- **Phase 1 — Secure Adaptive Foundation:**
  - `001_phase1_foundation.sql`: `organizations`, `branches`, `roles`, `permissions`, `role_permissions`, `user_roles`, immutable `audit_logs`, and `GET /api/me/workspace` + `PATCH /api/me/workspace/settings`.
  - Admin-provisioned staff accounts (`POST /api/auth/register` disabled with `403`; `POST /api/users` gated to Super Admin / Business Owner).
  - Light + Neutral Zinc Dark themes, subtle `.glass` floating layers, `<Money />` semantic INR (`₹`, `en-IN`, `tabular-nums`), and `EN | தமிழ்` localization.
- **Phase 2 — Core Loans, Customer 360°, Portal & Super Admin Console (2026-12-17):**
  - **Loan Products & Pipeline (`002`):** `loan_products` (daily/weekly/monthly, flat/reducing, fees, grace, rounding in `loanMath.js`), full pipeline stages (`enquiry → verification → approved → disbursed → active → closed`), `approval_limit` enforcement, and immutable `loan_term_versions`.
  - **Customer 360° & Portal (`002`–`005`):** Guarantors/collateral/verifications, dynamic KYC (`pending` default) & dynamic `trust_score`, strict Indian mobile validation (`/^[6-9]\d{9}$/`), safe hard-delete vs soft-deactivate, and staff-provisioned Customer Portal login (`/api/customer-auth`, `/api/portal/me`) with forced first-login password change.
  - **Super Admin Platform Console (`006`–`007`):** Separate `Dashboard` (`PlatformDashboardView.jsx`), `Organizations` (`OrganizationsView.jsx` with accurate owner/branch/staff/customer/active-loan counts), `PlatformSystemSettingsView.jsx`, atomic org+owner onboarding, and time-bound/revocable `support_access_sessions` with live countdown banner and Business Owner visibility/revocation in `AuditLogsView.jsx`.
  - **UI/UX & Responsiveness:** Google Fonts (`Inter` + `Noto Sans Tamil`) with increased readable text scale (`14px–15px` base, `12px–13px` labels); streamlined `AuthScreen.jsx` (Admin & Team default + footer link for Customer Portal); role/page-scoped `+` FAB; and responsive Audit Logs (no left clipping, normalized `Super Admin` badge, clean action labels, mobile stacked cards).

## 4. Next Up (Phase 3 — P0 Payments, Receipts & Reports)
1. **Payment Allocation Preview & Idempotency:** Pre-submit waterfall breakdown (penalty → interest → principal), `idempotency_key` deduplication, and advance/partial/closure handling.
2. **Reversal Workflow & Branded PDF Receipts:** Maker-checker or reason-mandated payment reversal (`audit_logs` + ledger adjustment) and downloadable/printable INR receipts with org prefix.
3. **Agent Cashbook & Handover:** Daily collection reconciliation by agent/branch (`Cash` vs `UPI`/`NEFT`) and manager handover sign-off.
4. **Reports & Exports:** Portfolio, overdue aging, collection summary, and branch performance reports with CSV/Excel/PDF export gated by `reports:export` and `record_scope`.
