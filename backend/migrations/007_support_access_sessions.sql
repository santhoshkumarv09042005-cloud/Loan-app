-- PRD Section 3.1 & 21: Explicitly authorized, time-bound, scoped, logged, and revocable Super Admin support access
CREATE TABLE IF NOT EXISTS support_access_sessions (
  id SERIAL PRIMARY KEY,
  super_admin_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  organization_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  reason TEXT NOT NULL,
  scope VARCHAR(24) NOT NULL CHECK (scope IN ('read_only', 'full_support')),
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_support_access_lookup
  ON support_access_sessions (super_admin_id, organization_id, expires_at);
