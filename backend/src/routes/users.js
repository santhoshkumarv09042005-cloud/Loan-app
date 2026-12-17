import express from 'express';
import bcrypt from 'bcryptjs';
import { query } from '../db/index.js';
import { authenticateToken } from '../middleware/auth.js';
import { requirePermission } from '../middleware/authz.js';
import { writeAuditLog } from '../utils/audit.js';

const router = express.Router();

const ALLOWED_STAFF_ROLES = ['branch_manager', 'loan_officer', 'collection_agent', 'auditor'];
const SUPER_ADMIN_ROLES = ['platform_super_admin', 'super_admin'];

function isSuperAdmin(auth) {
  return SUPER_ADMIN_ROLES.includes(auth?.user?.role) || SUPER_ADMIN_ROLES.includes(auth?.roleSlug);
}

router.get('/', authenticateToken, requirePermission('employees', 'view'), async (req, res) => {
  try {
    const orgId = req.auth.organizationId;
    const [usersRes, rolesRes, branchesRes] = await Promise.all([
      query(
        `SELECT u.id, u.name, u.email, u.role, u.branch_id, u.branch_name, u.created_at,
                r.slug AS role_slug, r.name AS role_name, r.record_scope
         FROM users u
         LEFT JOIN user_roles ur ON ur.user_id = u.id AND ur.organization_id = u.organization_id
         LEFT JOIN roles r ON r.id = ur.role_id AND r.organization_id = u.organization_id
         WHERE u.organization_id = $1
         ORDER BY u.id DESC`,
        [orgId]
      ),
      query(
        `SELECT id, name, slug, record_scope, approval_limit
         FROM roles
         WHERE organization_id = $1
         ORDER BY id ASC`,
        [orgId]
      ),
      query(
        `SELECT id, name, code, is_active
         FROM branches
         WHERE organization_id = $1 AND is_active = TRUE
         ORDER BY id ASC`,
        [orgId]
      ),
    ]);

    const assignableRoles = isSuperAdmin(req.auth)
      ? rolesRes.rows
      : rolesRes.rows.filter((r) => ALLOWED_STAFF_ROLES.includes(r.slug));

    res.json({
      users: usersRes.rows,
      roles: assignableRoles,
      branches: branchesRes.rows,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', authenticateToken, requirePermission('employees', 'create'), async (req, res) => {
  try {
    const {
      name,
      email,
      password,
      role_slug = 'collection_agent',
      branch_id,
      organization_id,
    } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ error: 'Name, email, and initial password are required' });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ error: 'Initial password must be at least 6 characters' });
    }

    const superAdmin = isSuperAdmin(req.auth);
    if (!superAdmin && !ALLOWED_STAFF_ROLES.includes(role_slug)) {
      return res.status(403).json({
        error: 'Forbidden: Business Owners can only provision branch_manager, loan_officer, collection_agent, or auditor roles',
      });
    }

    const targetOrgId = superAdmin && organization_id ? Number(organization_id) : req.auth.organizationId;

    const existing = await query('SELECT id FROM users WHERE email = $1', [email.trim().toLowerCase()]);
    if (existing.rows.length > 0) {
      return res.status(409).json({ error: 'Email already registered' });
    }

    const roleRes = await query(
      `SELECT id, name, slug, record_scope
       FROM roles
       WHERE organization_id = $1 AND slug = $2
       LIMIT 1`,
      [targetOrgId, role_slug]
    );
    const targetRole = roleRes.rows[0];
    if (!targetRole) {
      return res.status(400).json({ error: `Role '${role_slug}' not found in organization` });
    }

    let resolvedBranchId = branch_id ? Number(branch_id) : req.auth.branchId;
    let resolvedBranchName = req.auth.user.branch_name || 'Main Branch';

    if (resolvedBranchId) {
      const branchRes = await query(
        `SELECT id, name FROM branches WHERE id = $1 AND organization_id = $2 LIMIT 1`,
        [resolvedBranchId, targetOrgId]
      );
      if (!branchRes.rows[0]) {
        return res.status(400).json({ error: 'Selected branch does not belong to target organization' });
      }
      resolvedBranchName = branchRes.rows[0].name;
    } else {
      const fallbackBranch = await query(
        `SELECT id, name FROM branches WHERE organization_id = $1 ORDER BY id ASC LIMIT 1`,
        [targetOrgId]
      );
      if (fallbackBranch.rows[0]) {
        resolvedBranchId = fallbackBranch.rows[0].id;
        resolvedBranchName = fallbackBranch.rows[0].name;
      }
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const normalizedEmail = email.trim().toLowerCase();

    const userRes = await query(
      `INSERT INTO users (organization_id, branch_id, name, email, password_hash, role, branch_name, preferred_lang)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'en')
       RETURNING id, organization_id, branch_id, name, email, role, branch_name, preferred_lang, created_at`,
      [targetOrgId, resolvedBranchId, name.trim(), normalizedEmail, passwordHash, targetRole.slug, resolvedBranchName]
    );
    const createdUser = userRes.rows[0];

    await query(
      `INSERT INTO user_roles (organization_id, user_id, role_id, branch_id)
       VALUES ($1, $2, $3, $4)`,
      [targetOrgId, createdUser.id, targetRole.id, resolvedBranchId]
    );

    await writeAuditLog(null, {
      organizationId: targetOrgId,
      actorUserId: req.auth.userId,
      action: 'user.provisioned',
      resourceType: 'user',
      resourceId: createdUser.id,
      reason: `Provisioned ${targetRole.slug} account`,
      afterState: {
        id: createdUser.id,
        email: createdUser.email,
        role: targetRole.slug,
        branch_id: resolvedBranchId,
        record_scope: targetRole.record_scope,
      },
      req,
    });

    res.status(201).json({
      user: createdUser,
      credentials: {
        email: normalizedEmail,
        initial_password: password,
        role: targetRole.slug,
        branch: resolvedBranchName,
      },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
