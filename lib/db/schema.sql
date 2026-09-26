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
  cash_balance_cents INTEGER DEFAULT NULL,
  interest_rate_annual REAL DEFAULT NULL,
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
  transaction_type TEXT CHECK (transaction_type IN ('ACHAT', 'VENTE', 'DIVIDENDE')),
  asset_id INTEGER REFERENCES assets(id) ON DELETE SET NULL,
  quantity REAL,
  unit_price_cents INTEGER CHECK (unit_price_cents >= 0),
  fees_cents INTEGER NOT NULL DEFAULT 0,
  is_internal_transfer INTEGER NOT NULL DEFAULT 0,
  is_excluded_from_cashflow INTEGER NOT NULL DEFAULT 0,
  transfer_group_id TEXT,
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
  source_row_id TEXT,
  source_account_id TEXT,
  source_category_id TEXT,
  transaction_hash TEXT,
  status TEXT NOT NULL DEFAULT 'imported',
  transaction_id INTEGER REFERENCES transactions(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS category_mappings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  source TEXT NOT NULL,
  source_category TEXT NOT NULL,
  source_parent_category TEXT NOT NULL DEFAULT '',
  source_category_id TEXT,
  target_category TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(source, source_category, source_parent_category)
);

CREATE TABLE IF NOT EXISTS external_account_mappings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  source TEXT NOT NULL,
  source_account_id TEXT NOT NULL,
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  source_account_name TEXT NOT NULL DEFAULT '',
  currency TEXT NOT NULL DEFAULT 'EUR',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(source, source_account_id)
);

CREATE INDEX IF NOT EXISTS idx_accounts_person_id ON accounts(person_id);
CREATE INDEX IF NOT EXISTS idx_transactions_person_date ON transactions(person_id, booked_at);
CREATE INDEX IF NOT EXISTS idx_transactions_account_date ON transactions(account_id, booked_at);
CREATE INDEX IF NOT EXISTS idx_import_rows_batch ON import_rows(import_batch_id);
CREATE INDEX IF NOT EXISTS idx_import_rows_source_row ON import_rows(source_row_id);
CREATE INDEX IF NOT EXISTS idx_category_mappings_source ON category_mappings(source);
CREATE INDEX IF NOT EXISTS idx_external_account_mappings_source ON external_account_mappings(source);

CREATE TABLE IF NOT EXISTS account_ownerships (
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  person_id INTEGER NOT NULL REFERENCES persons(id) ON DELETE CASCADE,
  ownership_pct REAL NOT NULL CHECK(ownership_pct >= 0 AND ownership_pct <= 100),
  PRIMARY KEY (account_id, person_id)
);

CREATE TABLE IF NOT EXISTS sharing_settings (
  id INTEGER PRIMARY KEY CHECK(id = 1),
  person_a_id INTEGER NOT NULL REFERENCES persons(id) ON DELETE CASCADE,
  person_b_id INTEGER NOT NULL REFERENCES persons(id) ON DELETE CASCADE,
  CHECK(person_a_id != person_b_id)
);

