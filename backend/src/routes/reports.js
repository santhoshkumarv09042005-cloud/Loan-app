import express from 'express';
import { query } from '../db/index.js';
import { authenticateToken } from '../middleware/auth.js';
import { requirePermission, buildScopeFilter } from '../middleware/authz.js';
import { writeAuditLog } from '../utils/audit.js';

const router = express.Router();

router.get('/portfolio', authenticateToken, requirePermission('reports', 'view'), async (req, res) => {
  try {
    const loanScope = buildScopeFilter({
      auth: req.auth,
      alias: 'l',
      userColumn: 'created_by',
      assigneeColumn: 'assigned_to',
      branchColumn: 'branch_id',
      startIndex: 1,
    });

    const byStatus = await query(
      `SELECT l.status,
              COUNT(*)::int AS count,
              COALESCE(SUM(l.principal_amount - l.principal_paid), 0)::numeric AS principal_outstanding,
              COALESCE(SUM(l.total_interest - l.interest_paid), 0)::numeric AS interest_outstanding
       FROM loans l
       WHERE ${loanScope.clause}
       GROUP BY l.status`,
      loanScope.params
    );

    const byMode = await query(
      `SELECT p.payment_mode,
              COUNT(*)::int AS count,
              COALESCE(SUM(p.amount), 0)::numeric AS total_amount
       FROM payments p
       JOIN loans l ON l.id = p.loan_id AND l.organization_id = p.organization_id
       WHERE ${loanScope.clause} AND p.status = 'completed'
       GROUP BY p.payment_mode`,
      loanScope.params
    );

    const overdueDetails = await query(
      `SELECT l.loan_number, l.next_due_date, l.emi_amount,
              (l.principal_amount - l.principal_paid) AS principal_outstanding,
              (l.total_interest - l.interest_paid) AS interest_outstanding,
              c.full_name, c.tamil_name, c.phone, c.city
       FROM loans l
       JOIN customers c ON c.id = l.customer_id AND c.organization_id = l.organization_id
       WHERE l.status = 'overdue' AND ${loanScope.clause}
       ORDER BY l.next_due_date ASC`,
      loanScope.params
    );

    res.json({
      by_status: byStatus.rows,
      by_payment_mode: byMode.rows,
      overdue_accounts: overdueDetails.rows,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/export-csv', authenticateToken, requirePermission('reports', 'export'), async (req, res) => {
  try {
    const loanScope = buildScopeFilter({
      auth: req.auth,
      alias: 'l',
      userColumn: 'created_by',
      assigneeColumn: 'assigned_to',
      branchColumn: 'branch_id',
      startIndex: 1,
    });

    const { rows } = await query(
      `SELECT l.loan_number, c.full_name, c.phone, l.loan_type,
              l.principal_amount, l.principal_paid,
              (l.principal_amount - l.principal_paid) AS principal_outstanding,
              l.total_interest, l.interest_paid,
              (l.total_interest - l.interest_paid) AS interest_outstanding,
              l.interest_rate, l.rate_period, l.status, l.next_due_date
       FROM loans l
       JOIN customers c ON c.id = l.customer_id AND c.organization_id = l.organization_id
       WHERE ${loanScope.clause}
       ORDER BY l.id ASC`,
      loanScope.params
    );

    await writeAuditLog(null, {
      organizationId: req.auth.organizationId,
      actorUserId: req.auth.userId,
      action: 'report.exported',
      resourceType: 'report',
      resourceId: 'loan-ledger-csv',
      afterState: { format: 'csv', rowCount: rows.length, recordScope: req.auth.recordScope },
      req,
    });

    const headers = [
      'Loan Number',
      'Customer',
      'Phone',
      'Loan Type',
      'Principal',
      'Principal Paid',
      'Principal Outstanding',
      'Total Interest',
      'Interest Paid',
      'Interest Outstanding',
      'Rate',
      'Period',
      'Status',
      'Next Due Date',
    ];

    const csvLines = [headers.join(',')];
    for (const r of rows) {
      csvLines.push(
        [
          r.loan_number,
          `"${(r.full_name || '').replace(/"/g, '""')}"`,
          r.phone,
          `"${(r.loan_type || '').replace(/"/g, '""')}"`,
          r.principal_amount,
          r.principal_paid,
          r.principal_outstanding,
          r.total_interest,
          r.interest_paid,
          r.interest_outstanding,
          r.interest_rate,
          r.rate_period,
          r.status,
          r.next_due_date || '',
        ].join(',')
      );
    }

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="financepro-loan-ledger.csv"');
    res.send(csvLines.join('\n'));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
