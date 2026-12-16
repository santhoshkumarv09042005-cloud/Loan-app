-- Phase 1: Secure Adaptive Foundation Migration
-- Multi-tenant isolation, RBAC with record scope & approval limits,
-- operating modes & module config, and append-only audit logging.

-- 1. Organizations
CREATE TABLE IF NOT EXISTS organizations (
  id SERIAL PRIMARY KEY,
  name VARCHAR(160) NOT NULL,
  slug VARCHAR(100) UNIQUE NOT NULL,
  operating_mode VARCHAR(24) NOT NULL DEFAULT 'small'
    CHECK (operating_mode IN ('solo', 'small', 'medium', 'enterprise')),
  enabled_modules JSONB NOT NULL DEFAULT '["dashboard","customers","loans","payments","communications","reports","calculator"]'::jsonb,
  currency VARCHAR(12) NOT NULL DEFAULT 'INR',
  locale VARCHAR(16) NOT NULL DEFAULT 'en',
  settings JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 2. Branches
CREATE TABLE IF NOT EXISTS branches (
  id SERIAL PRIMARY KEY,
  organization_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name VARCHAR(120) NOT NULL,
  code VARCHAR(40) NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (organization_id, code)
);

-- 3. Roles
CREATE TABLE IF NOT EXISTS roles (
  id SERIAL PRIMARY KEY,
  organization_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name VARCHAR(100) NOT NULL,
  slug VARCHAR(64) NOT NULL,
  record_scope VARCHAR(24) NOT NULL DEFAULT 'own'
    CHECK (record_scope IN ('own', 'assigned', 'branch', 'region', 'org')),
  approval_limit NUMERIC(14, 2) NOT NULL DEFAULT 0,
  is_system BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (organization_id, slug)
);

-- 4. Permissions & Role Permissions
CREATE TABLE IF NOT EXISTS permissions (
  id SERIAL PRIMARY KEY,
  module VARCHAR(64) NOT NULL,
  action VARCHAR(64) NOT NULL,
  description TEXT,
  UNIQUE (module, action)
);

CREATE TABLE IF NOT EXISTS role_permissions (
  role_id INTEGER NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  permission_id INTEGER NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
  field_restrictions JSONB NOT NULL DEFAULT '{}'::jsonb,
  PRIMARY KEY (role_id, permission_id)
);

-- 5. User Roles
CREATE TABLE IF NOT EXISTS user_roles (
  id SERIAL PRIMARY KEY,
  organization_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role_id INTEGER NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  branch_id INTEGER REFERENCES branches(id) ON DELETE SET NULL,
  expires_at TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (organization_id, user_id, role_id)
);

-- 6. Append-only Audit Logs
CREATE TABLE IF NOT EXISTS audit_logs (
  id SERIAL PRIMARY KEY,
  organization_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  actor_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  action VARCHAR(80) NOT NULL,
  resource_type VARCHAR(80) NOT NULL,
  resource_id VARCHAR(80),
  reason TEXT,
  before_state JSONB,
  after_state JSONB,
  ip_address VARCHAR(64),
  user_agent TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 7. Add organization_id, branch_id, assigned_to, created_by to existing core tables
ALTER TABLE users ADD COLUMN IF NOT EXISTS organization_id INTEGER REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS branch_id INTEGER REFERENCES branches(id) ON DELETE SET NULL;
ALTER TABLE users ADD COLUMN IF NOT EXISTS region_name VARCHAR(120);

ALTER TABLE customers ADD COLUMN IF NOT EXISTS organization_id INTEGER REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE customers ADD COLUMN IF NOT EXISTS branch_id INTEGER REFERENCES branches(id) ON DELETE SET NULL;
ALTER TABLE customers ADD COLUMN IF NOT EXISTS assigned_to INTEGER REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE customers ADD COLUMN IF NOT EXISTS created_by INTEGER REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE loans ADD COLUMN IF NOT EXISTS organization_id INTEGER REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE loans ADD COLUMN IF NOT EXISTS branch_id INTEGER REFERENCES branches(id) ON DELETE SET NULL;
ALTER TABLE loans ADD COLUMN IF NOT EXISTS assigned_to INTEGER REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE repayment_schedule ADD COLUMN IF NOT EXISTS organization_id INTEGER REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE payments ADD COLUMN IF NOT EXISTS organization_id INTEGER REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS branch_id INTEGER REFERENCES branches(id) ON DELETE SET NULL;

ALTER TABLE communications ADD COLUMN IF NOT EXISTS organization_id INTEGER REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE communications ADD COLUMN IF NOT EXISTS created_by INTEGER REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE promise_to_pay ADD COLUMN IF NOT EXISTS organization_id INTEGER REFERENCES organizations(id) ON DELETE CASCADE;
ALTER TABLE promise_to_pay ADD COLUMN IF NOT EXISTS assigned_to INTEGER REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE promise_to_pay ADD COLUMN IF NOT EXISTS created_by INTEGER REFERENCES users(id) ON DELETE SET NULL;

-- 8. Seed default permissions catalog
INSERT INTO permissions (module, action, description) VALUES
  ('dashboard', 'view', 'View business health dashboard'),
  ('customers', 'view', 'View customer profiles and lists'),
  ('customers', 'create', 'Create new customer records'),
  ('customers', 'edit', 'Update customer details and KYC'),
  ('loans', 'view', 'View loans and repayment schedules'),
  ('loans', 'create', 'Create and disburse new loans'),
  ('loans', 'approve', 'Approve loans within approval limit'),
  ('payments', 'view', 'View payment history and receipts'),
  ('payments', 'create', 'Record loan repayments'),
  ('communications', 'view', 'View communications and promises to pay'),
  ('communications', 'create', 'Send reminders and log communications'),
  ('communications', 'edit', 'Update promise to pay statuses'),
  ('reports', 'view', 'View portfolio and financial reports'),
  ('reports', 'export', 'Export portfolio data to CSV/PDF/Excel'),
  ('settings', 'view', 'View organization settings and operating mode'),
  ('settings', 'configure', 'Modify operating mode, modules, and roles'),
  ('audit', 'view', 'View organization audit logs')
ON CONFLICT (module, action) DO NOTHING;

-- 9. Backfill existing seed/dev rows into a default organization and branch if any exist without organization_id
INSERT INTO organizations (name, slug, operating_mode, enabled_modules, currency, locale)
VALUES (
  'FinancePro Demo Lending',
  'financepro-demo',
  'small',
  '["dashboard","customers","loans","payments","communications","reports","calculator","settings"]'::jsonb,
  'INR',
  'en'
)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO branches (organization_id, name, code, is_active)
SELECT id, 'Chennai Main Branch', 'CHN-01', TRUE
FROM organizations
WHERE slug = 'financepro-demo'
ON CONFLICT (organization_id, code) DO NOTHING;

UPDATE users
SET organization_id = (SELECT id FROM organizations WHERE slug = 'financepro-demo' LIMIT 1),
    branch_id = COALESCE(branch_id, (SELECT b.id FROM branches b JOIN organizations o ON o.id = b.organization_id WHERE o.slug = 'financepro-demo' AND b.code = 'CHN-01' LIMIT 1))
WHERE organization_id IS NULL;

UPDATE customers
SET organization_id = (SELECT id FROM organizations WHERE slug = 'financepro-demo' LIMIT 1),
    branch_id = COALESCE(branch_id, (SELECT b.id FROM branches b JOIN organizations o ON o.id = b.organization_id WHERE o.slug = 'financepro-demo' AND b.code = 'CHN-01' LIMIT 1)),
    created_by = COALESCE(created_by, (SELECT id FROM users ORDER BY id ASC LIMIT 1)),
    assigned_to = COALESCE(assigned_to, (SELECT id FROM users ORDER BY id ASC LIMIT 1))
WHERE organization_id IS NULL;

UPDATE loans
SET organization_id = c.organization_id,
    branch_id = COALESCE(loans.branch_id, c.branch_id),
    created_by = COALESCE(loans.created_by, c.created_by),
    assigned_to = COALESCE(loans.assigned_to, loans.created_by, c.assigned_to)
FROM customers c
WHERE c.id = loans.customer_id AND loans.organization_id IS NULL;

UPDATE loans
SET organization_id = (SELECT id FROM organizations WHERE slug = 'financepro-demo' LIMIT 1),
    branch_id = COALESCE(branch_id, (SELECT b.id FROM branches b JOIN organizations o ON o.id = b.organization_id WHERE o.slug = 'financepro-demo' AND b.code = 'CHN-01' LIMIT 1)),
    created_by = COALESCE(created_by, (SELECT id FROM users ORDER BY id ASC LIMIT 1)),
    assigned_to = COALESCE(assigned_to, created_by, (SELECT id FROM users ORDER BY id ASC LIMIT 1))
WHERE organization_id IS NULL;

UPDATE repayment_schedule
SET organization_id = l.organization_id
FROM loans l
WHERE l.id = repayment_schedule.loan_id AND repayment_schedule.organization_id IS NULL;

UPDATE repayment_schedule
SET organization_id = (SELECT id FROM organizations WHERE slug = 'financepro-demo' LIMIT 1)
WHERE organization_id IS NULL;

UPDATE payments
SET organization_id = l.organization_id,
    branch_id = COALESCE(payments.branch_id, l.branch_id)
FROM loans l
WHERE l.id = payments.loan_id AND payments.organization_id IS NULL;

UPDATE payments
SET organization_id = (SELECT id FROM organizations WHERE slug = 'financepro-demo' LIMIT 1)
WHERE organization_id IS NULL;

UPDATE communications
SET organization_id = c.organization_id,
    created_by = COALESCE(communications.created_by, c.created_by)
FROM customers c
WHERE c.id = communications.customer_id AND communications.organization_id IS NULL;

UPDATE communications
SET organization_id = (SELECT id FROM organizations WHERE slug = 'financepro-demo' LIMIT 1),
    created_by = COALESCE(created_by, (SELECT id FROM users ORDER BY id ASC LIMIT 1))
WHERE organization_id IS NULL;

UPDATE promise_to_pay
SET organization_id = l.organization_id,
    created_by = COALESCE(promise_to_pay.created_by, l.created_by),
    assigned_to = COALESCE(promise_to_pay.assigned_to, l.assigned_to)
FROM loans l
WHERE l.id = promise_to_pay.loan_id AND promise_to_pay.organization_id IS NULL;

UPDATE promise_to_pay
SET organization_id = (SELECT id FROM organizations WHERE slug = 'financepro-demo' LIMIT 1),
    created_by = COALESCE(created_by, (SELECT id FROM users ORDER BY id ASC LIMIT 1)),
    assigned_to = COALESCE(assigned_to, (SELECT id FROM users ORDER BY id ASC LIMIT 1))
WHERE organization_id IS NULL;

-- 10. Enforce NOT NULL on organization_id
ALTER TABLE users ALTER COLUMN organization_id SET NOT NULL;
ALTER TABLE customers ALTER COLUMN organization_id SET NOT NULL;
ALTER TABLE loans ALTER COLUMN organization_id SET NOT NULL;
ALTER TABLE repayment_schedule ALTER COLUMN organization_id SET NOT NULL;
ALTER TABLE payments ALTER COLUMN organization_id SET NOT NULL;
ALTER TABLE communications ALTER COLUMN organization_id SET NOT NULL;
ALTER TABLE promise_to_pay ALTER COLUMN organization_id SET NOT NULL;

-- 11. Composite indexes on (organization_id, id) and scope columns
CREATE INDEX IF NOT EXISTS idx_branches_org_id ON branches (organization_id, id);
CREATE INDEX IF NOT EXISTS idx_roles_org_id ON roles (organization_id, id);
CREATE INDEX IF NOT EXISTS idx_user_roles_org_user ON user_roles (organization_id, user_id);
CREATE INDEX IF NOT EXISTS idx_users_org_id ON users (organization_id, id);
CREATE INDEX IF NOT EXISTS idx_users_org_branch ON users (organization_id, branch_id);
CREATE INDEX IF NOT EXISTS idx_customers_org_id ON customers (organization_id, id);
CREATE INDEX IF NOT EXISTS idx_customers_org_scope ON customers (organization_id, branch_id, assigned_to, created_by);
CREATE INDEX IF NOT EXISTS idx_loans_org_id ON loans (organization_id, id);
CREATE INDEX IF NOT EXISTS idx_loans_org_scope ON loans (organization_id, branch_id, assigned_to, created_by);
CREATE INDEX IF NOT EXISTS idx_schedule_org_id ON repayment_schedule (organization_id, id);
CREATE INDEX IF NOT EXISTS idx_payments_org_id ON payments (organization_id, id);
CREATE INDEX IF NOT EXISTS idx_payments_org_scope ON payments (organization_id, branch_id, recorded_by);
CREATE INDEX IF NOT EXISTS idx_comms_org_id ON communications (organization_id, id);
CREATE INDEX IF NOT EXISTS idx_ptp_org_id ON promise_to_pay (organization_id, id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_org_created ON audit_logs (organization_id, created_at DESC);

-- 12. Append-only audit_logs protection (PostgreSQL trigger)
-- PG_ONLY_START
CREATE OR REPLACE FUNCTION prevent_audit_log_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs is append-only: % operations are forbidden', TG_OP;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_audit_logs_no_update ON audit_logs;
CREATE TRIGGER trg_audit_logs_no_update
  BEFORE UPDATE ON audit_logs
  FOR EACH ROW
  EXECUTE FUNCTION prevent_audit_log_mutation();

DROP TRIGGER IF EXISTS trg_audit_logs_no_delete ON audit_logs;
CREATE TRIGGER trg_audit_logs_no_delete
  BEFORE DELETE ON audit_logs
  FOR EACH ROW
  EXECUTE FUNCTION prevent_audit_log_mutation();
-- PG_ONLY_END
