export const SCHEMA_SQL = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY NOT NULL,
  email TEXT NOT NULL,
  default_currency TEXT NOT NULL DEFAULT 'USD',
  auth_provider TEXT NOT NULL DEFAULT 'local',
  biometrics_enabled INTEGER NOT NULL DEFAULT 0,
  onboarding_completed INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS wallets (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  currency TEXT NOT NULL,
  initial_balance_minor INTEGER NOT NULL DEFAULT 0,
  icon TEXT NOT NULL DEFAULT 'wallet',
  color_hex TEXT NOT NULL DEFAULT '#10B981',
  is_archived INTEGER NOT NULL DEFAULT 0,
  sync_status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_wallets_user ON wallets(user_id);

CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK(type IN ('income', 'expense')),
  icon TEXT NOT NULL,
  color_hex TEXT NOT NULL,
  sync_status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_categories_user ON categories(user_id);

CREATE TABLE IF NOT EXISTS transactions (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL,
  wallet_id TEXT NOT NULL,
  target_wallet_id TEXT,
  category_id TEXT,
  amount_minor INTEGER NOT NULL CHECK(amount_minor > 0),
  type TEXT NOT NULL CHECK(type IN ('income', 'expense', 'transfer')),
  note TEXT,
  occurred_at TEXT NOT NULL,
  deleted_at TEXT,
  updated_at TEXT NOT NULL,
  sync_status TEXT NOT NULL DEFAULT 'pending'
);

CREATE INDEX IF NOT EXISTS idx_transactions_wallet_occurred
  ON transactions(wallet_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_transactions_occurred
  ON transactions(occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_transactions_sync
  ON transactions(sync_status);

CREATE TABLE IF NOT EXISTS budgets (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL,
  category_id TEXT,
  wallet_id TEXT,
  limit_minor INTEGER NOT NULL CHECK(limit_minor > 0),
  period TEXT NOT NULL CHECK(period IN ('weekly', 'monthly', 'yearly')),
  start_date TEXT NOT NULL,
  created_at TEXT NOT NULL,
  sync_status TEXT NOT NULL DEFAULT 'pending'
);

CREATE TABLE IF NOT EXISTS sync_meta (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL
);
`;
