-- Phase 3 Part 2: Agent Cashbook & Cash Handover

CREATE TABLE IF NOT EXISTS cash_handovers (
  id SERIAL PRIMARY KEY,
  organization_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  agent_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  received_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  amount NUMERIC(14, 2) NOT NULL CHECK (amount > 0),
  handover_date DATE NOT NULL DEFAULT CURRENT_DATE,
  reference_note TEXT,
  status VARCHAR(24) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'verified', 'rejected')),
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_cash_handovers_org_agent_date
  ON cash_handovers (organization_id, agent_id, handover_date);
