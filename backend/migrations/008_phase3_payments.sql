-- Phase 3 Part 1: Core Payments, Idempotency, Reversal & Atomic Receipt Numbers

ALTER TABLE loans
  ADD COLUMN IF NOT EXISTS penalty_paid NUMERIC(14, 2) NOT NULL DEFAULT 0;

ALTER TABLE payments
  ADD COLUMN IF NOT EXISTS idempotency_key VARCHAR(128),
  ADD COLUMN IF NOT EXISTS request_fingerprint VARCHAR(128),
  ADD COLUMN IF NOT EXISTS allocation_penalty NUMERIC(14, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS allocation_interest NUMERIC(14, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS allocation_principal NUMERIC(14, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS status VARCHAR(24) NOT NULL DEFAULT 'completed',
  ADD COLUMN IF NOT EXISTS reversed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS reversed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS reversal_reason TEXT;

CREATE TABLE IF NOT EXISTS receipt_counters (
  organization_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  year INTEGER NOT NULL,
  last_seq INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (organization_id, year)
);

-- Drop global receipt_number unique constraint so receipt_number is scoped by organization_id
ALTER TABLE payments DROP CONSTRAINT IF EXISTS payments_receipt_number_key;

-- Backfill existing payments safely (never drop or rewrite historical amounts)
UPDATE payments
SET
  status = CASE WHEN status IS NULL OR status = '' THEN 'completed' ELSE status END,
  allocation_penalty = COALESCE(allocation_penalty, 0),
  allocation_interest = LEAST(amount, GREATEST(0, COALESCE(interest_component, 0))),
  allocation_principal = GREATEST(
    0,
    amount - LEAST(amount, GREATEST(0, COALESCE(interest_component, 0))) - COALESCE(allocation_penalty, 0)
  )
WHERE allocation_penalty + allocation_interest + allocation_principal <> amount
   OR status IS NULL
   OR status = '';

-- PG_ONLY_START
WITH numbered AS (
  SELECT
    id,
    organization_id,
    EXTRACT(YEAR FROM COALESCE(payment_date, CURRENT_DATE))::int AS pay_year,
    ROW_NUMBER() OVER (
      PARTITION BY organization_id, EXTRACT(YEAR FROM COALESCE(payment_date, CURRENT_DATE))::int
      ORDER BY payment_date ASC, id ASC
    ) AS seq
  FROM payments
)
UPDATE payments p
SET receipt_number = 'FP-' || n.pay_year::text || '-' || LPAD(n.seq::text, 4, '0')
FROM numbered n
WHERE p.id = n.id
  AND p.receipt_number NOT LIKE 'FP-%';

INSERT INTO receipt_counters (organization_id, year, last_seq)
SELECT
  organization_id,
  EXTRACT(YEAR FROM COALESCE(payment_date, CURRENT_DATE))::int AS year,
  COUNT(*)::int AS last_seq
FROM payments
GROUP BY organization_id, EXTRACT(YEAR FROM COALESCE(payment_date, CURRENT_DATE))::int
ON CONFLICT (organization_id, year)
DO UPDATE SET last_seq = GREATEST(receipt_counters.last_seq, EXCLUDED.last_seq);
-- PG_ONLY_END

-- Enforce data integrity constraints
ALTER TABLE payments DROP CONSTRAINT IF EXISTS chk_payments_status;
ALTER TABLE payments ADD CONSTRAINT chk_payments_status CHECK (status IN ('completed', 'reversed'));

ALTER TABLE payments DROP CONSTRAINT IF EXISTS chk_payments_alloc_nonneg;
ALTER TABLE payments ADD CONSTRAINT chk_payments_alloc_nonneg CHECK (
  allocation_penalty >= 0 AND allocation_interest >= 0 AND allocation_principal >= 0
);

ALTER TABLE payments DROP CONSTRAINT IF EXISTS chk_payments_alloc_sum;
ALTER TABLE payments ADD CONSTRAINT chk_payments_alloc_sum CHECK (
  allocation_penalty + allocation_interest + allocation_principal = amount
);

-- Org-scoped unique indexes
CREATE UNIQUE INDEX IF NOT EXISTS idx_payments_org_idempotency
  ON payments (organization_id, idempotency_key);

CREATE UNIQUE INDEX IF NOT EXISTS idx_payments_org_receipt
  ON payments (organization_id, receipt_number);

CREATE INDEX IF NOT EXISTS idx_payments_loan_status
  ON payments (organization_id, loan_id, status, payment_date, id);

-- Permission for payment reversal
INSERT INTO permissions (module, action, description)
VALUES ('payments', 'reverse', 'Reverse a completed payment with mandatory audit reason')
ON CONFLICT (module, action) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p ON p.module = 'payments' AND p.action = 'reverse'
WHERE r.slug IN ('business_owner', 'branch_manager')
ON CONFLICT (role_id, permission_id) DO NOTHING;
