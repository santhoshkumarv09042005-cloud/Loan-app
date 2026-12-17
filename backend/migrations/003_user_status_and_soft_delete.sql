-- Phase 2+: Safe user deactivation & soft delete support
ALTER TABLE users ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;
