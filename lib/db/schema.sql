PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS persons (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  display_name TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS accounts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  person_id INTEGER NOT NULL REFERENCES persons(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  account_type TEXT NOT NULL,
  currency TEXT NOT NULL DEFAULT 'EUR',
  institution TEXT,
  opening_balance_cents INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  person_id INTEGER NOT NULL REFERENCES persons(id) ON DELETE CASCADE,
  booked_at TEXT NOT NULL,
  label TEXT NOT NULL,
  category TEXT,
  direction TEXT NOT NULL CHECK (direction IN ('inflow', 'outflow')),
  amount_cents INTEGER NOT NULL CHECK (amount_cents >= 0),
  source TEXT NOT NULL DEFAULT 'manual',
  import_batch_id INTEGER REFERENCES import_batches(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS import_batches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  source TEXT NOT NULL,
  imported_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  original_filename TEXT,
  row_count INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'committed'
);

CREATE TABLE IF NOT EXISTS import_rows (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  import_batch_id INTEGER NOT NULL REFERENCES import_batches(id) ON DELETE CASCADE,
  row_index INTEGER NOT NULL,
  normalized_hash TEXT NOT NULL,
  raw_json TEXT NOT NULL,
  transaction_id INTEGER REFERENCES transactions(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_accounts_person_id ON accounts(person_id);
CREATE INDEX IF NOT EXISTS idx_transactions_person_date ON transactions(person_id, booked_at);
CREATE INDEX IF NOT EXISTS idx_transactions_account_date ON transactions(account_id, booked_at);
CREATE INDEX IF NOT EXISTS idx_import_rows_batch ON import_rows(import_batch_id);

CREATE TABLE IF NOT EXISTS credits (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  account_id      INTEGER NOT NULL UNIQUE REFERENCES accounts(id) ON DELETE CASCADE,
  person_id       INTEGER NOT NULL REFERENCES persons(id) ON DELETE CASCADE,
  capital_cents   INTEGER NOT NULL,
  rate_annual     REAL NOT NULL,
  duration_months INTEGER NOT NULL,
  date_start      TEXT NOT NULL,
  insurance_monthly_cents INTEGER NOT NULL DEFAULT 0,
  created_at      TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS simulation_preset_settings (
  id                      INTEGER PRIMARY KEY AUTOINCREMENT,
  scope_type              TEXT NOT NULL CHECK(scope_type IN ('family', 'person')),
  scope_id                INTEGER,
  preset                  TEXT NOT NULL CHECK(preset IN ('pessimiste', 'realiste', 'optimiste')),
  return_liquidites_pct   REAL NOT NULL,
  return_bourse_pct       REAL NOT NULL,
  return_immobilier_pct   REAL NOT NULL,
  return_pe_pct           REAL NOT NULL,
  return_entreprises_pct  REAL NOT NULL,
  vol_liquidites_pct      REAL NOT NULL,
  vol_bourse_pct          REAL NOT NULL,
  vol_immobilier_pct      REAL NOT NULL,
  vol_pe_pct              REAL NOT NULL,
  vol_entreprises_pct     REAL NOT NULL,
  vol_crypto_pct          REAL NOT NULL,
  inflation_pct           REAL NOT NULL,
  income_growth_pct       REAL NOT NULL,
  expense_growth_pct      REAL NOT NULL,
  fire_multiple           REAL NOT NULL,
  savings_factor          REAL NOT NULL,
  created_at              TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(scope_id) REFERENCES persons(id) ON DELETE CASCADE,
  UNIQUE(scope_type, scope_id, preset)
);

CREATE INDEX IF NOT EXISTS idx_sim_presets_scope ON simulation_preset_settings(scope_type, scope_id);
CREATE INDEX IF NOT EXISTS idx_credits_account ON credits(account_id);
