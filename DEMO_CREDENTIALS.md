# FinancePro — Demo Roles & Test Credentials

Run the idempotent seed script anytime from `backend/`:

```bash
cd /home/spix/FinancePro/backend
npm run db:seed
```

---

## Ordered Test Login Accounts

> **Password for all seeded demo accounts:** `Password@123`  
> *(Original demo portfolio account: `admin@financepro.in` / `Finance@123`)*

| Order | Role | Email | Password | Organization | Operating Mode | Branch | Record Scope | What to Verify |
| :---: | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **1** | Platform Super Admin | `superadmin@financepro.in` | `Password@123` | `kaveri-finance` | `medium` | `CHN-01` | `org` | Full org access, settings, audit logs, all branches |
| **2** | Business Owner | `owner@kaveri.in` | `Password@123` | `kaveri-finance` | `medium` | `CHN-01` | `org` | Full org access, can switch `operating_mode` & modules |
| **3** | Branch Manager (Chennai) | `manager.chn@kaveri.in` | `Password@123` | `kaveri-finance` | `medium` | `CHN-01` | `branch` | Sees only `CHN-01` (4 customers); cannot see `CUD-01` or edit workspace mode |
| **4** | Loan Officer (Chennai) | `officer.chn@kaveri.in` | `Password@123` | `kaveri-finance` | `medium` | `CHN-01` | `assigned` | Sees loans/customers assigned to or created by `officer.chn` |
| **5** | Collection Agent 1 (Chennai) | `agent1.chn@kaveri.in` | `Password@123` | `kaveri-finance` | `medium` | `CHN-01` | `assigned` | Sees only `KAV-CUST-101` & `KAV-CUST-102`; cannot create customers/loans or export CSV |
| **6** | Collection Agent 2 (Cuddalore) | `agent2.cud@kaveri.in` | `Password@123` | `kaveri-finance` | `medium` | `CUD-01` | `assigned` | Sees only `CUD-01` (`KAV-CUST-201` & `KAV-CUST-202`); cannot see `CHN-01` |
| **7** | Auditor (Read-Only) | `auditor@kaveri.in` | `Password@123` | `kaveri-finance` | `medium` | `CHN-01` | `org` | Can view all org records & **Audit Logs**; create/edit/export buttons hidden |
| **8** | Solo Owner (Isolated Org) | `owner@vaigai.in` | `Password@123` | `vaigai-finance` | `solo` | `MDU-01` | `org` | Minimal Solo navigation; sees only `VAI-CUST-901` (isolated from Kaveri Finance) |

---

## Seeded Mock Portfolio Summary

### Kaveri Finance Pvt Ltd (`kaveri-finance`)
- **Branches:** `CHN-01` (Chennai Main Branch), `CUD-01` (Cuddalore Branch)
- **Customers & Loans:**
  - `KAV-CUST-101` (`KAV-LN-101`, `₹3,00,000`, Active) — `CHN-01`, assigned to `agent1.chn@kaveri.in`
  - `KAV-CUST-102` (`KAV-LN-102`, `₹1,80,000`, Overdue) — `CHN-01`, assigned to `agent1.chn@kaveri.in`
  - `KAV-CUST-103` (`KAV-LN-103`, `₹2,50,000`, Active) — `CHN-01`, assigned to `officer.chn@kaveri.in`
  - `KAV-CUST-104` (`KAV-LN-104`, `₹1,20,000`, Overdue) — `CHN-01`, assigned to `officer.chn@kaveri.in`
  - `KAV-CUST-201` (`KAV-LN-201`, `₹2,00,000`, Active) — `CUD-01`, assigned to `agent2.cud@kaveri.in`
  - `KAV-CUST-202` (`KAV-LN-202`, `₹1,50,000`, Overdue) — `CUD-01`, assigned to `agent2.cud@kaveri.in`

### Vaigai Microfinance (`vaigai-finance`)
- **Branch:** `MDU-01` (Madurai Solo Desk)
- **Customer & Loan:** `VAI-CUST-901` (`VAI-LN-901`, `₹75,000`, Active) — isolated from all Kaveri Finance users.
