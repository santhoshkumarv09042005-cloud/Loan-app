CREATE TABLE IF NOT EXISTS deletion_archives (
  id SERIAL PRIMARY KEY,
  organization_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  resource_type VARCHAR(32) NOT NULL,
  resource_id INTEGER NOT NULL,
  actor_user_id INTEGER,
  token_hash VARCHAR(128) NOT NULL UNIQUE,
  snapshot JSONB NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_deletion_archives_lookup
  ON deletion_archives (token_hash, organization_id, resource_type, resource_id);
CREATE INDEX IF NOT EXISTS idx_deletion_archives_expiry
  ON deletion_archives (expires_at);
