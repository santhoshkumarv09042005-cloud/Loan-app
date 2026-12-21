import crypto from 'crypto';
import { getDbEngine } from '../db/index.js';
import { writeAuditLog } from './audit.js';

export const UNDO_TTL_MS = 10 * 60 * 1000;

export class RestoreError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const SNAPSHOTS = {
  customer: {
    table: 'customers',
    children: [
      ['customer_portal_accounts', 'customer_id'],
      ['customer_relationships', 'customer_id'],
      ['customer_verifications', 'customer_id'],
      ['communications', 'customer_id'],
    ],
    unique: ['customer_code'],
    childUnique: {
      customer_portal_accounts: [['customer_id'], ['organization_id', 'login_phone']],
    },
  },
  user: {
    table: 'users',
    children: [['user_roles', 'user_id']],
    unique: ['email'],
  },
};

function hashToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

function quoteIdent(name) {
  return `"${String(name).replace(/"/g, '""')}"`;
}

async function rowsFor(client, sql, params) {
  const res = await client.query(sql, params);
  return res.rows || [];
}

/** Capture and archive the exact rows in the caller's delete transaction. */
export async function archiveDeletion(client, {
  organizationId,
  actorUserId,
  resourceType,
  resourceId,
  reason,
}) {
  const config = SNAPSHOTS[resourceType];
  if (!config) throw new Error(`Unsupported archive resource: ${resourceType}`);

  await client.query('DELETE FROM deletion_archives WHERE expires_at < NOW() OR used_at IS NOT NULL');

  const snapshot = {};
  const root = await rowsFor(
    client,
    `SELECT * FROM ${quoteIdent(config.table)} WHERE id = $1 AND organization_id = $2`,
    [resourceId, organizationId]
  );
  if (root.length !== 1) throw new RestoreError(404, 'NOT_FOUND', 'Record not found');
  snapshot[config.table] = root;

  for (const [table, column] of config.children) {
    snapshot[table] = await rowsFor(
      client,
      `SELECT * FROM ${quoteIdent(table)} WHERE ${quoteIdent(column)} = $1 AND organization_id = $2`,
      [resourceId, organizationId]
    );
  }

  const token = crypto.randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + UNDO_TTL_MS);
  await client.query(
    `INSERT INTO deletion_archives
      (organization_id, resource_type, resource_id, actor_user_id, token_hash, snapshot, expires_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [
      organizationId,
      resourceType,
      resourceId,
      actorUserId || null,
      hashToken(token),
      JSON.stringify({ ...snapshot, _meta: { reason } }),
      expiresAt.toISOString(),
    ]
  );

  return { token, expiresAt: expiresAt.toISOString() };
}

async function syncSequence(client, table) {
  if (getDbEngine() !== 'postgres') return;
  await client.query(
    `SELECT setval(pg_get_serial_sequence($1, 'id'),
      GREATEST((SELECT COALESCE(MAX(id), 1) FROM ${quoteIdent(table)}), 1), true)`,
    [table]
  );
}

/**
 * Restore a deleted record from its snapshot. All validation and writes happen
 * in one transaction. The caller owns BEGIN/COMMIT so the transaction can also
 * contain the audit log write.
 */
export async function restoreDeletion(client, {
  organizationId,
  actorUserId,
  resourceType,
  resourceId,
  token,
  req,
}) {
  const config = SNAPSHOTS[resourceType];
  if (!config) throw new RestoreError(400, 'UNSUPPORTED_RESTORE', 'This record cannot be restored');
  if (!token || typeof token !== 'string') {
    throw new RestoreError(400, 'UNDO_TOKEN_REQUIRED', 'An undo token is required');
  }

  const lock = getDbEngine() === 'postgres' ? ' FOR UPDATE' : '';
  const archives = await rowsFor(
    client,
    `SELECT * FROM deletion_archives
     WHERE token_hash = $1 AND organization_id = $2 AND resource_type = $3 AND resource_id = $4${lock}`,
    [hashToken(token), organizationId, resourceType, resourceId]
  );
  const archive = archives[0];
  if (!archive) throw new RestoreError(404, 'UNDO_NOT_FOUND', 'This undo action is no longer available');
  if (archive.used_at) throw new RestoreError(409, 'UNDO_USED', 'This deletion has already been undone');
  if (archive.actor_user_id != null && Number(archive.actor_user_id) !== Number(actorUserId)) {
    throw new RestoreError(403, 'UNDO_FORBIDDEN', 'This undo belongs to a different user');
  }
  if (new Date(archive.expires_at).getTime() <= Date.now()) {
    throw new RestoreError(410, 'UNDO_EXPIRED', 'The undo window has expired');
  }

  const snapshot = typeof archive.snapshot === 'string' ? JSON.parse(archive.snapshot) : archive.snapshot;
  const rootRows = snapshot[config.table] || [];
  const root = rootRows[0];
  if (!root) throw new RestoreError(409, 'SNAPSHOT_INVALID', 'The deletion snapshot is incomplete');

  const existing = await rowsFor(
    client,
    `SELECT id FROM ${quoteIdent(config.table)} WHERE id = $1 OR organization_id = $2 AND id = $1`,
    [root.id, organizationId]
  );
  if (existing.length > 0) {
    throw new RestoreError(409, 'RESTORE_CONFLICT', 'This record already exists again');
  }

  for (const column of config.unique) {
    if (root[column] == null) continue;
    const conflict = await rowsFor(
      client,
      `SELECT id FROM ${quoteIdent(config.table)} WHERE ${quoteIdent(column)} = $1 LIMIT 1`,
      [root[column]]
    );
    if (conflict.length > 0) {
      throw new RestoreError(
        409,
        'RESTORE_CONFLICT',
        'A newer record now uses the same unique identifier. Undo cannot overwrite it.'
      );
    }
  }

  // Preflight dependent primary keys and unique keys before writing anything.
  // This gives deterministic 409 responses and avoids leaving partial writes
  // even on engines where a transaction rollback is unavailable.
  const childTables = config.children.map(([table]) => table);
  for (const table of childTables) {
    const rows = snapshot[table] || [];
    for (const row of rows) {
      if (row.id != null) {
        const pkConflict = await rowsFor(
          client,
          `SELECT id FROM ${quoteIdent(table)} WHERE id = $1 LIMIT 1`,
          [row.id]
        );
        if (pkConflict.length > 0) {
          throw new RestoreError(
            409,
            'RESTORE_CONFLICT',
            'A related record changed after deletion. The record cannot be restored safely.'
          );
        }
      }
      for (const columns of config.childUnique?.[table] || []) {
        if (columns.some((column) => row[column] == null)) continue;
        const where = columns.map((column, i) => `${quoteIdent(column)} = $${i + 1}`).join(' AND ');
        const uniqueConflict = await rowsFor(
          client,
          `SELECT id FROM ${quoteIdent(table)} WHERE ${where} LIMIT 1`,
          columns.map((column) => row[column])
        );
        if (uniqueConflict.length > 0) {
          throw new RestoreError(
            409,
            'RESTORE_CONFLICT',
            'Related data changed after deletion. The record cannot be restored safely.'
          );
        }
      }
    }
  }

  // Restore parent first, then dependent rows. Explicit original IDs preserve
  // relationship integrity; a missing referenced parent fails the transaction.
  try {
    const tables = [config.table, ...config.children.map(([table]) => table)];
    for (const table of tables) {
      const rows = snapshot[table] || [];
      for (const row of rows) {
        const columns = Object.keys(row).filter((key) => row[key] !== undefined);
        const values = columns.map((key) => {
          const value = row[key];
          if (value && typeof value === 'object' && !Array.isArray(value)) return JSON.stringify(value);
          return value;
        });
        const placeholders = columns.map((_, i) => `$${i + 1}`).join(', ');
        await client.query(
          `INSERT INTO ${quoteIdent(table)} (${columns.map(quoteIdent).join(', ')})
           VALUES (${placeholders})`,
          values
        );
      }
    }
  } catch (err) {
    if (err?.code === '23503' || err?.code === '23505') {
      throw new RestoreError(
        409,
        err.code === '23503' ? 'RESTORE_DEPENDENCY_MISSING' : 'RESTORE_CONFLICT',
        'Related data changed after deletion. The record cannot be restored safely.'
      );
    }
    throw err;
  }

  await client.query('UPDATE deletion_archives SET used_at = NOW() WHERE id = $1', [archive.id]);
  for (const table of [config.table, ...config.children.map(([t]) => t)]) {
    await syncSequence(client, table);
  }

  await writeAuditLog(client, {
    organizationId,
    actorUserId,
    action: resourceType === 'customer' ? 'customer.restored' : 'user.restored',
    resourceType,
    resourceId,
    reason: snapshot._meta?.reason || 'Undo deletion',
    beforeState: null,
    afterState: { restored: true },
    req,
  });

  return root;
}
