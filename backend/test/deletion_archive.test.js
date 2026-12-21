import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';

process.env.DB_MODE = 'memory';

import app from '../src/index.js';
import { resetDatabaseForTests, getPool, seedOrganizationRoles, seedDefaultLoanProducts } from '../src/db/index.js';
import { signToken } from '../src/middleware/auth.js';

let server;
let baseUrl;

async function api(path, { method = 'GET', token, body } = {}) {
  const headers = {};
  if (token) headers['Authorization'] = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : await res.text();
  return { status: res.status, data };
}

async function createOrgWithUsers(name) {
  const pool = await getPool();
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-' + Math.floor(1000 + Math.random() * 9000);
  const orgId = (
    await pool.query(
      `INSERT INTO organizations (name, slug, operating_mode) VALUES ($1, $2, 'medium') RETURNING id`,
      [name, slug]
    )
  ).rows[0].id;
  const branchId = (
    await pool.query(
      `INSERT INTO branches (organization_id, name, code) VALUES ($1, 'Main Branch', 'MAIN-01') RETURNING id`,
      [orgId]
    )
  ).rows[0].id;
  const roles = await seedOrganizationRoles(pool, orgId);
  await seedDefaultLoanProducts(pool, orgId);
  const hash = await bcrypt.hash('Password@123', 10);

  const mkUser = async (local, roleSlug) => {
    const email = `${local}.${slug}@example.in`;
    const u = (
      await pool.query(
        `INSERT INTO users (organization_id, branch_id, name, email, password_hash, role, branch_name)
         VALUES ($1, $2, $3, $4, $5, $6, 'Main Branch') RETURNING *`,
        [orgId, branchId, local, email, hash, roleSlug]
      )
    ).rows[0];
    await pool.query(
      `INSERT INTO user_roles (organization_id, user_id, role_id, branch_id) VALUES ($1, $2, $3, $4)`,
      [orgId, u.id, roles[roleSlug].id, branchId]
    );
    return { user: u, token: signToken(u), email };
  };

  const owner = await mkUser('owner', 'business_owner');
  const owner2 = await mkUser('owner2', 'business_owner');
  return { orgId, branchId, owner, owner2 };
}

async function createCustomer(org, { phone = '9876543210', name = 'Undo Customer' } = {}) {
  const res = await api('/api/customers', {
    method: 'POST',
    token: org.owner.token,
    body: { full_name: name, phone, city: 'Chennai' },
  });
  assert.equal(res.status, 201, JSON.stringify(res.data));
  return res.data;
}

async function seedCustomerDependents(org, customerId) {
  const pool = await getPool();
  const rel = (
    await pool.query(
      `INSERT INTO customer_relationships
        (organization_id, customer_id, relationship_type, full_name, phone)
       VALUES ($1, $2, 'guarantor', 'Guarantor One', '9876501111') RETURNING *`,
      [org.orgId, customerId]
    )
  ).rows[0];
  const comm = (
    await pool.query(
      `INSERT INTO communications
        (organization_id, customer_id, channel, direction, language, message_text, staff_name)
       VALUES ($1, $2, 'SMS', 'outbound', 'en', 'Reminder message', 'Owner') RETURNING *`,
      [org.orgId, customerId]
    )
  ).rows[0];
  const portal = (
    await pool.query(
      `INSERT INTO customer_portal_accounts
        (organization_id, customer_id, login_phone, password_hash, must_change_password, is_active)
       VALUES ($1, $2, '9876543210', 'hash-placeholder', TRUE, TRUE) RETURNING *`,
      [org.orgId, customerId]
    )
  ).rows[0];
  return { rel, comm, portal };
}