CREATE TABLE IF NOT EXISTS transaction_sharing_rules (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  direction TEXT NOT NULL CHECK(direction IN ('inflow', 'outflow')),
  label_signature TEXT NOT NULL,
  payer_person_id INTEGER NOT NULL REFERENCES persons(id) ON DELETE CASCADE,
  counterparty_person_id INTEGER NOT NULL REFERENCES persons(id) ON DELETE CASCADE,
  counterparty_pct REAL NOT NULL CHECK(counterparty_pct > 0 AND counterparty_pct < 100),
  linked_credit_account_id INTEGER REFERENCES accounts(id) ON DELETE SET NULL,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK(is_active IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK(payer_person_id != counterparty_person_id),
  UNIQUE(account_id, direction, label_signature)
);

CREATE TABLE IF NOT EXISTS shared_transactions (
  transaction_id INTEGER PRIMARY KEY REFERENCES transactions(id) ON DELETE CASCADE,
  payer_person_id INTEGER NOT NULL REFERENCES persons(id) ON DELETE CASCADE,
  counterparty_person_id INTEGER NOT NULL REFERENCES persons(id) ON DELETE CASCADE,
  counterparty_pct REAL NOT NULL CHECK(counterparty_pct > 0 AND counterparty_pct < 100),
  allocation_source TEXT NOT NULL CHECK(allocation_source IN ('manual', 'rule')),
  rule_id INTEGER REFERENCES transaction_sharing_rules(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK(payer_person_id != counterparty_person_id)
);

CREATE TABLE IF NOT EXISTS inter_person_entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  entry_date TEXT NOT NULL,
  creditor_person_id INTEGER NOT NULL REFERENCES persons(id) ON DELETE CASCADE,
  debtor_person_id INTEGER NOT NULL REFERENCES persons(id) ON DELETE CASCADE,
  amount_cents INTEGER NOT NULL CHECK(amount_cents > 0),
  entry_type TEXT NOT NULL CHECK(entry_type IN ('settlement', 'adjustment')),
  transaction_id INTEGER REFERENCES transactions(id) ON DELETE CASCADE,
  transfer_group_id TEXT,
  note TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK(creditor_person_id != debtor_person_id)
);

CREATE INDEX IF NOT EXISTS idx_account_ownerships_person ON account_ownerships(person_id);
CREATE INDEX IF NOT EXISTS idx_sharing_rules_account ON transaction_sharing_rules(account_id, is_active);
CREATE INDEX IF NOT EXISTS idx_shared_transactions_counterparty ON shared_transactions(counterparty_person_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_inter_person_entry_transaction
  ON inter_person_entries(transaction_id) WHERE transaction_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_inter_person_entry_transfer_group
  ON inter_person_entries(transfer_group_id) WHERE transfer_group_id IS NOT NULL;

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

CREATE TABLE IF NOT EXISTS assets (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  symbol      TEXT NOT NULL UNIQUE,
  name        TEXT NOT NULL,
  asset_type  TEXT NOT NULL, -- action, etf, crypto, private_equity, cash_equivalent, autre
  currency    TEXT NOT NULL DEFAULT 'EUR',
  created_at  TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS prices (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  asset_id    INTEGER NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
  date        TEXT NOT NULL, -- YYYY-MM-DD
  price_cents INTEGER NOT NULL CHECK (price_cents >= 0),
  currency    TEXT NOT NULL DEFAULT 'EUR',
  source      TEXT NOT NULL DEFAULT 'manual',
  created_at  TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(asset_id, date)
);

CREATE TABLE IF NOT EXISTS benchmark_prices (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  benchmark_key TEXT NOT NULL,
  date          TEXT NOT NULL,
  price_cents   INTEGER NOT NULL CHECK (price_cents >= 0),
  currency      TEXT NOT NULL DEFAULT 'EUR',
  source        TEXT NOT NULL,
  created_at    TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(benchmark_key, date)
);

CREATE INDEX IF NOT EXISTS idx_benchmark_prices_key_date
  ON benchmark_prices(benchmark_key, date);

CREATE TABLE IF NOT EXISTS asset_exposure_profiles (
  asset_id          INTEGER PRIMARY KEY REFERENCES assets(id) ON DELETE CASCADE,
  asset_class       TEXT NOT NULL,
  geography         TEXT,
  style              TEXT,
  theme              TEXT,
  pocket_key         TEXT,
  benchmark_key      TEXT,
  transparency_mode TEXT NOT NULL DEFAULT 'manual',
  reference_index    TEXT,
  proxy_ticker       TEXT,
  source             TEXT NOT NULL DEFAULT 'automatic',
  updated_at         TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_asset_exposure_profiles_pocket
  ON asset_exposure_profiles(pocket_key);

CREATE TABLE IF NOT EXISTS asset_underlying_holdings (
  id                 INTEGER PRIMARY KEY AUTOINCREMENT,
  asset_id           INTEGER NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
  constituent_symbol TEXT NOT NULL,
  constituent_name   TEXT NOT NULL,
  weight_pct         REAL NOT NULL CHECK(weight_pct >= 0 AND weight_pct <= 100),
  sector             TEXT,
  geography          TEXT,
  source             TEXT NOT NULL,
  as_of               TEXT NOT NULL,
  created_at          TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(asset_id, constituent_symbol)
);

CREATE INDEX IF NOT EXISTS idx_asset_underlying_holdings_asset
  ON asset_underlying_holdings(asset_id, weight_pct DESC);

CREATE TABLE IF NOT EXISTS asset_splits (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  asset_id    INTEGER NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
  date        TEXT NOT NULL, -- YYYY-MM-DD
  ratio       REAL NOT NULL CHECK (ratio > 0),
  source      TEXT NOT NULL DEFAULT 'manual',
  created_at  TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(asset_id, date)
);

CREATE TABLE IF NOT EXISTS fx_rates (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  base_ccy    TEXT NOT NULL,
  quote_ccy   TEXT NOT NULL,
  asof        TEXT NOT NULL, -- YYYY-MM-DD
  rate        REAL NOT NULL,
  UNIQUE(base_ccy, quote_ccy, asof)
);

CREATE INDEX IF NOT EXISTS idx_prices_asset_date ON prices(asset_id, date);
CREATE INDEX IF NOT EXISTS idx_asset_splits_asset_date ON asset_splits(asset_id, date);
CREATE INDEX IF NOT EXISTS idx_fx_pair_date ON fx_rates(base_ccy, quote_ccy, asof);
CREATE INDEX IF NOT EXISTS idx_transactions_asset ON transactions(asset_id);

CREATE TABLE IF NOT EXISTS financial_goals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  scope_type TEXT NOT NULL CHECK(scope_type IN ('family', 'person')),
  scope_id INTEGER REFERENCES persons(id) ON DELETE CASCADE,
  category TEXT NOT NULL,
  target_amount_cents INTEGER NOT NULL CHECK(target_amount_cents >= 0),
  current_amount_cents INTEGER NOT NULL DEFAULT 0 CHECK(current_amount_cents >= 0),
  target_date TEXT NOT NULL, -- YYYY-MM
  priority TEXT NOT NULL DEFAULT 'medium' CHECK(priority IN ('high', 'medium', 'low')),
  status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active', 'achieved', 'paused', 'archived')),
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_financial_goals_scope ON financial_goals(scope_type, scope_id);

CREATE TABLE IF NOT EXISTS projection_scenarios (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  scope_type TEXT NOT NULL CHECK(scope_type IN ('family', 'person')),
  scope_id INTEGER REFERENCES persons(id) ON DELETE CASCADE,
  is_default INTEGER NOT NULL DEFAULT 0 CHECK(is_default IN (0, 1)),
  return_liquidites_pct REAL NOT NULL,
  return_bourse_pct REAL NOT NULL,
  return_immobilier_pct REAL NOT NULL,
  return_pe_pct REAL NOT NULL,
  return_entreprises_pct REAL NOT NULL,
  vol_liquidites_pct REAL NOT NULL,
  vol_bourse_pct REAL NOT NULL,
  vol_immobilier_pct REAL NOT NULL,
  vol_pe_pct REAL NOT NULL,
  vol_entreprises_pct REAL NOT NULL,
  vol_crypto_pct REAL NOT NULL,
  inflation_pct REAL NOT NULL,
  income_growth_pct REAL NOT NULL,
  expense_growth_pct REAL NOT NULL,
  fire_multiple REAL NOT NULL,
  savings_factor REAL NOT NULL,
  override_savings REAL,
  override_goal REAL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_projection_scenarios_scope ON projection_scenarios(scope_type, scope_id);

CREATE TABLE IF NOT EXISTS private_assets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  asset_type TEXT NOT NULL CHECK(asset_type IN ('real_estate', 'company', 'private_equity')),
  currency TEXT NOT NULL DEFAULT 'EUR',
  owner_note TEXT,
  provider TEXT,
  initial_total_investment_cents INTEGER,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS private_asset_owners (
  asset_id INTEGER NOT NULL REFERENCES private_assets(id) ON DELETE CASCADE,
  person_id INTEGER NOT NULL REFERENCES persons(id) ON DELETE CASCADE,
  ownership_pct REAL NOT NULL CHECK(ownership_pct >= 0 AND ownership_pct <= 100),
  PRIMARY KEY (asset_id, person_id)
);

CREATE TABLE IF NOT EXISTS private_asset_valuations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  asset_id INTEGER NOT NULL REFERENCES private_assets(id) ON DELETE CASCADE,
  valuation_date TEXT NOT NULL,
  value_cents INTEGER NOT NULL CHECK(value_cents >= 0),
  source TEXT NOT NULL DEFAULT 'manual',
  note TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_private_asset_owners_person ON private_asset_owners(person_id);
CREATE INDEX IF NOT EXISTS idx_private_asset_valuations_asset ON private_asset_valuations(asset_id, valuation_date);

CREATE TABLE IF NOT EXISTS asset_aliases (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  raw_identifier TEXT NOT NULL UNIQUE,
  asset_id INTEGER NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_asset_aliases_identifier ON asset_aliases(raw_identifier);

CREATE TABLE IF NOT EXISTS asset_market_data (
  asset_id INTEGER PRIMARY KEY REFERENCES assets(id) ON DELETE CASCADE,
  market_symbol TEXT NOT NULL,
  note TEXT,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS wealth_snapshots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  scope_type TEXT NOT NULL CHECK(scope_type IN ('family', 'person')),
  scope_id INTEGER REFERENCES persons(id) ON DELETE CASCADE,
  month TEXT NOT NULL,
  net_worth_cents INTEGER NOT NULL,
  liquid_assets_cents INTEGER NOT NULL,
  invested_assets_cents INTEGER NOT NULL,
  debt_cents INTEGER NOT NULL,
  income_cents INTEGER NOT NULL,
  expenses_cents INTEGER NOT NULL,
  savings_cents INTEGER NOT NULL,
  captured_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK (
    (scope_type = 'family' AND scope_id IS NULL)
    OR (scope_type = 'person' AND scope_id IS NOT NULL)
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_wealth_snapshots_family_month
ON wealth_snapshots(month)
WHERE scope_type = 'family';

CREATE UNIQUE INDEX IF NOT EXISTS idx_wealth_snapshots_person_month
ON wealth_snapshots(scope_id, month)
WHERE scope_type = 'person';
