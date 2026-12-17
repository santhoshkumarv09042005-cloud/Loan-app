import express from 'express';
import { query } from '../db/index.js';
import { authenticateToken } from '../middleware/auth.js';
import { requirePermission } from '../middleware/authz.js';

const router = express.Router();

router.get('/', authenticateToken, requirePermission('audit', 'view'), async (req, res) => {
  try {
    const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 50));
    const { rows } = await query(
      `SELECT al.*, u.name AS actor_name, u.email AS actor_email
       FROM audit_logs al
       LEFT JOIN users u ON u.id = al.actor_user_id AND u.organization_id = al.organization_id
       WHERE al.organization_id = $1
       ORDER BY al.created_at DESC, al.id DESC
       LIMIT $2`,
      [req.auth.organizationId, limit]
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.patch('/*', authenticateToken, (_req, res) => {
  res.status(405).json({ error: 'Audit logs are append-only and immutable' });
});
router.put('/*', authenticateToken, (_req, res) => {
  res.status(405).json({ error: 'Audit logs are append-only and immutable' });
});

export default router;
