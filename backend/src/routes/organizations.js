import express from 'express';
import { query } from '../db/index.js';
import { authenticateToken } from '../middleware/auth.js';
import { writeAuditLog } from '../utils/audit.js';

const router = express.Router();

const SUPER_ADMIN_ROLES = ['platform_super_admin', 'super_admin'];
const OWNER_ROLES = [...SUPER_ADMIN_ROLES, 'business_owner'];

function getRoleSlug(auth) {
  return auth?.roleSlug || auth?.user?.role || '';
}

function isSuperAdmin(auth) {
  return SUPER_ADMIN_ROLES.includes(getRoleSlug(auth));
}

function isOwnerOrSuper(auth) {
  return OWNER_ROLES.includes(getRoleSlug(auth));
}

// PATCH /api/organizations/:id
router.patch('/organizations/:id', authenticateToken, async (req, res) => {
  try {
    if (!isOwnerOrSuper(req.auth)) {
      return res.status(403).json({ error: 'Only Super Admin or Business Owner can update organization settings' });
    }
    const targetOrgId = Number(req.params.id);
    if (!isSuperAdmin(req.auth) && targetOrgId !== req.auth.organizationId) {
      return res.status(403).json({ error: 'Business Owners can only edit their own organization' });
    }

    const beforeRes = await query('SELECT * FROM organizations WHERE id = $1', [targetOrgId]);
    if (!beforeRes.rows[0]) {
      return res.status(404).json({ error: 'Organization not found' });
    }

    const { name, operating_mode, enabled_modules, currency, locale, settings } = req.body;
    if (currency !== undefined && !isSuperAdmin(req.auth)) {
      return res.status(403).json({ error: 'Only Super Admin can change organization currency' });
    }

    const { rows } = await query(
      `UPDATE organizations
       SET name = COALESCE($1, name),
           operating_mode = COALESCE($2, operating_mode),
           enabled_modules = COALESCE($3::jsonb, enabled_modules),
           currency = COALESCE($4, currency),
           locale = COALESCE($5, locale),
           settings = COALESCE($6::jsonb, settings),
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $7
       RETURNING *`,
      [
        name ?? null,
        operating_mode ?? null,
        enabled_modules ? JSON.stringify(enabled_modules) : null,
        currency ?? null,
        locale ?? null,
        settings ? JSON.stringify(settings) : null,
        targetOrgId,
      ]
    );

    await writeAuditLog(null, {
      organizationId: targetOrgId,
      actorUserId: req.auth.userId,
      action: 'organization.updated',
      resourceType: 'organization',
      resourceId: targetOrgId,
      beforeState: beforeRes.rows[0],
      afterState: rows[0],
      req,
    });

    res.json({ organization: rows[0] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH /api/roles/:id
router.patch('/roles/:id', authenticateToken, async (req, res) => {
  try {
    if (!isOwnerOrSuper(req.auth)) {
      return res.status(403).json({ error: 'Only Super Admin or Business Owner can update role approval limits' });
    }
    const roleId = Number(req.params.id);
    const beforeRes = await query('SELECT * FROM roles WHERE id = $1', [roleId]);
    const targetRole = beforeRes.rows[0];
    if (!targetRole) {
      return res.status(404).json({ error: 'Role not found' });
    }
    if (!isSuperAdmin(req.auth) && targetRole.organization_id !== req.auth.organizationId) {
      return res.status(403).json({ error: 'Cannot edit roles outside your organization' });
    }
    if (!isSuperAdmin(req.auth) && ['business_owner', 'super_admin', 'platform_super_admin'].includes(targetRole.slug)) {
      return res.status(403).json({ error: 'Business Owners can only update subordinate role limits' });
    }

    const { approval_limit, name } = req.body;
    if (approval_limit !== undefined && (Number.isNaN(Number(approval_limit)) || Number(approval_limit) < 0)) {
      return res.status(400).json({ error: 'approval_limit must be a non-negative number' });
    }

    const { rows } = await query(
      `UPDATE roles
       SET approval_limit = COALESCE($1, approval_limit),
           name = COALESCE($2, name),
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $3
       RETURNING *`,
      [approval_limit !== undefined ? Number(approval_limit) : null, name ?? null, roleId]
    );

    await writeAuditLog(null, {
      organizationId: targetRole.organization_id,
      actorUserId: req.auth.userId,
      action: 'role.updated',
      resourceType: 'role',
      resourceId: roleId,
      beforeState: targetRole,
      afterState: rows[0],
      req,
    });

    res.json({ role: rows[0] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
