import { query } from '../db/index.js';

const SCOPE_RANK = {
  own: 1,
  assigned: 2,
  branch: 3,
  region: 4,
  org: 5,
};

/**
 * Load authenticated user's tenant, active (non-expired) roles, record scope,
 * approval limit, and permission set from the database.
 */
export async function loadAuthContext(userId) {
  const userRes = await query(
    `SELECT id, organization_id, branch_id, region_name, name, email, role, branch_name, preferred_lang, is_active
     FROM users
     WHERE id = $1`,
    [userId]
  );
  const user = userRes.rows[0];
  if (!user) return null;
  if (user.is_active === false) {
    return { deactivated: true, userId: user.id };
  }

  // Load active (non-expired) role assignments for this user within their organization
  const rolesRes = await query(
    `SELECT ur.role_id, ur.branch_id AS assignment_branch_id, ur.expires_at,
            r.slug, r.name AS role_name, r.record_scope, r.approval_limit
     FROM user_roles ur
     JOIN roles r ON r.id = ur.role_id AND r.organization_id = ur.organization_id
     WHERE ur.user_id = $1
       AND ur.organization_id = $2
       AND (ur.expires_at IS NULL OR ur.expires_at > CURRENT_TIMESTAMP)`,
    [user.id, user.organization_id]
  );

  const activeRoles = rolesRes.rows;
  let primaryRole = null;
  let recordScope = 'own'; // Strictest default
  let approvalLimit = 0;

  for (const r of activeRoles) {
    if (!primaryRole || (SCOPE_RANK[r.record_scope] || 0) > (SCOPE_RANK[primaryRole.record_scope] || 0)) {
      primaryRole = r;
    }
    if ((SCOPE_RANK[r.record_scope] || 0) > (SCOPE_RANK[recordScope] || 0)) {
      recordScope = r.record_scope;
    }
    const lim = Number(r.approval_limit || 0);
    if (lim > approvalLimit) approvalLimit = lim;
  }

  const permissionSet = new Set();
  if (activeRoles.length > 0) {
    const roleIds = activeRoles.map((r) => r.role_id);
    const placeholders = roleIds.map((_, idx) => `$${idx + 1}`).join(',');
    const permRes = await query(
      `SELECT DISTINCT p.module, p.action
       FROM role_permissions rp
       JOIN permissions p ON p.id = rp.permission_id
       WHERE rp.role_id IN (${placeholders})`,
      roleIds
    );
    for (const p of permRes.rows) {
      permissionSet.add(`${p.module}:${p.action}`);
    }
  }

  return {
    userId: user.id,
    organizationId: user.organization_id,
    branchId: primaryRole?.assignment_branch_id ?? user.branch_id ?? null,
    regionName: user.region_name ?? null,
    roleId: primaryRole?.role_id ?? null,
    roleSlug: primaryRole?.slug ?? null,
    recordScope,
    approvalLimit,
    permissions: permissionSet,
    permissionList: Array.from(permissionSet).sort(),
    user,
  };
}

/**
 * Deny-by-default RBAC middleware.
 */
export function requirePermission(module, action) {
  const key = `${module}:${action}`;
  return (req, res, next) => {
    if (!req.auth || !req.auth.organizationId) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    if (
      req.auth.isSuperAdmin ||
      ['platform_super_admin', 'super_admin'].includes(req.auth.user?.role) ||
      ['platform_super_admin', 'super_admin'].includes(req.auth.roleSlug)
    ) {
      return next();
    }
    if (!req.auth.permissions || !req.auth.permissions.has(key)) {
      return res.status(403).json({
        error: `Forbidden: missing permission ${key}`,
      });
    }
    next();
  };
}

/**
 * Build parameterized SQL WHERE clause enforcing tenant isolation (`organization_id`)
 * and record scope (`own`, `assigned`, `branch`, `region`, `org`).
 */
export function buildScopeFilter({
  auth,
  alias = '',
  userColumn = 'created_by',
  assigneeColumn = 'assigned_to',
  branchColumn = 'branch_id',
  regionColumn = null,
  startIndex = 1,
}) {
  if (!auth || !auth.organizationId) {
    throw new Error('buildScopeFilter requires authenticated auth context with organizationId');
  }

  const prefix = alias ? `${alias}.` : '';
  const params = [auth.organizationId];
  let idx = startIndex;
  const clauses = [`${prefix}organization_id = $${idx}`];
  idx += 1;

  const scope = auth.recordScope || 'own';

  if (scope === 'org') {
    // Organization-wide visibility within tenant
  } else if (scope === 'region') {
    if (regionColumn && auth.regionName) {
      clauses.push(`${prefix}${regionColumn} = $${idx}`);
      params.push(auth.regionName);
      idx += 1;
    } else if (branchColumn && auth.branchId) {
      clauses.push(`${prefix}${branchColumn} = $${idx}`);
      params.push(auth.branchId);
      idx += 1;
    } else if (userColumn) {
      clauses.push(`${prefix}${userColumn} = $${idx}`);
      params.push(auth.userId);
      idx += 1;
    }
  } else if (scope === 'branch') {
    if (branchColumn && auth.branchId) {
      clauses.push(`${prefix}${branchColumn} = $${idx}`);
      params.push(auth.branchId);
      idx += 1;
    } else if (assigneeColumn && userColumn) {
      clauses.push(`(${prefix}${assigneeColumn} = $${idx} OR ${prefix}${userColumn} = $${idx})`);
      params.push(auth.userId);
      idx += 1;
    } else if (userColumn) {
      clauses.push(`${prefix}${userColumn} = $${idx}`);
      params.push(auth.userId);
      idx += 1;
    }
  } else if (scope === 'assigned') {
    if (assigneeColumn && userColumn) {
      clauses.push(`(${prefix}${assigneeColumn} = $${idx} OR ${prefix}${userColumn} = $${idx})`);
      params.push(auth.userId);
      idx += 1;
    } else if (assigneeColumn) {
      clauses.push(`${prefix}${assigneeColumn} = $${idx}`);
      params.push(auth.userId);
      idx += 1;
    } else if (userColumn) {
      clauses.push(`${prefix}${userColumn} = $${idx}`);
      params.push(auth.userId);
      idx += 1;
    }
  } else {
    // 'own' or any unrecognized scope -> strictest isolation
    const col = userColumn || assigneeColumn;
    if (!col) {
      throw new Error('buildScopeFilter requires userColumn or assigneeColumn for own scope');
    }
    clauses.push(`${prefix}${col} = $${idx}`);
    params.push(auth.userId);
    idx += 1;
  }

  return {
    clause: clauses.join(' AND '),
    params,
    nextIndex: idx,
  };
}
