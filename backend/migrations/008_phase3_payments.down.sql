-- Down migration for Phase 3 Part 1: Core Payments, Idempotency, Reversal & Atomic Receipt Numbers

DELETE FROM role_permissions
WHERE permission_id IN (
  SELECT id FROM permissions WHERE module = 'payments' AND action = 'reverse'
);
DELETE FROM permissions WHERE module = 'payments' AND action = 'reverse';

DROP INDEX IF EXISTS idx_payments_loan_status;
DROP INDEX IF EXISTS idx_payments_org_receipt;
DROP INDEX IF EXISTS idx_payments_org_idempotency;

ALTER TABLE payments DROP CONSTRAINT IF EXISTS chk_payments_alloc_sum;
ALTER TABLE payments DROP CONSTRAINT IF EXISTS chk_payments_alloc_nonneg;
ALTER TABLE payments DROP CONSTRAINT IF EXISTS chk_payments_status;

DROP TABLE IF EXISTS receipt_counters;

ALTER TABLE payments
  DROP COLUMN IF EXISTS reversal_reason,
  DROP COLUMN IF EXISTS reversed_by,
  DROP COLUMN IF EXISTS reversed_at,
  DROP COLUMN IF EXISTS status,
  DROP COLUMN IF EXISTS allocation_principal,
  DROP COLUMN IF EXISTS allocation_interest,
  DROP COLUMN IF EXISTS allocation_penalty,
  DROP COLUMN IF EXISTS request_fingerprint,
  DROP COLUMN IF EXISTS idempotency_key;

ALTER TABLE loans
  DROP COLUMN IF EXISTS penalty_paid;
