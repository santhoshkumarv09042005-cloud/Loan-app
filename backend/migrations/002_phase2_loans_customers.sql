-- Phase 2: Core Loan Products, Application Pipeline, Term Versioning & Customer 360

-- 1. Loan Products
CREATE TABLE IF NOT EXISTS loan_products (
  id SERIAL PRIMARY KEY,
  organization_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name VARCHAR(120) NOT NULL,
  code VARCHAR(40) NOT NULL,
  product_type VARCHAR(32) NOT NULL DEFAULT 'monthly_emi'
    CHECK (product_type IN ('daily_collection', 'weekly_collection', 'monthly_emi', 'monthly_interest', 'business', 'emergency', 'custom')),
  min_principal NUMERIC(14, 2) NOT NULL DEFAULT 5000,
  max_principal NUMERIC(14, 2) NOT NULL DEFAULT 5000000,
  default_interest_rate NUMERIC(6, 3) NOT NULL DEFAULT 18,
  interest_method VARCHAR(20) NOT NULL DEFAULT 'reducing'
    CHECK (interest_method IN ('flat', 'reducing')),
  repayment_frequency VARCHAR(20) NOT NULL DEFAULT 'monthly'
    CHECK (repayment_frequency IN ('daily', 'weekly', 'fortnightly', 'monthly')),
  min_tenure INTEGER NOT NULL DEFAULT 1,
  max_tenure INTEGER NOT NULL DEFAULT 60,
  processing_fee_type VARCHAR(16) NOT NULL DEFAULT 'percent'
    CHECK (processing_fee_type IN ('flat', 'percent')),
  processing_fee_value NUMERIC(10, 2) NOT NULL DEFAULT 0,
  grace_period_days INTEGER NOT NULL DEFAULT 0,
  late_penalty_rate NUMERIC(6, 3) NOT NULL DEFAULT 0,
  rounding_rule VARCHAR(24) NOT NULL DEFAULT 'nearest_rupee'
    CHECK (rounding_rule IN ('nearest_rupee', 'exact_paise', 'ceil_rupee')),
  required_documents JSONB NOT NULL DEFAULT '["Aadhaar","PAN"]'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (organization_id, code)
);

-- 2. Extend loans for pipeline & term versioning
ALTER TABLE loans ADD COLUMN IF NOT EXISTS product_id INTEGER REFERENCES loan_products(id) ON DELETE SET NULL;
ALTER TABLE loans ADD COLUMN IF NOT EXISTS pipeline_stage VARCHAR(32) NOT NULL DEFAULT 'active'
  CHECK (pipeline_stage IN ('enquiry', 'application', 'document_collection', 'verification', 'review', 'approved', 'rejected', 'agreement', 'disbursed', 'active', 'closed'));
ALTER TABLE loans ADD COLUMN IF NOT EXISTS repayment_frequency VARCHAR(20) NOT NULL DEFAULT 'monthly';
ALTER TABLE loans ADD COLUMN IF NOT EXISTS processing_fee NUMERIC(14, 2) NOT NULL DEFAULT 0;
ALTER TABLE loans ADD COLUMN IF NOT EXISTS approved_by INTEGER REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE loans ADD COLUMN IF NOT EXISTS approved_at TIMESTAMP;
ALTER TABLE loans ADD COLUMN IF NOT EXISTS disbursed_at TIMESTAMP;
ALTER TABLE loans ADD COLUMN IF NOT EXISTS closed_at TIMESTAMP;
ALTER TABLE loans ADD COLUMN IF NOT EXISTS rejection_reason TEXT;
ALTER TABLE loans ADD COLUMN IF NOT EXISTS current_term_version INTEGER NOT NULL DEFAULT 1;

UPDATE loans
SET pipeline_stage = 'closed',
    closed_at = COALESCE(closed_at, created_at)
WHERE status = 'closed' AND pipeline_stage = 'active';

