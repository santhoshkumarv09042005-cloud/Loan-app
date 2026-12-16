import express from 'express';
import { query } from '../db/index.js';
import { authenticateToken } from '../middleware/auth.js';
import { requirePermission, buildScopeFilter } from '../middleware/authz.js';
import { calculateLoanSchedule } from '../utils/loanMath.js';
import { writeAuditLog } from '../utils/audit.js';

const router = express.Router();

router.post('/preview', authenticateToken, requirePermission('loans', 'view'), (req, res) => {
  try {
    const {
      principal_amount,
      interest_rate,
      rate_period = 'annual',
      interest_type = 'reducing',
      tenure_months,
      disbursement_date,
    } = req.body;

    if (!principal_amount || !tenure_months) {
      return res.status(400).json({ error: 'Principal and tenure are required' });
    }

    const result = calculateLoanSchedule({
      principal: principal_amount,
      interestRate: interest_rate || 0,
      ratePeriod: rate_period,
      interestType: interest_type,
      tenureMonths: tenure_months,
      disbursementDate: disbursement_date,
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/', authenticateToken, requirePermission('loans', 'view'), async (req, res) => {
  try {
    const { status, search } = req.query;
    const scope = buildScopeFilter({
      auth: req.auth,
      alias: 'l',
      userColumn: 'created_by',
      assigneeColumn: 'assigned_to',
      branchColumn: 'branch_id',
      startIndex: 1,
    });

    const conditions = [scope.clause];
    const params = [...scope.params];

    if (status && status !== 'all') {
      params.push(status);
      conditions.push(`l.status = $${params.length}`);
    }
    if (search && search.trim()) {
      params.push(`%${search.trim()}%`);
      conditions.push(
        `(l.loan_number ILIKE $${params.length} OR c.full_name ILIKE $${params.length} OR c.tamil_name ILIKE $${params.length} OR c.phone ILIKE $${params.length})`
      );
    }

    const { rows } = await query(
      `SELECT l.*,
              c.full_name AS customer_name,
              c.tamil_name AS customer_tamil_name,
              c.phone AS customer_phone,
              c.preferred_language,
              (l.principal_amount - l.principal_paid) AS principal_outstanding,
              (l.total_interest - l.interest_paid) AS interest_outstanding,
              ((l.principal_amount - l.principal_paid) + (l.total_interest - l.interest_paid)) AS total_outstanding
       FROM loans l
       JOIN customers c ON c.id = l.customer_id AND c.organization_id = l.organization_id
       WHERE ${conditions.join(' AND ')}
       ORDER BY l.id DESC`,
      params
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/:id', authenticateToken, requirePermission('loans', 'view'), async (req, res) => {
  try {
    const { id } = req.params;
    const scope = buildScopeFilter({
      auth: req.auth,
      alias: 'l',
      userColumn: 'created_by',
      assigneeColumn: 'assigned_to',
      branchColumn: 'branch_id',
      startIndex: 2,
    });

    const loanRes = await query(
      `SELECT l.*,
              c.full_name AS customer_name,
              c.tamil_name AS customer_tamil_name,
              c.phone AS customer_phone,
              c.whatsapp_number,
              c.city,
              c.preferred_language,
              (l.principal_amount - l.principal_paid) AS principal_outstanding,
              (l.total_interest - l.interest_paid) AS interest_outstanding,
              ((l.principal_amount - l.principal_paid) + (l.total_interest - l.interest_paid)) AS total_outstanding
       FROM loans l
       JOIN customers c ON c.id = l.customer_id AND c.organization_id = l.organization_id
       WHERE l.id = $1 AND ${scope.clause}`,
      [id, ...scope.params]
    );
    if (!loanRes.rows[0]) return res.status(404).json({ error: 'Loan not found' });

    const orgId = req.auth.organizationId;
    const scheduleRes = await query(
      'SELECT * FROM repayment_schedule WHERE loan_id = $1 AND organization_id = $2 ORDER BY installment_no ASC',
      [id, orgId]
    );
    const paymentsRes = await query(
      'SELECT * FROM payments WHERE loan_id = $1 AND organization_id = $2 ORDER BY payment_date DESC, id DESC',
      [id, orgId]
    );
    const commsRes = await query(
      'SELECT * FROM communications WHERE loan_id = $1 AND organization_id = $2 ORDER BY created_at DESC',
      [id, orgId]
    );

    res.json({
      loan: loanRes.rows[0],
      schedule: scheduleRes.rows,
      payments: paymentsRes.rows,
      communications: commsRes.rows,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', authenticateToken, requirePermission('loans', 'create'), async (req, res) => {
  try {
    const {
      customer_id,
      loan_type = 'Business Working Capital',
      principal_amount,
      interest_rate,
      rate_period = 'annual',
      interest_type = 'reducing',
      tenure_months,
      disbursement_date,
      collateral_note = '',
    } = req.body;

    if (!customer_id || !principal_amount || !tenure_months) {
      return res.status(400).json({ error: 'Customer, principal amount, and tenure are required' });
    }

    // Verify customer belongs to authenticated user's organization and scope
    const custScope = buildScopeFilter({
      auth: req.auth,
      alias: 'c',
      userColumn: 'created_by',
      assigneeColumn: 'assigned_to',
      branchColumn: 'branch_id',
      startIndex: 2,
    });
    const custCheck = await query(
      `SELECT id, branch_id FROM customers c WHERE c.id = $1 AND ${custScope.clause}`,
      [customer_id, ...custScope.params]
    );
    if (!custCheck.rows[0]) {
      return res.status(404).json({ error: 'Customer not found' });
    }

    const disbDate = disbursement_date || new Date().toISOString().slice(0, 10);
    const calc = calculateLoanSchedule({
      principal: principal_amount,
      interestRate: interest_rate || 0,
      ratePeriod: rate_period,
      interestType: interest_type,
      tenureMonths: tenure_months,
      disbursementDate: disbDate,
    });

    const loanNumber = 'LN-2026-' + Math.floor(100 + Math.random() * 899);
    const firstDueDate = calc.schedule[0]?.due_date || disbDate;
    const branchId = custCheck.rows[0].branch_id || req.auth.branchId;

    const loanRes = await query(
      `INSERT INTO loans
       (organization_id, branch_id, assigned_to, loan_number, customer_id, loan_type, principal_amount, interest_rate, rate_period, interest_type, tenure_months, emi_amount, total_interest, disbursement_date, next_due_date, status, collateral_note, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,'active',$16,$17)
       RETURNING *`,
      [
        req.auth.organizationId,
        branchId,
        req.auth.userId,
        loanNumber,
        customer_id,
        loan_type,
        principal_amount,
        interest_rate || 0,
        rate_period,
        interest_type,
        tenure_months,
        calc.emi_amount,
        calc.total_interest,
        disbDate,
        firstDueDate,
        collateral_note,
        req.auth.userId,
      ]
    );

    const loan = loanRes.rows[0];

    for (const row of calc.schedule) {
      await query(
        `INSERT INTO repayment_schedule
         (organization_id, loan_id, installment_no, due_date, principal_due, interest_due, total_due, status)
         VALUES ($1,$2,$3,$4,$5,$6,$7,'upcoming')`,
        [req.auth.organizationId, loan.id, row.installment_no, row.due_date, row.principal_due, row.interest_due, row.total_due]
      );
    }

    await writeAuditLog(null, {
      organizationId: req.auth.organizationId,
      actorUserId: req.auth.userId,
      action: 'loan.created',
      resourceType: 'loan',
      resourceId: loan.id,
      afterState: loan,
      req,
    });

    res.status(201).json({ loan, schedule: calc.schedule });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
