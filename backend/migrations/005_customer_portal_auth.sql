-- Customer Portal Login (Option 1: Staff-Provisioned Phone + Temp Password)
CREATE TABLE IF NOT EXISTS customer_portal_accounts (
  id SERIAL PRIMARY KEY,
  organization_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  customer_id INTEGER NOT NULL UNIQUE REFERENCES customers(id) ON DELETE CASCADE,
  login_phone VARCHAR(15) NOT NULL,
  password_hash TEXT NOT NULL,
  must_change_password BOOLEAN NOT NULL DEFAULT TRUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  last_login_at TIMESTAMPTZ,
  disabled_reason TEXT,
  provisioned_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (organization_id, login_phone)
);

CREATE INDEX IF NOT EXISTS idx_customer_portal_org_cust
  ON customer_portal_accounts (organization_id, customer_id);
CREATE INDEX IF NOT EXISTS idx_customer_portal_org_phone
  ON customer_portal_accounts (organization_id, login_phone);