UPDATE loans
SET disbursed_at = COALESCE(disbursed_at, created_at)
WHERE status IN ('active', 'overdue', 'partially_paid') AND disbursed_at IS NULL;

-- 3. Loan Term Versions (immutable contract snapshots)
CREATE TABLE IF NOT EXISTS loan_term_versions (
  id SERIAL PRIMARY KEY,
  organization_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  loan_id INTEGER NOT NULL REFERENCES loans(id) ON DELETE CASCADE,
  version_number INTEGER NOT NULL,
  principal NUMERIC(14, 2) NOT NULL,
  interest_rate NUMERIC(6, 3) NOT NULL,
  interest_method VARCHAR(20) NOT NULL,
  repayment_frequency VARCHAR(20) NOT NULL,
  tenure INTEGER NOT NULL,
  processing_fee NUMERIC(14, 2) NOT NULL DEFAULT 0,
  total_payable NUMERIC(14, 2) NOT NULL,
  schedule_snapshot JSONB NOT NULL,
  approved_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  reason TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (loan_id, version_number)
);

-- 4. Customer Relationships (Guarantors, Co-borrowers, Family, References)
CREATE TABLE IF NOT EXISTS customer_relationships (
  id SERIAL PRIMARY KEY,
  organization_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  loan_id INTEGER REFERENCES loans(id) ON DELETE SET NULL,
  relationship_type VARCHAR(24) NOT NULL
    CHECK (relationship_type IN ('guarantor', 'co_borrower', 'family', 'reference', 'business')),
  full_name VARCHAR(150) NOT NULL,
  phone VARCHAR(20),
  id_proof_type VARCHAR(40),
  id_proof_number VARCHAR(64),
  address TEXT,
  notes TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 5. Loan Collateral / Pledged Assets
CREATE TABLE IF NOT EXISTS loan_collateral (
  id SERIAL PRIMARY KEY,
  organization_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  loan_id INTEGER NOT NULL REFERENCES loans(id) ON DELETE CASCADE,
  customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  asset_type VARCHAR(60) NOT NULL,
  description TEXT NOT NULL,
  estimated_value NUMERIC(14, 2) NOT NULL DEFAULT 0,
  valuation_date DATE,
  document_ref VARCHAR(120),
  status VARCHAR(24) NOT NULL DEFAULT 'pledged'
    CHECK (status IN ('pledged', 'released', 'seized')),
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 6. Customer Verification Checklist
CREATE TABLE IF NOT EXISTS customer_verifications (
  id SERIAL PRIMARY KEY,
  organization_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  check_type VARCHAR(40) NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'verified', 'rejected')),
  verified_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  verified_at TIMESTAMP,
  notes TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 7. Seed Phase 2 permissions
INSERT INTO permissions (module, action, description) VALUES
  ('loan_products', 'view', 'View loan product templates'),
  ('loan_products', 'create', 'Create loan product templates'),
  ('loan_products', 'edit', 'Update loan product templates'),
  ('loans', 'edit', 'Edit draft loans and advance pipeline stages')
ON CONFLICT (module, action) DO NOTHING;

-- 8. Composite & lookup indexes
CREATE INDEX IF NOT EXISTS idx_loan_products_org_id ON loan_products (organization_id, id);
CREATE INDEX IF NOT EXISTS idx_loans_org_stage ON loans (organization_id, pipeline_stage);
CREATE INDEX IF NOT EXISTS idx_loan_term_versions_org_loan ON loan_term_versions (organization_id, loan_id);
CREATE INDEX IF NOT EXISTS idx_cust_rel_org_cust ON customer_relationships (organization_id, customer_id);
CREATE INDEX IF NOT EXISTS idx_loan_collateral_org_loan ON loan_collateral (organization_id, loan_id);
CREATE INDEX IF NOT EXISTS idx_cust_verif_org_cust ON customer_verifications (organization_id, customer_id);
