import { query as defaultQuery } from '../db/index.js';

const IGNORED_DIFF_KEYS = new Set(['updated_at', 'created_at', 'password_hash', 'password_reset']);

function sanitizeState(state) {
  if (!state || typeof state !== 'object') return state;
  const copy = { ...state };
  delete copy.password_hash;
  return copy;
}

function valuesEqual(a, b) {
  if (a === b) return true;
  if (a == null && b == null) return true;
  if (a == null || b == null) return false;
  if (typeof a === 'number' || typeof b === 'number') {
    const na = Number(a);
    const nb = Number(b);
    if (!Number.isNaN(na) && !Number.isNaN(nb)) return na === nb;
  }
  if (typeof a === 'object' || typeof b === 'object') {
    return JSON.stringify(a) === JSON.stringify(b);
  }
  return String(a) === String(b);
}

/**
 * Compute field-level `{ fieldName: { before, after } }` diffs, skipping unchanged fields.
 */
export function computeFieldDiffs(beforeState, afterState) {
  if (!beforeState || !afterState || typeof beforeState !== 'object' || typeof afterState !== 'object') {
    return null;
  }
  const diffs = {};
  const keys = new Set([...Object.keys(beforeState), ...Object.keys(afterState)]);
  for (const key of keys) {
    if (IGNORED_DIFF_KEYS.has(key)) continue;
    const oldVal = beforeState[key] ?? null;
    const newVal = afterState[key] ?? null;
    if (!valuesEqual(oldVal, newVal)) {
      diffs[key] = { before: oldVal, after: newVal };
    }
  }
  if (afterState.password_reset === true) {
    diffs.password = { changed: true };
  }
  return Object.keys(diffs).length > 0 ? diffs : null;
}

export function validateAuditReason(reason) {
  if (typeof reason !== 'string') return null;
  const trimmed = reason.trim();
  return trimmed.length >= 5 ? trimmed : null;
}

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
    changes = null,
    metadata = null,
    ipAddress = null,
    userAgent = null,
    req = null,
  } = entry;

  if (!organizationId || !action || !resourceType) {
    throw new Error('writeAuditLog requires organizationId, action, and resourceType');
  }

  const cleanBefore = sanitizeState(beforeState);
  const cleanAfter = sanitizeState(afterState);
  const resolvedChanges = changes || (cleanBefore && cleanAfter ? computeFieldDiffs(cleanBefore, cleanAfter) : null);
  const actorRole =
    entry.actorRole ||
    (req?.auth?.isSuperAdmin || ['platform_super_admin', 'super_admin'].includes(req?.auth?.user?.role)
      ? 'super_admin'
      : req?.auth?.roleSlug || req?.auth?.user?.role || null);
  const supportSessionId = entry.supportSessionId || req?.auth?.supportSessionId || null;
  const resolvedMetadata =
    metadata || resolvedChanges || actorRole || supportSessionId
      ? {
          ...(metadata || {}),
          ...(resolvedChanges ? { changes: resolvedChanges } : {}),
          ...(actorRole ? { actor_role: actorRole } : {}),
          ...(supportSessionId ? { support_session_id: supportSessionId } : {}),
        }
      : null;

  const resolvedIp = ipAddress || req?.ip || req?.headers?.['x-forwarded-for'] || null;
  const resolvedUa = userAgent || req?.headers?.['user-agent'] || null;

  const { rows } = await exec.query(
    `INSERT INTO audit_logs
     (organization_id, actor_user_id, action, resource_type, resource_id, reason, before_state, after_state, metadata, ip_address, user_agent)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
     RETURNING *`,
    [
      organizationId,
      actorUserId,
      action,
      resourceType,
      resourceId !== null && resourceId !== undefined ? String(resourceId) : null,
      reason,
      cleanBefore !== null ? JSON.stringify(cleanBefore) : null,
      cleanAfter !== null ? JSON.stringify(cleanAfter) : null,
      resolvedMetadata !== null ? JSON.stringify(resolvedMetadata) : null,
      resolvedIp,
      resolvedUa,
    ]
  );

  return rows[0];
}
