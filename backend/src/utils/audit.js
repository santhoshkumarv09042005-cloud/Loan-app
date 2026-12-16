import { query as defaultQuery } from '../db/index.js';

/**
 * Append an immutable audit log entry to `audit_logs`.
 * @param {object|null} clientOrPool - pg Pool/Client with `.query()`, or null to use default pool
 * @param {object} entry
 */
export async function writeAuditLog(clientOrPool, entry) {
  const exec = clientOrPool && typeof clientOrPool.query === 'function' ? clientOrPool : { query: defaultQuery };
  const {
    organizationId,
    actorUserId = null,
    action,
    resourceType,
    resourceId = null,
    reason = null,
    beforeState = null,
    afterState = null,
    ipAddress = null,
    userAgent = null,
    req = null,
  } = entry;

  if (!organizationId || !action || !resourceType) {
    throw new Error('writeAuditLog requires organizationId, action, and resourceType');
  }

  const resolvedIp = ipAddress || req?.ip || req?.headers?.['x-forwarded-for'] || null;
  const resolvedUa = userAgent || req?.headers?.['user-agent'] || null;

  const { rows } = await exec.query(
    `INSERT INTO audit_logs
     (organization_id, actor_user_id, action, resource_type, resource_id, reason, before_state, after_state, ip_address, user_agent)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     RETURNING *`,
    [
      organizationId,
      actorUserId,
      action,
      resourceType,
      resourceId !== null && resourceId !== undefined ? String(resourceId) : null,
      reason,
      beforeState !== null ? JSON.stringify(beforeState) : null,
      afterState !== null ? JSON.stringify(afterState) : null,
      resolvedIp,
      resolvedUa,
    ]
  );

  return rows[0];
}
