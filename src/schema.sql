-- Expense Logger schema for PostgreSQL
-- Run with: psql $DATABASE_URL -f src/schema.sql
-- Or use: npm run db:init

CREATE TABLE IF NOT EXISTS expenses (
  id VARCHAR(64) PRIMARY KEY,
  amount VARCHAR(32) NOT NULL,
  currency VARCHAR(3) NOT NULL CHECK (currency IN ('AMD', 'USD', 'EUR')),
  category VARCHAR(128),
  merchant VARCHAR(256) NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  date TIMESTAMPTZ NOT NULL,
  payment_method VARCHAR(16) NOT NULL CHECK (payment_method IN ('Cash', 'Card')),
  photos JSONB NOT NULL DEFAULT '[]',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for common filters
CREATE INDEX IF NOT EXISTS idx_expenses_date ON expenses (date DESC);
CREATE INDEX IF NOT EXISTS idx_expenses_category ON expenses (category);
CREATE INDEX IF NOT EXISTS idx_expenses_currency ON expenses (currency);
