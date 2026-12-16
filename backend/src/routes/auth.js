import express from 'express';
import bcrypt from 'bcryptjs';
import { query, getPool, getDbEngine, seedOrganizationRoles } from '../db/index.js';
import { authenticateToken, signToken } from '../middleware/auth.js';
import { writeAuditLog } from '../utils/audit.js';

const router = express.Router();

router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const { rows } = await query('SELECT * FROM users WHERE email = $1', [email]);
    const user = rows[0];
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }
    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }
    const token = signToken(user);

    await writeAuditLog(null, {
      organizationId: user.organization_id,
      actorUserId: user.id,
      action: 'auth.login',
      resourceType: 'user',
      resourceId: user.id,
      afterState: { email: user.email },
      req,
    });

    res.json({
      token,
      user: {
        id: user.id,
        organization_id: user.organization_id,
        branch_id: user.branch_id,
        name: user.name,
        email: user.email,
        role: user.role,
        branch_name: user.branch_name,
        preferred_lang: user.preferred_lang,
      },
      dbEngine: getDbEngine(),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/register', async (req, res) => {
  try {
    const {
      name,
      email,
      password,
      business_name,
      branch_name = 'Main Branch',
      operating_mode = 'small',
    } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ error: 'Name, email, and password are required' });
    }
    const existing = await query('SELECT id FROM users WHERE email = $1', [email]);
    if (existing.rows.length > 0) {
      return res.status(409).json({ error: 'Email already registered' });
    }

    const pool = await getPool();
    const orgName = (business_name || `${name} Lending`).trim();
    const slug =
      orgName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') +
      '-' +
      Math.floor(1000 + Math.random() * 9000);
    const validMode = ['solo', 'small', 'medium', 'enterprise'].includes(operating_mode)
      ? operating_mode
      : 'small';

    const orgRes = await pool.query(
      `INSERT INTO organizations (name, slug, operating_mode)
       VALUES ($1, $2, $3) RETURNING id`,
      [orgName, slug, validMode]
    );
    const orgId = orgRes.rows[0].id;

    const branchRes = await pool.query(
      `INSERT INTO branches (organization_id, name, code, is_active)
       VALUES ($1, $2, 'MAIN-01', TRUE) RETURNING id`,
      [orgId, branch_name]
    );
    const branchId = branchRes.rows[0].id;

    const roles = await seedOrganizationRoles(pool, orgId);
    const hash = await bcrypt.hash(password, 10);

    const userRes = await pool.query(
      `INSERT INTO users (organization_id, branch_id, name, email, password_hash, role, branch_name)
       VALUES ($1, $2, $3, $4, $5, 'business_owner', $6)
       RETURNING id, organization_id, branch_id, name, email, role, branch_name, preferred_lang`,
      [orgId, branchId, name, email, hash, branch_name]
    );
    const user = userRes.rows[0];

    await pool.query(
      `INSERT INTO user_roles (organization_id, user_id, role_id, branch_id)
       VALUES ($1, $2, $3, $4)`,
      [orgId, user.id, roles.business_owner.id, branchId]
    );

    await writeAuditLog(pool, {
      organizationId: orgId,
      actorUserId: user.id,
      action: 'auth.register',
      resourceType: 'organization',
      resourceId: orgId,
      afterState: { orgName, email, operating_mode: validMode },
      req,
    });

    res.status(201).json({ token: signToken(user), user });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/me', authenticateToken, async (req, res) => {
  try {
    res.json({
      user: {
        id: req.auth.userId,
        organization_id: req.auth.organizationId,
        branch_id: req.auth.branchId,
        name: req.auth.user.name,
        email: req.auth.user.email,
        role: req.auth.roleSlug || req.auth.user.role,
        branch_name: req.auth.user.branch_name,
        preferred_lang: req.auth.user.preferred_lang,
      },
      record_scope: req.auth.recordScope,
      approval_limit: req.auth.approvalLimit,
      permissions: req.auth.permissionList,
      dbEngine: getDbEngine(),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
