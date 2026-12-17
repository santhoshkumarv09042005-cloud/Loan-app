import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';

process.env.DB_MODE = 'memory';

import app from '../src/index.js';
import { resetDatabaseForTests, getPool, seedOrganizationRoles, seedDefaultLoanProducts } from '../src/db/index.js';
import { signToken } from '../src/middleware/auth.js';
import { calculateLoanSchedule } from '../src/utils/loanMath.js';

let server;
let baseUrl;

async function api(path, { method = 'GET', token, body } = {}) {
  const headers = {};
  if (token) headers['Authorization'] = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : await res.text();
  return { status: res.status, data };
}

async function createOrgWithUsers(name) {
  const pool = await getPool();
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-' + Math.floor(1000 + Math.random() * 9000);
  const orgId = (
    await pool.query(`INSERT INTO organizations (name, slug, operating_mode) VALUES ($1, $2, 'medium') RETURNING id`, [name, slug])
  ).rows[0].id;
  const branchId = (
    await pool.query(`INSERT INTO branches (organization_id, name, code) VALUES ($1, 'Main Branch', 'MAIN-01') RETURNING id`, [orgId])
  ).rows[0].id;
  const roles = await seedOrganizationRoles(pool, orgId);
  await seedDefaultLoanProducts(pool, orgId);
  const hash = await bcrypt.hash('Password@123', 10);

  const mkUser = async (email, roleSlug) => {
    const u = (
      await pool.query(
        `INSERT INTO users (organization_id, branch_id, name, email, password_hash, role, branch_name)
         VALUES ($1, $2, $3, $4, $5, $6, 'Main Branch') RETURNING *`,
        [orgId, branchId, email.split('@')[0], email, hash, roleSlug]
      )
    ).rows[0];
    await pool.query(
      `INSERT INTO user_roles (organization_id, user_id, role_id, branch_id) VALUES ($1, $2, $3, $4)`,
      [orgId, u.id, roles[roleSlug].id, branchId]
    );
    return { user: u, token: signToken(u) };
  };

  return {
    orgId,
    branchId,
    owner: await mkUser(`owner@${slug}.in`, 'business_owner'),
    manager: await mkUser(`mgr@${slug}.in`, 'branch_manager'),
    officer: await mkUser(`officer@${slug}.in`, 'loan_officer'),
  };
}

