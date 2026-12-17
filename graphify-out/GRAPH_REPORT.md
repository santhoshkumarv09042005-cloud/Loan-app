# Graph Report - FinancePro  (2026-12-17)

## Corpus Check
- Corpus is ~41,021 words - fits in a single context window. You may not need a graph.

## Summary
- 251 nodes · 696 edges · 18 communities (17 shown, 1 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 19 edges (avg confidence: 0.87)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- Product Docs & Credentials
- Backend Package Dependencies
- Frontend Package Dependencies
- Frontend Shell & Modals
- AuthZ & Scope Middleware
- Database & Seed Engine
- Express API Routes
- App Navigation & State
- API Client & Auth Screen
- Demo Roles Seed Script
- Customer & Audit Views
- Loans & Payments Views
- Dashboard & UI Primitives
- Vercel Deployment Config
- Communications Hub View
- Reports & Charts View
- Workspace & Mode API
- Financial Immutability Rules

## God Nodes (most connected - your core abstractions)
1. `apiFetch()` - 44 edges
2. `App()` - 25 edges
3. `formatINR()` - 20 edges
4. `react` - 19 edges
5. `lucide-react` - 18 edges
6. `useWorkspace()` - 16 edges
7. `EmptyState()` - 15 edges
8. `query()` - 14 edges
9. `CustomersView()` - 13 edges
10. `LoansView()` - 13 edges

## Surprising Connections (you probably didn't know these)
- `Bilingual English & Tamil Communication Hub & PTP Tracker` --conceptually_related_to--> `Inter, Noto Sans Tamil & Plus Jakarta Sans Fonts`  [INFERRED]
  README.md → frontend/index.html
- `generateMessage()` --calls--> `apiFetch()`  [EXTRACTED]
  frontend/src/components/CommHubView.jsx → frontend/src/api/client.js
- `handleSubmit()` --calls--> `apiFetch()`  [EXTRACTED]
  frontend/src/components/CreateLoanModal.jsx → frontend/src/api/client.js
- `handleExportCsv()` --calls--> `apiFetch()`  [EXTRACTED]
  frontend/src/components/ReportsView.jsx → frontend/src/api/client.js
- `PERN Architecture with pg-mem Auto Fallback` --semantically_similar_to--> `Recommended PERN + TypeScript + Prisma Stack`  [INFERRED] [semantically similar]
  README.md → PRODUCT_REQUIREMENTS.md

## Import Cycles
- None detected.

## Communities (18 total, 1 thin omitted)

### Community 0 - "Product Docs & Credentials"
Cohesion: 0.09
Nodes (26): Demo Roles & Test Credentials, Kaveri Finance Pvt Ltd (kaveri-finance), 8 Ordered Seeded Test Login Accounts, Vaigai Microfinance (vaigai-finance), Inter, Noto Sans Tamil & Plus Jakarta Sans Fonts, Frontend HTML Entry Point, Accounting, Cash Management & Reconciliation, Collections, Field Operations & Offline-First Sync (+18 more)

### Community 1 - "Backend Package Dependencies"
Cohesion: 0.09
Nodes (26): dependencies, bcryptjs@^2.4.3, cors@^2.8.5, dotenv@^16.4.5, express@^4.19.2, jsonwebtoken@^9.0.2, pg@^8.12.0, pg-mem@^2.8.1 (+18 more)

### Community 2 - "Frontend Package Dependencies"
Cohesion: 0.12
Nodes (18): dependencies, lucide-react@^0.453.0, react@^18.3.1, react-dom@^18.3.1, devDependencies, vite@^5.4.10, @vitejs/plugin-react@^4.3.3, name (+10 more)

### Community 3 - "Frontend Shell & Modals"
Cohesion: 0.27
Nodes (11): NAV_ICON_MAP, CalculatorView(), CreateLoanModal(), handleSubmit(), RecordPaymentModal(), Breadcrumb(), ProgressBar(), formatINR() (+3 more)

### Community 4 - "AuthZ & Scope Middleware"
Cohesion: 0.46
Nodes (8): query(), authenticateToken(), buildScopeFilter(), loadAuthContext(), requirePermission(), SCOPE_RANK, writeAuditLog(), express

### Community 5 - "Database & Seed Engine"
Cohesion: 0.19
Nodes (11): __dirname, __filename, getPool(), initDatabase(), resetDatabaseForTests(), seedDatabase(), __dirname, __filename (+3 more)

### Community 6 - "Express API Routes"
Cohesion: 0.15
Nodes (10): app, signToken(), router, router, router, router, router, router (+2 more)

### Community 7 - "App Navigation & State"
Cohesion: 0.17
Nodes (8): App(), Avatar(), getInitialTheme(), resolveIsDark(), ThemeContext, ThemeProvider(), ThemeToggle(), useTheme()

### Community 8 - "API Client & Auth Screen"
Cohesion: 0.23
Nodes (11): getToken(), setToken(), AuthScreen(), handleSubmit(), FEATURES, ALL_MODULES, OPERATING_MODES, RequirePermission() (+3 more)

### Community 9 - "Demo Roles Seed Script"
Cohesion: 0.28
Nodes (11): run(), upsertBranch(), upsertCustomer(), upsertLoanWithScheduleAndPayment(), upsertOrganization(), upsertUserWithRole(), getDbEngine(), seedOrganizationRoles() (+3 more)

### Community 10 - "Customer & Audit Views"
Cohesion: 0.24
Nodes (11): apiFetch(), fetchLogs(), CustomersView(), handleCreate(), loadCustomers(), openDetail(), loadLoans(), openDetail() (+3 more)

### Community 11 - "Loans & Payments Views"
Cohesion: 0.49
Nodes (8): AuditLogsView(), LoansView(), PaymentsView(), EmptyState(), Pagination(), SegmentedControl(), Skeleton(), formatINRParts()

### Community 12 - "Dashboard & UI Primitives"
Cohesion: 0.44
Nodes (7): DashboardView(), DonutChart(), getMoneyTone(), INR(), LineChart(), Money(), Sparkline()

### Community 13 - "Vercel Deployment Config"
Cohesion: 0.20
Nodes (9): framework, root, framework, root, rewrites, $schema, services, backend (+1 more)

### Community 14 - "Communications Hub View"
Cohesion: 0.47
Nodes (5): CommHubView(), generateMessage(), handleLogCommunication(), loadAll(), updatePromiseStatus()

### Community 15 - "Reports & Charts View"
Cohesion: 0.40
Nodes (5): MODE_COLORS, ReportsView(), handleExportCsv(), STATUS_COLORS, BarChart()

### Community 16 - "Workspace & Mode API"
Cohesion: 0.40
Nodes (3): MODE_DEFAULT_MODULES, NAVIGATION_CATALOG, router

## Knowledge Gaps
- **8 isolated node(s):** `Repayments, Receipts & Transaction Controls`, `Collections, Field Operations & Offline-First Sync`, `Accounting, Cash Management & Reconciliation`, `Reports, Custom Report Builder & Management Dashboards`, `Smart Finance & Mistake Prevention` (+3 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 66 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **1 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `apiFetch()` connect `Customer & Audit Views` to `Frontend Shell & Modals`, `App Navigation & State`, `API Client & Auth Screen`, `Loans & Payments Views`, `Communications Hub View`, `Reports & Charts View`?**
  _High betweenness centrality (0.050) - this node is a cross-community bridge._
- **What connects `Repayments, Receipts & Transaction Controls`, `Collections, Field Operations & Offline-First Sync`, `Accounting, Cash Management & Reconciliation` to the rest of the system?**
  _8 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Product Docs & Credentials` be split into smaller, more focused modules?**
  _Cohesion score 0.08994708994708994 - nodes in this community are weakly interconnected._
- **Why does `react` connect `Frontend Shell & Modals` to `Frontend Package Dependencies`, `App Navigation & State`, `API Client & Auth Screen`, `Loans & Payments Views`, `Dashboard & UI Primitives`, `Reports & Charts View`?**
  _High betweenness centrality (0.032) - this node is a cross-community bridge._
- **Should `Backend Package Dependencies` be split into smaller, more focused modules?**
  _Cohesion score 0.09116809116809117 - nodes in this community are weakly interconnected._
- **Why does `lucide-react` connect `Frontend Shell & Modals` to `Frontend Package Dependencies`, `App Navigation & State`, `API Client & Auth Screen`, `Loans & Payments Views`, `Dashboard & UI Primitives`, `Reports & Charts View`?**
  _High betweenness centrality (0.029) - this node is a cross-community bridge._
- **Should `Frontend Package Dependencies` be split into smaller, more focused modules?**
  _Cohesion score 0.12105263157894737 - nodes in this community are weakly interconnected._