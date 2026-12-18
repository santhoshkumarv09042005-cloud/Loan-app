import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { initDatabase, seedOrganizationRoles, seedDefaultLoanProducts, getDbEngine } from '../src/db/index.js';
import { calculateLoanSchedule } from '../src/utils/loanMath.js';
import { writeAuditLog } from '../src/utils/audit.js';

const DEMO_PASSWORD = 'Password@123';

async function upsertOrganization(pool, { name, slug, operating_mode, enabled_modules }) {
  const res = await pool.query(
    `INSERT INTO organizations (name, slug, operating_mode, enabled_modules, currency, locale)
     VALUES ($1, $2, $3, $4::jsonb, 'INR', 'en')
     ON CONFLICT (slug) DO UPDATE
       SET name = EXCLUDED.name,
           operating_mode = EXCLUDED.operating_mode,
           enabled_modules = EXCLUDED.enabled_modules
     RETURNING *`,
    [name, slug, operating_mode, JSON.stringify(enabled_modules)]
  );
  return res.rows[0];
}

async function upsertBranch(pool, organizationId, { name, code }) {
  const res = await pool.query(
    `INSERT INTO branches (organization_id, name, code, is_active)
     VALUES ($1, $2, $3, TRUE)
     ON CONFLICT (organization_id, code) DO UPDATE
       SET name = EXCLUDED.name,
           is_active = TRUE
     RETURNING *`,
    [organizationId, name, code]
  );
  return res.rows[0];
}

async function upsertUserWithRole(pool, { organizationId, branchId, branchName, name, email, passwordHash, roleObj, userRoleLabel }) {
  const res = await pool.query(
    `INSERT INTO users (organization_id, branch_id, name, email, password_hash, role, branch_name, preferred_lang)
     VALUES ($1, $2, $3, $4, $5, $6, $7, 'en')
     ON CONFLICT (email) DO UPDATE
       SET organization_id = EXCLUDED.organization_id,
           branch_id = EXCLUDED.branch_id,
           name = EXCLUDED.name,
           password_hash = EXCLUDED.password_hash,
           role = EXCLUDED.role,
           branch_name = EXCLUDED.branch_name
     RETURNING *`,
    [organizationId, branchId, name, email, passwordHash, userRoleLabel || roleObj.slug, branchName]
  );
  const user = res.rows[0];

  await pool.query(
    `INSERT INTO user_roles (organization_id, user_id, role_id, branch_id, expires_at)
     VALUES ($1, $2, $3, $4, NULL)
     ON CONFLICT (organization_id, user_id, role_id) DO UPDATE
       SET branch_id = EXCLUDED.branch_id,
           expires_at = NULL`,
    [organizationId, user.id, roleObj.id, branchId]
  );

  return user;
}

async function upsertCustomer(pool, data) {
  const res = await pool.query(
    `INSERT INTO customers
     (organization_id, branch_id, assigned_to, created_by, customer_code, full_name, tamil_name, phone, whatsapp_number, email, address, city, kyc_type, kyc_number, kyc_verified, preferred_language, trust_score, notes)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)
     ON CONFLICT (customer_code) DO UPDATE
       SET organization_id = EXCLUDED.organization_id,
           branch_id = EXCLUDED.branch_id,
           assigned_to = EXCLUDED.assigned_to,
           full_name = EXCLUDED.full_name,
           tamil_name = EXCLUDED.tamil_name
     RETURNING *`,
    [
      data.organization_id,
      data.branch_id,
      data.assigned_to,
      data.created_by,
      data.customer_code,
      data.full_name,
      data.tamil_name,
      data.phone,
      data.phone,
      data.email || '',
      data.address || '',
      data.city,
      data.kyc_type || 'Aadhaar',
      data.kyc_number || 'XXXX-XXXX-1000',
      data.kyc_verified ?? true,
      data.preferred_language || 'ta',
      data.trust_score ?? 85,
      data.notes || '',
    ]
  );
  return res.rows[0];
}

