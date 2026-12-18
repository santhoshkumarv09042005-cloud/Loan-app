# FinancePro — Demo Credentials & Multi-Tenant Test Accounts

> **Default Staff Password (all accounts):** `Password@123`  
> **Customer Portal Temporary Password:** `Temp@1234` *(forced password change on first login)*  
> **Platform Operator:** Atriowings Technologies

---

## 1. Platform Super Admin

| Role | Name | Email | Password | Scope |
| :--- | :--- | :--- | :--- | :--- |
| `super_admin` | Platform Super Admin | `superadmin@financepro.in` | `Password@123` | Platform-wide (All Organizations) |

---

## 2. Organizations & Business Owners (5 Organizations)

| # | Organization Name | Operating Mode | Branches | Business Owner | Email | Password |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | **Kaveri Finance Pvt Ltd** | `MEDIUMowner@kaveri.in` | Chennai Main (`CHN-01`), Cuddalore (`CUD-01`) | Arjun Kumar | `owner@kaveri.in` | `Password@123` |
| 2 | **Vaigai Microfinance** | `SMALL` | Madurai Main (`MDU-01`) | Meenakshi Sundaram | `owner@vaigai.in` | `Password@123` |
| 3 | **Kongu Capital Services** | `ENTERPRISE` | Coimbatore HQ (`CBE-01`), Salem (`SLM-01`), Erode (`ERD-01`) | Senthil Nathan | `owner@kongucapital.in` | `Password@123` |
| 4 | **Nellai Quick Lend** | `SOLO` | Tirunelveli Main (`TEN-01`) | Muthu Vel | `owner@nellailend.in` | `Password@123` |
| 5 | **Chola Agri & Gold Finance** | `MEDIUM` | Thanjavur (`TNJ-01`), Trichy (`TRY-01`) | Rajeshwari Devi | `owner@cholafinance.in` | `Password@123` |

---

## 3. Staff Accounts per Organization

### Org 1: Kaveri Finance Pvt Ltd (`MEDIUM`)

| Role | Name | Branch | Email | Password | Notes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `branch_manager` | Karthik Subramanian | Chennai Main (`CHN-01`) | `manager.chn@kaveri.in` | `Password@123` | |
| `branch_manager` | Divya Bharathi | Cuddalore (`CUD-01`) | `manager.cud@kaveri.in` | `Password@123` | |
| `loan_officer` | Vignesh Raja | Chennai Main (`CHN-01`) | `officer.chn@kaveri.in` | `Password@123` | |
| `loan_officer` | Priya Dharshini | Cuddalore (`CUD-01`) | `officer.cud@kaveri.in` | `Password@123` | |
| `collection_agent` | Suresh Babu | Chennai Main (`CHN-01`) | `agent1.chn@kaveri.in` | `Password@123` | |
| `collection_agent` | Manikandan S | Chennai Main (`CHN-01`) | `agent2.chn@kaveri.in` | `Password@123` | |
| `collection_agent` | Prakash Raj | Cuddalore (`CUD-01`) | `agent3.cud@kaveri.in` | `Password@123` | |
| `auditor` | Lakshmi Narayanan | Chennai Main (`CHN-01`) | `auditor@kaveri.in` | `Password@123` | Read-only |
| `loan_officer` | New Trainee Staff | Chennai Main (`CHN-01`) | `newstaff@kaveri.in` | `Password@123` | Zero-activity (`can_hard_delete: true`) |

### Org 2: Vaigai Microfinance (`SMALL`)

| Role | Name | Branch | Email | Password |
| :--- | :--- | :--- | :--- | :--- |
| `loan_officer` | Pandian R | Madurai Main (`MDU-01`) | `officer@vaigai.in` | `Password@123` |
| `collection_agent` | Senthil Kumar | Madurai Main (`MDU-01`) | `agent1@vaigai.in` | `Password@123` |
| `collection_agent` | Balamurugan V | Madurai Main (`MDU-01`) | `agent2@vaigai.in` | `Password@123` |

### Org 3: Kongu Capital Services (`ENTERPRISE`)

| Role | Name | Branch | Email | Password |
| :--- | :--- | :--- | :--- | :--- |
| `branch_manager` | Gowtham K | Coimbatore HQ (`CBE-01`) | `manager.cbe@kongucapital.in` | `Password@123` |
| `branch_manager` | Nithya Sri | Salem (`SLM-01`) | `manager.slm@kongucapital.in` | `Password@123` |
| `loan_officer` | Aravindhan R | Coimbatore HQ (`CBE-01`) | `officer.cbe@kongucapital.in` | `Password@123` |
| `loan_officer` | Kavitha M | Erode (`ERD-01`) | `officer.erd@kongucapital.in` | `Password@123` |
| `collection_agent` | Praveen Kumar | Coimbatore HQ (`CBE-01`) | `agent.cbe@kongucapital.in` | `Password@123` |
| `collection_agent` | Dinesh Babu | Salem (`SLM-01`) | `agent.slm@kongucapital.in` | `Password@123` |
| `collection_agent` | Sathish Kumar | Erode (`ERD-01`) | `agent.erd@kongucapital.in` | `Password@123` |
| `auditor` | Venkatesh Iyer | Coimbatore HQ (`CBE-01`) | `auditor@kongucapital.in` | `Password@123` |

### Org 4: Nellai Quick Lend (`SOLO`)

- Solo mode — managed directly by Business Owner (`owner@nellailend.in`).

### Org 5: Chola Agri & Gold Finance (`MEDIUM`)

| Role | Name | Branch | Email | Password |
| :--- | :--- | :--- | :--- | :--- |
| `branch_manager` | Marimuthu S | Thanjavur (`TNJ-01`) | `manager.tnj@cholafinance.in` | `Password@123` |
| `loan_officer` | Nandhini K | Thanjavur (`TNJ-01`) | `officer.tnj@cholafinance.in` | `Password@123` |
| `loan_officer` | Sriram V | Trichy (`TRY-01`) | `officer.try@cholafinance.in` | `Password@123` |
| `collection_agent` | Thangaraj M | Thanjavur (`TNJ-01`) | `agent.tnj@cholafinance.in` | `Password@123` |
| `collection_agent` | Kamaraj P | Trichy (`TRY-01`) | `agent.try@cholafinance.in` | `Password@123` |
| `auditor` | Soundararajan R | Thanjavur (`TNJ-01`) | `auditor@cholafinance.in` | `Password@123` |

---

## 4. Sample Customer Portal Logins

| Organization | Customer Name | 10-Digit Phone | Temporary Password | Notes |
| :--- | :--- | :--- | :--- | :--- |
| Kaveri Finance Pvt Ltd | Muruganandam P | `9840112201` | `Temp@1234` | Must change on first login |
| Kaveri Finance Pvt Ltd | Selvi Natarajan | `9840112202` | `Temp@1234` | Must change on first login |
| Vaigai Microfinance | Alagar Swamy | `9842111001` | `Temp@1234` | Must change on first login |
| Kongu Capital Services | Palanisamy G | `9843111001` | `Temp@1234` | Must change on first login |
| Kongu Capital Services | Bhuvaneshwari S | `9843111002` | `Temp@1234` | Must change on first login |
| Chola Agri & Gold Finance | Ponnusamy K | `9842411001` | `Temp@1234` | Must change on first login |

> **Hard-Delete Test Customer (Org 1):** `Deepak Test Prospect` (`9840112208`, `KAV-C08`) has zero loans and zero payments (`can_hard_delete: true`).
