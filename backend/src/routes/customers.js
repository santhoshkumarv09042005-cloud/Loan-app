import express from 'express';
import { query } from '../db/index.js';
import { authenticateToken } from '../middleware/auth.js';
import { requirePermission, buildScopeFilter } from '../middleware/authz.js';
import { writeAuditLog } from '../utils/audit.js';

const router = express.Router();

router.get('/', authenticateToken, requirePermission('customers', 'view'), async (req, res) => {
  try {
    const search = (req.query.search || '').trim();
    const scope = buildScopeFilter({
      auth: req.auth,
      alias: 'c',
      userColumn: 'created_by',
      assigneeColumn: 'assigned_to',
      branchColumn: 'branch_id',
      startIndex: 1,
    });

    const params = [...scope.params];
    const conditions = [scope.clause];

    if (search) {
      params.push(`%${search}%`);
      const idx = params.length;
      conditions.push(
        `(c.full_name ILIKE $${idx} OR c.tamil_name ILIKE $${idx} OR c.phone ILIKE $${idx} OR c.customer_code ILIKE $${idx} OR c.city ILIKE $${idx})`
      );
    }

    const sql = `
      SELECT c.*,
        COALESCE(ls.loan_count, 0)::int AS loan_count,
        COALESCE(ls.principal_outstanding, 0)::numeric AS principal_outstanding,
        COALESCE(ls.interest_outstanding, 0)::numeric AS interest_outstanding
      FROM customers c
      LEFT JOIN (
        SELECT customer_id,
          COUNT(id)::int AS loan_count,
          COALESCE(SUM(CASE WHEN status != 'closed' THEN principal_amount - principal_paid ELSE 0 END), 0)::numeric AS principal_outstanding,
          COALESCE(SUM(CASE WHEN status != 'closed' THEN total_interest - interest_paid ELSE 0 END), 0)::numeric AS interest_outstanding
        FROM loans
        WHERE organization_id = $1
        GROUP BY customer_id
      ) ls ON ls.customer_id = c.id
      WHERE ${conditions.join(' AND ')}
      ORDER BY c.id DESC
    `;

    const { rows } = await query(sql, params);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/:id', authenticateToken, requirePermission('customers', 'view'), async (req, res) => {
  try {
    const { id } = req.params;
    const scope = buildScopeFilter({
      auth: req.auth,
      alias: 'c',
      userColumn: 'created_by',
      assigneeColumn: 'assigned_to',
      branchColumn: 'branch_id',
      startIndex: 2,
    });

    const custRes = await query(
      `SELECT c.* FROM customers c WHERE c.id = $1 AND ${scope.clause}`,
      [id, ...scope.params]
    );
    if (!custRes.rows[0]) return res.status(404).json({ error: 'Customer not found' });

    const orgId = req.auth.organizationId;
    const loansRes = await query(
      'SELECT * FROM loans WHERE customer_id = $1 AND organization_id = $2 ORDER BY id DESC',
      [id, orgId]
    );
    const paymentsRes = await query(
      `SELECT p.*, l.loan_number
       FROM payments p
       JOIN loans l ON l.id = p.loan_id AND l.organization_id = p.organization_id
       WHERE p.customer_id = $1 AND p.organization_id = $2
       ORDER BY p.payment_date DESC`,
      [id, orgId]
    );
    const commsRes = await query(
      `SELECT cm.*, l.loan_number
       FROM communications cm
       LEFT JOIN loans l ON l.id = cm.loan_id AND l.organization_id = cm.organization_id
       WHERE cm.customer_id = $1 AND cm.organization_id = $2
       ORDER BY cm.created_at DESC`,
      [id, orgId]
    );
    const ptpRes = await query(
      `SELECT ptp.*, l.loan_number
       FROM promise_to_pay ptp
       JOIN loans l ON l.id = ptp.loan_id AND l.organization_id = ptp.organization_id
       WHERE ptp.customer_id = $1 AND ptp.organization_id = $2
       ORDER BY ptp.promised_date DESC`,
      [id, orgId]
    );

    res.json({
      customer: custRes.rows[0],
      loans: loansRes.rows,
      payments: paymentsRes.rows,
      communications: commsRes.rows,
      promises: ptpRes.rows,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', authenticateToken, requirePermission('customers', 'create'), async (req, res) => {
  try {
    const {
      full_name,
      tamil_name,
      phone,
      whatsapp_number,
      email,
      address,
      city = 'Chennai',
      kyc_type = 'Aadhaar',
      kyc_number,
      kyc_verified = false,
      preferred_language = 'ta',
      notes,
    } = req.body;

    if (!full_name || !phone) {
      return res.status(400).json({ error: 'Full name and phone number are required' });
    }

    const code = 'FP-CUST-' + Math.floor(100 + Math.random() * 899);
    const { rows } = await query(
      `INSERT INTO customers
       (organization_id, branch_id, assigned_to, created_by, customer_code, full_name, tamil_name, phone, whatsapp_number, email, address, city, kyc_type, kyc_number, kyc_verified, preferred_language, notes)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)
       RETURNING *`,
      [
        req.auth.organizationId,
        req.auth.branchId,
        req.auth.userId,
        req.auth.userId,
        code,
        full_name,
        tamil_name || full_name,
        phone,
        whatsapp_number || phone,
        email || '',
        address || '',
        city,
        kyc_type,
        kyc_number || '',
        Boolean(kyc_verified),
        preferred_language,
        notes || '',
      ]
    );

    await writeAuditLog(null, {
      organizationId: req.auth.organizationId,
      actorUserId: req.auth.userId,
      action: 'customer.created',
      resourceType: 'customer',
      resourceId: rows[0].id,
      afterState: rows[0],
      req,
    });

    res.status(201).json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.patch('/:id', authenticateToken, requirePermission('customers', 'edit'), async (req, res) => {
  try {
    const { id } = req.params;
    const { kyc_verified, trust_score, preferred_language, notes } = req.body;

    const scope = buildScopeFilter({
      auth: req.auth,
      alias: '',
      userColumn: 'created_by',
      assigneeColumn: 'assigned_to',
      branchColumn: 'branch_id',
      startIndex: 6,
    });

    const beforeRes = await query(
      `SELECT * FROM customers WHERE id = $1 AND organization_id = $2`,
      [id, req.auth.organizationId]
    );

    const { rows } = await query(
      `UPDATE customers
       SET kyc_verified = COALESCE($1, kyc_verified),
           trust_score = COALESCE($2, trust_score),
           preferred_language = COALESCE($3, preferred_language),
           notes = COALESCE($4, notes)
       WHERE id = $5 AND ${scope.clause}
       RETURNING *`,
      [kyc_verified, trust_score, preferred_language, notes, id, ...scope.params]
    );
    if (!rows[0]) return res.status(404).json({ error: 'Customer not found' });

    await writeAuditLog(null, {
      organizationId: req.auth.organizationId,
      actorUserId: req.auth.userId,
      action: 'customer.updated',
      resourceType: 'customer',
      resourceId: rows[0].id,
      beforeState: beforeRes.rows[0] || null,
      afterState: rows[0],
      req,
    });

    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