async function upsertLoanWithScheduleAndPayment(pool, data) {
  const existing = await pool.query('SELECT * FROM loans WHERE loan_number = $1', [data.loan_number]);
  if (existing.rows[0]) {
    return existing.rows[0];
  }

  const calc = calculateLoanSchedule({
    principal: data.principal_amount,
    interestRate: data.interest_rate,
    ratePeriod: data.rate_period || 'annual',
    interestType: data.interest_type || 'reducing',
    tenureMonths: data.tenure_months,
    disbursementDate: data.disbursement_date,
  });

  const paidCount = data.paid_count || 0;
  const overdueCount = data.overdue_count || 0;
  let principalPaid = 0;
  let interestPaid = 0;
  let nextDueDate = null;

  calc.schedule.forEach((row, idx) => {
    if (idx < paidCount) {
      principalPaid = +(principalPaid + row.principal_due).toFixed(2);
      interestPaid = +(interestPaid + row.interest_due).toFixed(2);
    } else if (!nextDueDate) {
      nextDueDate = row.due_date;
    }
  });

  const status = overdueCount > 0 ? 'overdue' : paidCount >= calc.schedule.length ? 'closed' : 'active';

  const loanRes = await pool.query(
    `INSERT INTO loans
     (organization_id, branch_id, assigned_to, loan_number, customer_id, loan_type, principal_amount, interest_rate, rate_period, interest_type, tenure_months, emi_amount, total_interest, principal_paid, interest_paid, disbursement_date, next_due_date, status, collateral_note, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20)
     RETURNING *`,
    [
      data.organization_id,
      data.branch_id,
      data.assigned_to,
      data.loan_number,
      data.customer_id,
      data.loan_type,
      data.principal_amount,
      data.interest_rate,
      data.rate_period || 'annual',
      data.interest_type || 'reducing',
      data.tenure_months,
      calc.emi_amount,
      calc.total_interest,
      principalPaid,
      interestPaid,
      data.disbursement_date,
      nextDueDate,
      status,
      data.collateral_note || '',
      data.created_by,
    ]
  );
  const loan = loanRes.rows[0];

  for (let idx = 0; idx < calc.schedule.length; idx++) {
    const row = calc.schedule[idx];
    let rowStatus = 'upcoming';
    let pPaid = 0;
    let iPaid = 0;
    let paidDate = null;

    if (idx < paidCount) {
      rowStatus = 'paid';
      pPaid = row.principal_due;
      iPaid = row.interest_due;
      paidDate = row.due_date;
    } else if (idx < paidCount + overdueCount) {
      rowStatus = 'overdue';
    }

    await pool.query(
      `INSERT INTO repayment_schedule
       (organization_id, loan_id, installment_no, due_date, principal_due, interest_due, total_due, principal_paid, interest_paid, status, paid_date)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
      [
        data.organization_id,
        loan.id,
        row.installment_no,
        row.due_date,
        row.principal_due,
        row.interest_due,
        row.total_due,
        pPaid,
        iPaid,
        rowStatus,
        paidDate,
      ]
    );
  }

  if (paidCount > 0 && data.receipt_number) {
    const firstPaid = calc.schedule[0];
    await pool.query(
      `INSERT INTO payments
       (organization_id, branch_id, receipt_number, loan_id, customer_id, amount, principal_component, interest_component, allocation_penalty, allocation_interest, allocation_principal, status, payment_mode, reference_no, payment_date, notes, recorded_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,0,$8,$7,'completed',$9,$10,$11,$12,$13)
       ON CONFLICT (organization_id, receipt_number) DO NOTHING`,
      [
        data.organization_id,
        data.branch_id,
        data.receipt_number,
        loan.id,
        data.customer_id,
        +(principalPaid + interestPaid).toFixed(2),
        principalPaid,
        interestPaid,
        data.payment_mode || 'UPI',
        data.reference_no || `UPI/${data.receipt_number}`,
        firstPaid.due_date,
        `Seeded ${paidCount} installment(s) collected`,
        data.assigned_to,
      ]
    );
  }

  return loan;
}

async function run() {
  const pool = await initDatabase();
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);

  // 1. Primary Demo Org: Kaveri Finance Pvt Ltd (medium mode)
  const kaveri = await upsertOrganization(pool, {
    name: 'Kaveri Finance Pvt Ltd',
    slug: 'kaveri-finance',
    operating_mode: 'medium',
    enabled_modules: [
      'dashboard',
      'customers',
      'loans',
      'payments',
      'calculator',
      'communications',
      'reports',
      'branches',
      'audit',
      'settings',
    ],
  });

  const chnBranch = await upsertBranch(pool, kaveri.id, {
    name: 'Chennai Main Branch',
    code: 'CHN-01',
  });
  const cudBranch = await upsertBranch(pool, kaveri.id, {
    name: 'Cuddalore Branch',
    code: 'CUD-01',
  });

  const kaveriRoles = await seedOrganizationRoles(pool, kaveri.id);
  await seedDefaultLoanProducts(pool, kaveri.id);

  // Ensure collection_agent in Kaveri Finance uses 'assigned' record_scope as specified
  await pool.query(
    `UPDATE roles SET record_scope = 'assigned' WHERE id = $1`,
    [kaveriRoles.collection_agent.id]
  );
  kaveriRoles.collection_agent.record_scope = 'assigned';

  // Seed 7 ordered login accounts
  const superAdmin = await upsertUserWithRole(pool, {
    organizationId: kaveri.id,
    branchId: chnBranch.id,
    branchName: chnBranch.name,
    name: 'Platform Super Admin',
    email: 'superadmin@financepro.in',
    passwordHash,
    roleObj: kaveriRoles.business_owner,
    userRoleLabel: 'platform_super_admin',
  });

  const owner = await upsertUserWithRole(pool, {
    organizationId: kaveri.id,
    branchId: chnBranch.id,
    branchName: chnBranch.name,
    name: 'Kaveri Owner',
    email: 'owner@kaveri.in',
    passwordHash,
    roleObj: kaveriRoles.business_owner,
  });

  const mgrChn = await upsertUserWithRole(pool, {
    organizationId: kaveri.id,
    branchId: chnBranch.id,
    branchName: chnBranch.name,
    name: 'Chennai Branch Manager',
    email: 'manager.chn@kaveri.in',
    passwordHash,
    roleObj: kaveriRoles.branch_manager,
  });

  const officerChn = await upsertUserWithRole(pool, {
    organizationId: kaveri.id,
    branchId: chnBranch.id,
    branchName: chnBranch.name,
    name: 'Chennai Loan Officer',
    email: 'officer.chn@kaveri.in',
    passwordHash,
    roleObj: kaveriRoles.loan_officer,
  });

  const agent1Chn = await upsertUserWithRole(pool, {
    organizationId: kaveri.id,
    branchId: chnBranch.id,
    branchName: chnBranch.name,
    name: 'Collection Agent 1 (CHN)',
    email: 'agent1.chn@kaveri.in',
    passwordHash,
    roleObj: kaveriRoles.collection_agent,
  });

  const agent2Cud = await upsertUserWithRole(pool, {
    organizationId: kaveri.id,
    branchId: cudBranch.id,
    branchName: cudBranch.name,
    name: 'Collection Agent 2 (CUD)',
    email: 'agent2.cud@kaveri.in',
    passwordHash,
    roleObj: kaveriRoles.collection_agent,
  });

  const auditor = await upsertUserWithRole(pool, {
    organizationId: kaveri.id,
    branchId: chnBranch.id,
    branchName: chnBranch.name,
    name: 'Kaveri Internal Auditor',
    email: 'auditor@kaveri.in',
    passwordHash,
    roleObj: kaveriRoles.auditor,
  });

  // 2. Seed 6 customers for Kaveri Finance split across CHN-01 and CUD-01
  const kaveriCustomersSpec = [
    {
      customer_code: 'KAV-CUST-101',
      full_name: 'Aravindhan Natarajan',
      tamil_name: 'அரவிந்தன் நடராஜன்',
      phone: '9840511223',
      city: 'Chennai',
      branch_id: chnBranch.id,
      assigned_to: agent1Chn.id,
      created_by: officerChn.id,
      loan_number: 'KAV-LN-101',
      loan_type: 'Textile Working Capital',
      principal_amount: 300000,
      interest_rate: 18,
      tenure_months: 12,
      disbursement_date: '2026-08-01',
      paid_count: 3,
      overdue_count: 0,
      receipt_number: 'KAV-RCPT-101',
    },
    {
      customer_code: 'KAV-CUST-102',
      full_name: 'Lakshmi Narayanan',
      tamil_name: 'லட்சுமி நாராயணன்',
      phone: '9840622334',
      city: 'Chennai',
      branch_id: chnBranch.id,
      assigned_to: agent1Chn.id,
      created_by: mgrChn.id,
      loan_number: 'KAV-LN-102',
      loan_type: 'Grocery Store Expansion',
      principal_amount: 180000,
      interest_rate: 1.5,
      rate_period: 'monthly',
      interest_type: 'flat',
      tenure_months: 10,
      disbursement_date: '2026-07-15',
      paid_count: 2,
      overdue_count: 1,
      receipt_number: 'KAV-RCPT-102',
    },
    {
      customer_code: 'KAV-CUST-103',
      full_name: 'Vigneshwaran S',
      tamil_name: 'விக்னேஸ்வரன் எஸ்',
      phone: '9444133445',
      city: 'Chennai',
      branch_id: chnBranch.id,
      assigned_to: officerChn.id,
      created_by: officerChn.id,
      loan_number: 'KAV-LN-103',
      loan_type: 'Equipment Finance',
      principal_amount: 250000,
      interest_rate: 16,
      tenure_months: 12,
      disbursement_date: '2026-09-01',
      paid_count: 2,
      overdue_count: 0,
      receipt_number: 'KAV-RCPT-103',
    },
    {
      customer_code: 'KAV-CUST-104',
      full_name: 'Revathi Balasubramanian',
      tamil_name: 'ரேவதி பாலசுப்பிரமணியன்',
      phone: '9790144556',
      city: 'Chennai',
      branch_id: chnBranch.id,
      assigned_to: officerChn.id,
      created_by: mgrChn.id,
      loan_number: 'KAV-LN-104',
      loan_type: 'Tailoring Unit Loan',
      principal_amount: 120000,
      interest_rate: 15,
      tenure_months: 6,
      disbursement_date: '2026-09-10',
      paid_count: 1,
      overdue_count: 1,
      receipt_number: 'KAV-RCPT-104',
    },
    {
      customer_code: 'KAV-CUST-201',
      full_name: 'Thirumalai Rajendran',
      tamil_name: 'திருமலை ராஜேந்திரன்',
      phone: '9443255667',
      city: 'Cuddalore',
      branch_id: cudBranch.id,
      assigned_to: agent2Cud.id,
      created_by: owner.id,
      loan_number: 'KAV-LN-201',
      loan_type: 'Agri Supply Loan',
      principal_amount: 200000,
      interest_rate: 18,
      tenure_months: 12,
      disbursement_date: '2026-08-10',
      paid_count: 2,
      overdue_count: 0,
      receipt_number: 'KAV-RCPT-201',
    },
    {
      customer_code: 'KAV-CUST-202',
      full_name: 'Selvi Muthukumar',
      tamil_name: 'செல்வி முத்துக்குமார்',
      phone: '9962366778',
      city: 'Cuddalore',
      branch_id: cudBranch.id,
      assigned_to: agent2Cud.id,
      created_by: owner.id,
      loan_number: 'KAV-LN-202',
      loan_type: 'Dairy & Livestock Loan',
      principal_amount: 150000,
      interest_rate: 1.6,
      rate_period: 'monthly',
      interest_type: 'flat',
      tenure_months: 10,
      disbursement_date: '2026-07-20',
      paid_count: 1,
      overdue_count: 2,
      receipt_number: 'KAV-RCPT-202',
    },
  ];

  for (const spec of kaveriCustomersSpec) {
    const customer = await upsertCustomer(pool, {
      ...spec,
      organization_id: kaveri.id,
    });
    await upsertLoanWithScheduleAndPayment(pool, {
      ...spec,
      organization_id: kaveri.id,
      customer_id: customer.id,
    });
  }

  // 3. Second Org: Vaigai Microfinance (solo mode, isolated)
  const vaigai = await upsertOrganization(pool, {
    name: 'Vaigai Microfinance',
    slug: 'vaigai-finance',
    operating_mode: 'solo',
    enabled_modules: ['dashboard', 'customers', 'loans', 'payments', 'calculator', 'communications', 'reports', 'settings'],
  });
  const vaigaiBranch = await upsertBranch(pool, vaigai.id, {
    name: 'Madurai Solo Desk',
    code: 'MDU-01',
  });
  const vaigaiRoles = await seedOrganizationRoles(pool, vaigai.id);
  await seedDefaultLoanProducts(pool, vaigai.id);
  const vaigaiOwner = await upsertUserWithRole(pool, {
    organizationId: vaigai.id,
    branchId: vaigaiBranch.id,
    branchName: vaigaiBranch.name,
    name: 'Vaigai Solo Lender',
    email: 'owner@vaigai.in',
    passwordHash,
    roleObj: vaigaiRoles.business_owner,
  });

  const vaigaiCustomer = await upsertCustomer(pool, {
    organization_id: vaigai.id,
    branch_id: vaigaiBranch.id,
    assigned_to: vaigaiOwner.id,
    created_by: vaigaiOwner.id,
    customer_code: 'VAI-CUST-901',
    full_name: 'Pandian Madurai',
    tamil_name: 'பாண்டியன் மதுரை',
    phone: '9894099887',
    city: 'Madurai',
    notes: 'Isolated Vaigai Microfinance borrower',
  });

  await upsertLoanWithScheduleAndPayment(pool, {
    organization_id: vaigai.id,
    branch_id: vaigaiBranch.id,
    assigned_to: vaigaiOwner.id,
    created_by: vaigaiOwner.id,
    customer_id: vaigaiCustomer.id,
    loan_number: 'VAI-LN-901',
    loan_type: 'Solo Micro Loan',
    principal_amount: 75000,
    interest_rate: 18,
    tenure_months: 6,
    disbursement_date: '2026-10-01',
    paid_count: 1,
    overdue_count: 0,
    receipt_number: 'VAI-RCPT-901',
  });

  await writeAuditLog(pool, {
    organizationId: kaveri.id,
    actorUserId: superAdmin.id,
    action: 'seed.demo_roles',
    resourceType: 'organization',
    resourceId: kaveri.id,
    reason: 'Idempotent demo roles and portfolio seed executed',
  });

  console.log(`\n[Seed] Completed successfully on ${getDbEngine()}`);
  console.table([
    { Order: 1, Role: 'Platform Super Admin', Email: superAdmin.email, Password: DEMO_PASSWORD, Org: 'kaveri-finance', Branch: 'CHN-01', Scope: 'org' },
    { Order: 2, Role: 'Business Owner', Email: owner.email, Password: DEMO_PASSWORD, Org: 'kaveri-finance', Branch: 'CHN-01', Scope: 'org' },
    { Order: 3, Role: 'Branch Manager (CHN)', Email: mgrChn.email, Password: DEMO_PASSWORD, Org: 'kaveri-finance', Branch: 'CHN-01', Scope: 'branch' },
    { Order: 4, Role: 'Loan Officer (CHN)', Email: officerChn.email, Password: DEMO_PASSWORD, Org: 'kaveri-finance', Branch: 'CHN-01', Scope: 'assigned' },
    { Order: 5, Role: 'Collection Agent 1 (CHN)', Email: agent1Chn.email, Password: DEMO_PASSWORD, Org: 'kaveri-finance', Branch: 'CHN-01', Scope: 'assigned' },
    { Order: 6, Role: 'Collection Agent 2 (CUD)', Email: agent2Cud.email, Password: DEMO_PASSWORD, Org: 'kaveri-finance', Branch: 'CUD-01', Scope: 'assigned' },
    { Order: 7, Role: 'Auditor (Read-Only)', Email: auditor.email, Password: DEMO_PASSWORD, Org: 'kaveri-finance', Branch: 'CHN-01', Scope: 'org' },
    { Order: 8, Role: 'Solo Owner (Isolated Org)', Email: vaigaiOwner.email, Password: DEMO_PASSWORD, Org: 'vaigai-finance', Branch: 'MDU-01', Scope: 'org (solo)' },
  ]);

  process.exit(0);
}

run().catch((err) => {
  console.error('[Seed] Failed:', err);
  process.exit(1);
});