describe('Transactional deletion archive and single-use undo restore', () => {
  before(async () => {
    await resetDatabaseForTests();
    await new Promise((resolve) => {
      server = app.listen(0, () => {
        baseUrl = `http://127.0.0.1:${server.address().port}`;
        resolve();
      });
    });
  });

  after(async () => {
    if (server) await new Promise((resolve) => server.close(resolve));
  });

  it('archives customer dependents with a hashed token and restores exact rows once', async () => {
    const org = await createOrgWithUsers('Undo Customer Org');
    const customer = await createCustomer(org, { phone: '9876543211', name: 'Restore Me' });
    const deps = await seedCustomerDependents(org, customer.id);
    const pool = await getPool();
    const initialVerifications = (
      await pool.query(
        `SELECT * FROM customer_verifications WHERE customer_id = $1 AND organization_id = $2 ORDER BY id`,
        [customer.id, org.orgId]
      )
    ).rows;
    assert.equal(initialVerifications.length, 1);

    const reason = 'Duplicate customer entry';
    const del = await api(`/api/customers/${customer.id}`, {
      method: 'DELETE',
      token: org.owner.token,
      body: { reason },
    });
    assert.equal(del.status, 200, JSON.stringify(del.data));
    assert.equal(del.data.deleted, true);
    assert.equal(typeof del.data.undo.token, 'string');
    assert.ok(del.data.undo.token.length >= 32);
    assert.ok(new Date(del.data.undo.expiresAt).getTime() > Date.now());

    // Nothing sensitive is stored in clear text and the audit log has no token.
    const archives = (
      await pool.query(
        `SELECT * FROM deletion_archives WHERE organization_id = $1 AND resource_type = 'customer' AND resource_id = $2`,
        [org.orgId, customer.id]
      )
    ).rows;
    assert.equal(archives.length, 1);
    const expectedHash = crypto.createHash('sha256').update(del.data.undo.token).digest('hex');
    assert.equal(archives[0].token_hash, expectedHash);
    assert.notEqual(archives[0].token_hash, del.data.undo.token);
    assert.equal(archives[0].used_at, null);
    const snapshotText = JSON.stringify(archives[0].snapshot);
    assert.ok(!snapshotText.includes(del.data.undo.token));
    const auditText = JSON.stringify(
      (
        await pool.query(
          `SELECT * FROM audit_logs WHERE organization_id = $1 ORDER BY id`,
          [org.orgId]
        )
      ).rows
    );
    assert.ok(!auditText.includes(del.data.undo.token));

    // All rows are gone immediately in the same transaction.
    const countsAfterDelete = (
      await pool.query(
        `SELECT
          (SELECT COUNT(*)::int FROM customers WHERE id = $1) AS customers,
          (SELECT COUNT(*)::int FROM customer_relationships WHERE id = $2) AS relationships,
          (SELECT COUNT(*)::int FROM communications WHERE id = $3) AS communications,
          (SELECT COUNT(*)::int FROM customer_portal_accounts WHERE id = $4) AS portal,
          (SELECT COUNT(*)::int FROM customer_verifications WHERE customer_id = $1) AS verifications`,
        [customer.id, deps.rel.id, deps.comm.id, deps.portal.id]
      )
    ).rows[0];
    const countValue = (v) => Number(Array.isArray(v) ? v[0] : v);
    assert.deepEqual(
      Object.fromEntries(Object.entries(countsAfterDelete).map(([k, v]) => [k, countValue(v)])),
      { customers: 0, relationships: 0, communications: 0, portal: 0, verifications: 0 }
    );

    // Missing, invalid and cross-tenant tokens are rejected without consuming.
    const missing = await api(`/api/customers/${customer.id}/restore`, {
      method: 'POST',
      token: org.owner.token,
      body: {},
    });
    assert.equal(missing.status, 400);

    const wrong = await api(`/api/customers/${customer.id}/restore`, {
      method: 'POST',
      token: org.owner.token,
      body: { undoToken: 'not-a-real-token' },
    });
    assert.equal(wrong.status, 404);

    const otherOrg = await createOrgWithUsers('Other Undo Org');
    const crossTenant = await api(`/api/customers/${customer.id}/restore`, {
      method: 'POST',
      token: otherOrg.owner.token,
      body: { undoToken: del.data.undo.token },
    });
    assert.equal(crossTenant.status, 404);

    // A different administrator in the same org cannot use someone else's undo.
    const differentActor = await api(`/api/customers/${customer.id}/restore`, {
      method: 'POST',
      token: org.owner2.token,
      body: { undoToken: del.data.undo.token },
    });
    assert.equal(differentActor.status, 403);
    assert.equal(differentActor.data.code, 'UNDO_FORBIDDEN');

    const restored = await api(`/api/customers/${customer.id}/restore`, {
      method: 'POST',
      token: org.owner.token,
      body: { undoToken: del.data.undo.token },
    });
    assert.equal(restored.status, 200, JSON.stringify(restored.data));
    assert.equal(restored.data.restored, true);
    assert.equal(restored.data.customer.id, customer.id);
    assert.equal(restored.data.customer.customer_code, customer.customer_code);
    assert.equal(restored.data.snapshot, undefined);
    assert.equal(restored.data.customer.password_hash, undefined);

    const relAfter = (
      await pool.query(`SELECT * FROM customer_relationships WHERE id = $1`, [deps.rel.id])
    ).rows;
    const commAfter = (
      await pool.query(`SELECT * FROM communications WHERE id = $1`, [deps.comm.id])
    ).rows;
    const portalAfter = (
      await pool.query(`SELECT * FROM customer_portal_accounts WHERE id = $1`, [deps.portal.id])
    ).rows;
    const verifAfter = (
      await pool.query(
        `SELECT * FROM customer_verifications WHERE customer_id = $1 ORDER BY id`,
        [customer.id]
      )
    ).rows;
    assert.equal(relAfter.length, 1);
    assert.equal(commAfter.length, 1);
    assert.equal(portalAfter.length, 1);
    assert.deepEqual(
      verifAfter.map((v) => v.id),
      initialVerifications.map((v) => v.id)
    );

    const auditActions = (
      await pool.query(
        `SELECT action FROM audit_logs WHERE organization_id = $1 AND resource_id = $2 ORDER BY id`,
        [org.orgId, String(customer.id)]
      )
    ).rows.map((r) => r.action);
    assert.ok(auditActions.includes('customer.deleted'));
    assert.ok(auditActions.includes('customer.restored'));

    // The token is single-use even after a successful restore.
    const reused = await api(`/api/customers/${customer.id}/restore`, {
      method: 'POST',
      token: org.owner.token,
      body: { undoToken: del.data.undo.token },
    });
    assert.equal(reused.status, 409);
    assert.equal(reused.data.code, 'UNDO_USED');
  });

  it('rejects expired tokens and conflicting replacements without partial writes', async () => {
    const org = await createOrgWithUsers('Undo Conflict Org');
    const pool = await getPool();

    // Expired token.
    const expCustomer = await createCustomer(org, { phone: '9876543221', name: 'Expired Undo' });
    const expDelete = await api(`/api/customers/${expCustomer.id}`, {
      method: 'DELETE',
      token: org.owner.token,
      body: { reason: 'Expired undo setup' },
    });
    assert.equal(expDelete.status, 200);
    await pool.query(
      `UPDATE deletion_archives SET expires_at = $1 WHERE organization_id = $2 AND resource_id = $3 AND resource_type = 'customer'`,
      [new Date(Date.now() - 60_000).toISOString(), org.orgId, expCustomer.id]
    );
    const expired = await api(`/api/customers/${expCustomer.id}/restore`, {
      method: 'POST',
      token: org.owner.token,
      body: { undoToken: expDelete.data.undo.token },
    });
    assert.equal(expired.status, 410);
    assert.equal(expired.data.code, 'UNDO_EXPIRED');
    const expArchive = (
      await pool.query(
        `SELECT used_at FROM deletion_archives WHERE organization_id = $1 AND resource_id = $2 AND resource_type = 'customer'`,
        [org.orgId, expCustomer.id]
      )
    ).rows[0];
    assert.equal(expArchive.used_at, null);

    // Replacement record reusing the unique customer code blocks restore.
    const conflictCustomer = await createCustomer(org, { phone: '9876543222', name: 'Conflicting Undo' });
    const del = await api(`/api/customers/${conflictCustomer.id}`, {
      method: 'DELETE',
      token: org.owner.token,
      body: { reason: 'Conflict setup' },
    });
    assert.equal(del.status, 200);
    const replacement = (
      await pool.query(
        `INSERT INTO customers (organization_id, customer_code, full_name, phone, city)
         VALUES ($1, $2, 'Replacement Customer', '9876543299', 'Chennai') RETURNING id`,
        [org.orgId, conflictCustomer.customer_code]
      )
    ).rows[0];
    const conflict = await api(`/api/customers/${conflictCustomer.id}/restore`, {
      method: 'POST',
      token: org.owner.token,
      body: { undoToken: del.data.undo.token },
    });
    assert.equal(conflict.status, 409);
    assert.equal(conflict.data.code, 'RESTORE_CONFLICT');
    const stillDeleted = (
      await pool.query(`SELECT id FROM customers WHERE id = $1`, [conflictCustomer.id])
    ).rows;
    assert.equal(stillDeleted.length, 0);
    const archiveStillUsable = (
      await pool.query(
        `SELECT used_at FROM deletion_archives WHERE organization_id = $1 AND resource_id = $2 AND resource_type = 'customer'`,
        [org.orgId, conflictCustomer.id]
      )
    ).rows[0];
    assert.equal(archiveStillUsable.used_at, null);

    // Clear the conflict; the untouched token still restores the original row.
    await pool.query(`DELETE FROM customers WHERE id = $1`, [replacement.id]);
    const afterConflict = await api(`/api/customers/${conflictCustomer.id}/restore`, {
      method: 'POST',
      token: org.owner.token,
      body: { undoToken: del.data.undo.token },
    });
    assert.equal(afterConflict.status, 200);

    // Fail in the middle of child restoration: the parent insert must roll back.
    const atomicCustomer = await createCustomer(org, { phone: '9876543223', name: 'Atomic Rollback' });
    const deps = await seedCustomerDependents(org, atomicCustomer.id);
    const delAtomic = await api(`/api/customers/${atomicCustomer.id}`, {
      method: 'DELETE',
      token: org.owner.token,
      body: { reason: 'Atomic rollback setup' },
    });
    assert.equal(delAtomic.status, 200);
    const otherCustomer = await createCustomer(org, { phone: '9876543224', name: 'Other Customer' });
    // Reuse the deleted relationship primary key for another customer so the
    // dependent insert conflicts after the parent row has already been inserted.
    await pool.query(
      `INSERT INTO customer_relationships
        (id, organization_id, customer_id, relationship_type, full_name)
       VALUES ($1, $2, $3, 'family', 'Conflicting Relationship')`,
      [deps.rel.id, org.orgId, otherCustomer.id]
    );
    const atomicRestore = await api(`/api/customers/${atomicCustomer.id}/restore`, {
      method: 'POST',
      token: org.owner.token,
      body: { undoToken: delAtomic.data.undo.token },
    });
    assert.equal(atomicRestore.status, 409);
    assert.equal(atomicRestore.data.code, 'RESTORE_CONFLICT');
    const parentRows = (
      await pool.query(`SELECT id FROM customers WHERE id = $1`, [atomicCustomer.id])
    ).rows;
    assert.equal(parentRows.length, 0);
    const verifRows = (
      await pool.query(`SELECT id FROM customer_verifications WHERE customer_id = $1`, [atomicCustomer.id])
    ).rows;
    assert.equal(verifRows.length, 0);
  });

  it('archives and restores staff users with their role bindings', async () => {
    const org = await createOrgWithUsers('Undo Staff Org');
    const pool = await getPool();
    const created = await api('/api/users', {
      method: 'POST',
      token: org.owner.token,
      body: {
        name: 'Temporary Agent',
        email: `temp.agent.${Date.now()}@example.in`,
        password: 'Password@123',
        role_slug: 'collection_agent',
        branch_id: org.branchId,
      },
    });
    assert.equal(created.status, 201, JSON.stringify(created.data));
    const target = created.data.user;
    const originalRole = (
      await pool.query(`SELECT * FROM user_roles WHERE user_id = $1 AND organization_id = $2`, [target.id, org.orgId])
    ).rows[0];
    assert.ok(originalRole);

    const del = await api(`/api/users/${target.id}`, {
      method: 'DELETE',
      token: org.owner.token,
      body: { reason: 'Accidental staff creation' },
    });
    assert.equal(del.status, 200, JSON.stringify(del.data));
    assert.equal(del.data.deleted, true);
    assert.equal(typeof del.data.undo.token, 'string');
    const gone = (await pool.query(`SELECT id FROM users WHERE id = $1`, [target.id])).rows;
    const goneRoles = (await pool.query(`SELECT id FROM user_roles WHERE user_id = $1`, [target.id])).rows;
    assert.equal(gone.length, 0);
    assert.equal(goneRoles.length, 0);

    const restore = await api(`/api/users/${target.id}/restore`, {
      method: 'POST',
      token: org.owner.token,
      body: { undoToken: del.data.undo.token },
    });
    assert.equal(restore.status, 200, JSON.stringify(restore.data));
    assert.equal(restore.data.user.id, target.id);
    assert.equal(restore.data.user.email, target.email);
    const restoredRole = (
      await pool.query(`SELECT * FROM user_roles WHERE user_id = $1 AND organization_id = $2`, [target.id, org.orgId])
    ).rows[0];
    assert.equal(restoredRole.id, originalRole.id);
    assert.equal(restoredRole.role_id, originalRole.role_id);

    // A subsequent staff creation still succeeds after restoring an explicit id.
    const nextUser = await api('/api/users', {
      method: 'POST',
      token: org.owner.token,
      body: {
        name: 'Next Agent',
        email: `next.agent.${Date.now()}@example.in`,
        password: 'Password@123',
        role_slug: 'collection_agent',
        branch_id: org.branchId,
      },
    });
    assert.equal(nextUser.status, 201, JSON.stringify(nextUser.data));
    assert.notEqual(nextUser.data.user.id, target.id);

    // Non-admin staff cannot restore users.
    const denied = await api(`/api/users/${target.id}/restore`, {
      method: 'POST',
      token: signToken({ ...target, role: 'collection_agent' }),
      body: { undoToken: 'irrelevant' },
    });
    assert.equal(denied.status, 403);
  });
});