describe('Phase 2 — Loan Products, Pipeline & Customer 360', () => {
  before(async () => {
    await resetDatabaseForTests();
    await new Promise((resolve) => {
      server = app.listen(0, () => {
        baseUrl = `http://127.0.0.1:${server.address().port}`;
        resolve();
      });
    });
  });

  after(async () => {
    if (server) await new Promise((resolve) => server.close(resolve));
  });

  it('loanMath supports daily, weekly, fortnightly, monthly, flat/reducing, and rounding rules', () => {
    const daily = calculateLoanSchedule({
      principal: 10000,
      interestRate: 18,
      interestMethod: 'flat',
      repaymentFrequency: 'daily',
      tenure: 10,
      disbursementDate: '2026-01-01',
      roundingRule: 'nearest_rupee',
    });
    assert.equal(daily.schedule.length, 10);
    assert.equal(daily.schedule[0].dueDate, '2026-01-02');
    assert.equal(daily.schedule[9].dueDate, '2026-01-11');

    const weekly = calculateLoanSchedule({
      principal: 26000,
      interestRate: 26,
      interestMethod: 'flat',
      repaymentFrequency: 'weekly',
      tenure: 4,
      disbursementDate: '2026-01-01',
      roundingRule: 'ceil_rupee',
      processingFeeType: 'percent',
      processingFeeValue: 2,
    });
    assert.equal(weekly.schedule[0].dueDate, '2026-01-08');
    assert.equal(weekly.schedule[1].dueDate, '2026-01-15');
    assert.equal(weekly.processingFee, 520);
    assert.equal(weekly.installmentAmount, Math.ceil(weekly.installmentAmount));

    const fortnightly = calculateLoanSchedule({
      principal: 50000,
      interestRate: 18,
      interestMethod: 'reducing',
      repaymentFrequency: 'fortnightly',
      tenure: 6,
      disbursementDate: '2026-01-01',
      roundingRule: 'exact_paise',
    });
    assert.equal(fortnightly.schedule[0].dueDate, '2026-01-15');
    assert.equal(fortnightly.schedule[5].remainingPrincipal, 0);

    const monthly = calculateLoanSchedule({
      principal: 100000,
      interestRate: 18,
      interestMethod: 'reducing',
      repaymentFrequency: 'monthly',
      tenure: 12,
      disbursementDate: '2026-01-01',
      roundingRule: 'nearest_rupee',
    });
    assert.equal(monthly.schedule.length, 12);
    assert.equal(monthly.schedule[11].remainingPrincipal, 0);
  });

  it('enforces loan product CRUD and tenant isolation', async () => {
    const orgA = await createOrgWithUsers('Prod Org A');
    const orgB = await createOrgWithUsers('Prod Org B');

    const listA = await api('/api/loan-products', { token: orgA.owner.token });
    assert.equal(listA.status, 200);
    assert.ok(listA.data.length >= 5);

    const created = await api('/api/loan-products', {
      method: 'POST',
      token: orgA.owner.token,
      body: {
        name: 'Festival Micro Loan',
        code: 'FEST-30',
        product_type: 'custom',
        repayment_frequency: 'daily',
        interest_method: 'flat',
        default_interest_rate: 15,
        rounding_rule: 'nearest_rupee',
      },
    });
    assert.equal(created.status, 201);

    // Org B cannot see or patch Org A's product
    const listB = await api('/api/loan-products', { token: orgB.owner.token });
    assert.ok(!listB.data.some((p) => p.id === created.data.id));

    const patchB = await api(`/api/loan-products/${created.data.id}`, {
      method: 'PATCH',
      token: orgB.owner.token,
      body: { name: 'Hacked' },
    });
    assert.equal(patchB.status, 404);
  });

  it('enforces full loan pipeline, approval_limit, immutable term versions, and disbursement transaction', async () => {
    const org = await createOrgWithUsers('Pipeline Org');
    const prods = await api('/api/loan-products', { token: org.officer.token });
    const monthlyProd = prods.data.find((p) => p.code === 'MONTHLY-EMI');

    const cust = await api('/api/customers', {
      method: 'POST',
      token: org.officer.token,
      body: { full_name: 'Pipeline Borrower', phone: '9876500001' },
    });
    assert.equal(cust.status, 201);

    // Preview schedule using product rules
    const preview = await api('/api/loans/preview-schedule', {
      method: 'POST',
      token: org.officer.token,
      body: {
        product_id: monthlyProd.id,
        principal_amount: 250000,
        tenure: 12,
      },
    });
    assert.equal(preview.status, 200);
    assert.equal(preview.data.processingFee, 2500);
    assert.equal(preview.data.schedule.length, 12);

    // Create loan in 'enquiry' stage
    const created = await api('/api/loans', {
      method: 'POST',
      token: org.officer.token,
      body: {
        customer_id: cust.data.id,
        product_id: monthlyProd.id,
        principal_amount: 250000,
        tenure_months: 12,
        pipeline_stage: 'enquiry',
      },
    });
    assert.equal(created.status, 201);
    const loanId = created.data.loan.id;
    assert.equal(created.data.loan.pipeline_stage, 'enquiry');

    // Advance enquiry -> application -> verification
    assert.equal((await api(`/api/loans/${loanId}/stage`, { method: 'PATCH', token: org.officer.token, body: { stage: 'application' } })).status, 200);
    assert.equal((await api(`/api/loans/${loanId}/stage`, { method: 'PATCH', token: org.officer.token, body: { stage: 'verification' } })).status, 200);

    // Loan officer (approvalLimit 100k) cannot approve 250k loan -> 403
    const lowApproval = await api(`/api/loans/${loanId}/stage`, {
      method: 'PATCH',
      token: org.officer.token,
      body: { stage: 'approved' },
    });
    assert.equal(lowApproval.status, 403);

    // Branch manager (approvalLimit 500k) approves -> 200 + term version snapshot created
    const mgrApproval = await api(`/api/loans/${loanId}/stage`, {
      method: 'PATCH',
      token: org.manager.token,
      body: { stage: 'approved', reason: 'Verified income & collateral' },
    });
    assert.equal(mgrApproval.status, 200);
    assert.equal(mgrApproval.data.loan.pipeline_stage, 'approved');

    // Silent edit to principal_amount after approval is blocked -> 409
    const silentEdit = await api(`/api/loans/${loanId}`, {
      method: 'PATCH',
      token: org.manager.token,
      body: { principal_amount: 300000 },
    });
    assert.equal(silentEdit.status, 409);

    // Disburse -> generates repayment_schedule rows & persists term version
    const disb = await api(`/api/loans/${loanId}/stage`, {
      method: 'PATCH',
      token: org.manager.token,
      body: { stage: 'disbursed' },
    });
    assert.equal(disb.status, 200);
    assert.equal(disb.data.schedule.length, 12);

    const detail = await api(`/api/loans/${loanId}`, { token: org.manager.token });
    assert.equal(detail.data.term_versions.length, 1);
    assert.equal(detail.data.schedule.length, 12);

    // Close loan
    const closed = await api(`/api/loans/${loanId}/stage`, {
      method: 'PATCH',
      token: org.manager.token,
      body: { stage: 'closed' },
    });
    assert.equal(closed.status, 200);
    assert.equal(closed.data.loan.status, 'closed');
  });

  it('supports Customer 360 aggregation, guarantors/collateral/verifications, and org-scoped duplicate detection', async () => {
    const orgA = await createOrgWithUsers('Cust360 Org A');
    const orgB = await createOrgWithUsers('Cust360 Org B');

    const cust = await api('/api/customers', {
      method: 'POST',
      token: orgA.manager.token,
      body: {
        full_name: 'Selvam R',
        phone: '9840999111',
        kyc_type: 'Aadhaar',
        kyc_number: '1234-5678-9012',
      },
    });
    assert.equal(cust.status, 201);
    const custId = cust.data.id;

    // Duplicate detection in Org A finds Selvam; Org B does NOT
    const dupA = await api('/api/customers/check-duplicate?phone=9840999111', { token: orgA.manager.token });
    assert.equal(dupA.data.duplicates.length, 1);

    const dupB = await api('/api/customers/check-duplicate?phone=9840999111', { token: orgB.manager.token });
    assert.equal(dupB.data.duplicates.length, 0);

    // Add guarantor relationship & verification check
    const rel = await api(`/api/customers/${custId}/relationships`, {
      method: 'POST',
      token: orgA.manager.token,
      body: { relationship_type: 'guarantor', full_name: 'Murugan Guarantor', phone: '9840111222' },
    });
    assert.equal(rel.status, 201);

    const verif = await api(`/api/customers/${custId}/verifications`, {
      method: 'POST',
      token: orgA.manager.token,
      body: { check_type: 'kyc_id', status: 'verified', notes: 'Aadhaar matched original' },
    });
    assert.equal(verif.status, 201);

    // Create loan & attach collateral
    const loan = await api('/api/loans', {
      method: 'POST',
      token: orgA.manager.token,
      body: { customer_id: custId, principal_amount: 100000, tenure_months: 6 },
    });
    assert.equal(loan.status, 201);

    const col = await api(`/api/loans/${loan.data.loan.id}/collateral`, {
      method: 'POST',
      token: orgA.manager.token,
      body: { asset_type: 'Gold Ornament', description: '22ct Chain 24g', estimated_value: 145000 },
    });
    assert.equal(col.status, 201);

    // Customer 360 aggregates everything
    const c360 = await api(`/api/customers/${custId}/360`, { token: orgA.manager.token });
    assert.equal(c360.status, 200);
    assert.equal(c360.data.relationships.length, 1);
    assert.equal(c360.data.verifications.length, 2);
    assert.equal(c360.data.customer.kyc_status, 'verified');
    assert.equal(c360.data.collateral.length, 1);
    assert.equal(c360.data.loans.length, 1);
    assert.equal(c360.data.outstanding_summary.principal_outstanding, 100000);
  });

  it('validates Indian phone/name, defaults KYC to pending, and computes trust_score dynamically', async () => {
    const org = await createOrgWithUsers('Validation Org');

    // Invalid short phone -> 400
    const badPhone = await api('/api/customers', {
      method: 'POST',
      token: org.manager.token,
      body: { full_name: 'Karthik Kumar', phone: '91' },
    });
    assert.equal(badPhone.status, 400);

    // Invalid short/numeric name -> 400
    const badName = await api('/api/customers', {
      method: 'POST',
      token: org.manager.token,
      body: { full_name: 'ab', phone: '9876543210' },
    });
    assert.equal(badName.status, 400);

    // Valid +91 phone normalizes to 10 digits, defaults KYC to pending, keeps blank tamil_name, null trust_score
    const created = await api('/api/customers', {
      method: 'POST',
      token: org.manager.token,
      body: { full_name: 'Karthik Kumar', phone: '+91 98765 43210', kyc_verified: true },
    });
    assert.equal(created.status, 201);
    assert.equal(created.data.phone, '9876543210');
    assert.equal(created.data.tamil_name, '');
    assert.equal(created.data.kyc_status, 'pending');
    assert.equal(created.data.kyc_verified, false);
    assert.equal(created.data.trust_score, null);
  });

  it('enforces safe hard-delete (zero activity only) and deactivation for users and customers', async () => {
    const org = await createOrgWithUsers('SafeDelete Org');

    // 1. Provision a brand-new user with zero operational history -> hard delete succeeds (200)
    const freshUserRes = await api('/api/users', {
      method: 'POST',
      token: org.owner.token,
      body: {
        name: 'Temp Agent',
        email: `temp.${Date.now()}@safedelete.in`,
        password: 'Password@123',
        role_slug: 'collection_agent',
        branch_id: org.branchId,
      },
    });
    assert.equal(freshUserRes.status, 201);
    const freshUserId = freshUserRes.data.user.id;

    const delFreshUser = await api(`/api/users/${freshUserId}`, {
      method: 'DELETE',
      token: org.owner.token,
    });
    assert.equal(delFreshUser.status, 200);
    assert.equal(delFreshUser.data.deleted, true);

    // 2. Provision a second user, log them in (creates audit_logs activity) -> hard delete returns 409, deactivate blocks login (403)
    const activeEmail = `active.${Date.now()}@safedelete.in`;
    const activeUserRes = await api('/api/users', {
      method: 'POST',
      token: org.owner.token,
      body: {
        name: 'Active Agent',
        email: activeEmail,
        password: 'Password@123',
        role_slug: 'collection_agent',
        branch_id: org.branchId,
      },
    });
    assert.equal(activeUserRes.status, 201);
    const activeUserId = activeUserRes.data.user.id;

    const agentLogin = await api('/api/auth/login', {
      method: 'POST',
      body: { email: activeEmail, password: 'Password@123' },
    });
    assert.equal(agentLogin.status, 200);

    const delActiveUser = await api(`/api/users/${activeUserId}`, {
      method: 'DELETE',
      token: org.owner.token,
    });
    assert.equal(delActiveUser.status, 409);

    const deactivate = await api(`/api/users/${activeUserId}/status`, {
      method: 'PATCH',
      token: org.owner.token,
      body: { is_active: false },
    });
    assert.equal(deactivate.status, 200);
    assert.equal(deactivate.data.user.is_active, false);

    // Deactivated user cannot log in (403) and existing JWT is rejected (403)
    const blockedLogin = await api('/api/auth/login', {
      method: 'POST',
      body: { email: activeEmail, password: 'Password@123' },
    });
    assert.equal(blockedLogin.status, 403);

    const blockedJwt = await api('/api/me/workspace', { token: agentLogin.data.token });
    assert.equal(blockedJwt.status, 403);

    // 3. Zero-loan customer can be deleted (200); customer with a loan returns 409
    const dummyCust = await api('/api/customers', {
      method: 'POST',
      token: org.owner.token,
      body: { full_name: 'Dummy Test', phone: '9876500001' },
    });
    assert.equal(dummyCust.status, 201);

    const delDummyCust = await api(`/api/customers/${dummyCust.data.id}`, {
      method: 'DELETE',
      token: org.owner.token,
    });
    assert.equal(delDummyCust.status, 200);
    assert.equal(delDummyCust.data.deleted, true);

    const loanCust = await api('/api/customers', {
      method: 'POST',
      token: org.owner.token,
      body: { full_name: 'Loan Borrower', phone: '9876500002' },
    });
    assert.equal(loanCust.status, 201);

    const loanRes = await api('/api/loans', {
      method: 'POST',
      token: org.owner.token,
      body: { customer_id: loanCust.data.id, principal_amount: 50000, tenure_months: 6 },
    });
    assert.equal(loanRes.status, 201);

    const delLoanCust = await api(`/api/customers/${loanCust.data.id}`, {
      method: 'DELETE',
      token: org.owner.token,
    });
    assert.equal(delLoanCust.status, 409);
  });
});
