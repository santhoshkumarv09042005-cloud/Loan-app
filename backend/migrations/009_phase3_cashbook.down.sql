-- Down migration for Phase 3 Part 2: Agent Cashbook & Cash Handover

DROP INDEX IF EXISTS idx_cash_handovers_org_agent_date;
DROP TABLE IF EXISTS cash_handovers;
