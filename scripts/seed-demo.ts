import { getDatabasePath, getDb } from '@/lib/db/client';
import { migrateDatabase } from '@/lib/db/migrations';
import { PRESET_DEFAULTS } from '@/lib/domain/projections';

migrateDatabase();

const db = getDb();

const seed = db.transaction(() => {
  // Clear all existing data
  db.exec(`
    DELETE FROM private_asset_valuations;
    DELETE FROM private_asset_owners;
    DELETE FROM private_assets;
    DELETE FROM projection_scenarios;
    DELETE FROM financial_goals;
    DELETE FROM external_account_mappings;
    DELETE FROM category_mappings;
    DELETE FROM import_rows;
    DELETE FROM transactions;
    DELETE FROM import_batches;
    DELETE FROM credits;
    DELETE FROM simulation_preset_settings;
    DELETE FROM accounts;
    DELETE FROM asset_splits;
    DELETE FROM prices;
    DELETE FROM fx_rates;
    DELETE FROM asset_market_data;
    DELETE FROM assets;
    DELETE FROM persons;
  `);

  // Create demo person
  const person = db.prepare('INSERT INTO persons(display_name) VALUES (?)').run('Famille Demo');

  const personId = Number(person.lastInsertRowid);

  // Insert simulation preset defaults
  const insertPreset = db.prepare(`
    INSERT INTO simulation_preset_settings (
      scope_type, scope_id, preset,
      return_liquidites_pct, return_bourse_pct, return_immobilier_pct, return_pe_pct, return_entreprises_pct,
      vol_liquidites_pct, vol_bourse_pct, vol_immobilier_pct, vol_pe_pct, vol_entreprises_pct, vol_crypto_pct,
      inflation_pct, income_growth_pct, expense_growth_pct, fire_multiple, savings_factor
    ) VALUES ('person', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const [preset, defaults] of Object.entries(PRESET_DEFAULTS)) {
    insertPreset.run(
      personId,
      preset,
      defaults.returnLiquiditesPct,
      defaults.returnBoursePct,
      defaults.returnImmobilierPct,
      defaults.returnPePct,
      defaults.returnEntreprisesPct,
      defaults.volLiquiditesPct,
      defaults.volBoursePct,
      defaults.volImmobilierPct,
      defaults.volPePct,
      defaults.volEntreprisesPct,
      defaults.volCryptoPct,
      defaults.inflationPct,
      defaults.incomeGrowthPct,
      defaults.expenseGrowthPct,
      defaults.fireMultiple,
      defaults.savingsFactor
    );
  }

  // Create accounts
  const insertAccount = db.prepare(`
    INSERT INTO accounts(person_id, name, account_type, currency, institution, opening_balance_cents)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const checking = insertAccount.run(
    personId,
    'Compte courant',
    'checking',
    'EUR',
    'Banque Demo',
    420_000
  );
  const savings = insertAccount.run(
    personId,
    'Livret A',
    'savings',
    'EUR',
    'Banque Demo',
    8_500_000
  );
  const broker = insertAccount.run(
    personId,
    'PEA & CTO',
    'brokerage',
    'EUR',
    'Courtier Demo',
    24_000_000
  );
  const loan = insertAccount.run(
    personId,
    'Crédit Immobilier',
    'loan',
    'EUR',
    'Banque Demo',
    -18_000_000
  );

  const checkingId = Number(checking.lastInsertRowid);
  const savingsId = Number(savings.lastInsertRowid);
  const brokerId = Number(broker.lastInsertRowid);
  const loanId = Number(loan.lastInsertRowid);

  db.prepare(
    `
    INSERT INTO credits (
      account_id,
      person_id,
      capital_cents,
      rate_annual,
      duration_months,
      date_start,
      insurance_monthly_cents
    )
    VALUES (?, ?, ?, ?, ?, ?, ?)
    `
  ).run(loanId, personId, 18_000_000, 2.1, 240, '2026-01-01', 32_00);

  // Insert mock assets
  const insertAsset = db.prepare(`
    INSERT INTO assets(symbol, name, asset_type, currency)
    VALUES (?, ?, ?, ?)
  `);

  const aaplRes = insertAsset.run('AAPL', 'Apple Inc.', 'action', 'USD');
  const cw8Res = insertAsset.run('CW8', 'Amundi MSCI World UCITS ETF', 'etf', 'EUR');
  const btcRes = insertAsset.run('BTC', 'Bitcoin', 'crypto', 'USD');

  const aaplId = Number(aaplRes.lastInsertRowid);
  const cw8Id = Number(cw8Res.lastInsertRowid);
  const btcId = Number(btcRes.lastInsertRowid);

  // Insert mock prices
  const insertPrice = db.prepare(`
    INSERT INTO prices(asset_id, date, price_cents, currency, source)
    VALUES (?, ?, ?, ?, 'demo')
  `);

  // AAPL (USD)
  insertPrice.run(aaplId, '2026-01-02', 175_50, 'USD');
  insertPrice.run(aaplId, '2026-02-15', 182_20, 'USD');
  insertPrice.run(aaplId, '2026-05-29', 190_60, 'USD');

  // CW8 (EUR)
  insertPrice.run(cw8Id, '2026-01-02', 430_00, 'EUR');
  insertPrice.run(cw8Id, '2026-02-15', 442_50, 'EUR');
  insertPrice.run(cw8Id, '2026-05-29', 465_10, 'EUR');

  // BTC (USD)
  insertPrice.run(btcId, '2026-01-02', 45000_00, 'USD');
  insertPrice.run(btcId, '2026-02-15', 48500_00, 'USD');
  insertPrice.run(btcId, '2026-05-29', 62000_00, 'USD');

  // Insert FX rates (USD/EUR)
  const insertFxRate = db.prepare(`
    INSERT INTO fx_rates(base_ccy, quote_ccy, asof, rate)
    VALUES (?, ?, ?, ?)
  `);

  insertFxRate.run('USD', 'EUR', '2026-01-02', 0.91);
  insertFxRate.run('USD', 'EUR', '2026-02-15', 0.92);
  insertFxRate.run('USD', 'EUR', '2026-05-29', 0.935);

  // Insert basic cashflow transactions
  const insertTransaction = db.prepare(`
    INSERT INTO transactions(account_id, person_id, booked_at, label, category, direction, amount_cents, source)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'demo')
  `);

  const basicTxRows = [
    [checkingId, '2026-01-02', 'Salaire', 'Revenus', 'inflow', 5_200_00],
    [checkingId, '2026-01-03', 'Courses', 'Vie courante', 'outflow', 680_00],
    [checkingId, '2026-01-05', 'Loyer', 'Logement', 'outflow', 1_450_00],
    [checkingId, '2026-01-10', 'Restaurant', 'Loisirs', 'outflow', 120_00],
    [checkingId, '2026-02-02', 'Salaire', 'Revenus', 'inflow', 5_200_00],
    [checkingId, '2026-02-04', 'Courses', 'Vie courante', 'outflow', 710_00],
    [checkingId, '2026-02-15', 'Virement épargne', 'Epargne', 'outflow', 1_200_00],
    [savingsId, '2026-02-15', 'Virement entrant Livret', 'Epargne', 'inflow', 1_200_00],
    [checkingId, '2026-02-28', 'Mensualité crédit', 'Credit', 'outflow', 1_050_00],
    [loanId, '2026-02-28', 'Remboursement capital crédit', 'Credit', 'inflow', 780_00],
  ] as const;

  for (const row of basicTxRows) {
    insertTransaction.run(row[0], personId, row[1], row[2], row[3], row[4], row[5]);
  }

  // Insert portfolio-specific transactions
  const insertPortfolioTransaction = db.prepare(`
    INSERT INTO transactions(
      account_id, person_id, booked_at, label, category, direction, amount_cents,
      transaction_type, asset_id, quantity, unit_price_cents, fees_cents, source
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'demo')
  `);

  // AAPL ACHAT on 2026-01-02: 15 shares @ 175.50 USD. Cash outflow in EUR = 15 * 175.50 * 0.91 + 15 * 0.91 (approx 2409.00 EUR)
  insertPortfolioTransaction.run(
    brokerId,
    personId,
    '2026-01-02',
    'Achat 15 AAPL @ 175.50 USD',
    'Epargne',
    'outflow',
    2409_00,
    'ACHAT',
    aaplId,
    15,
    175_50,
    15_00
  );

  // AAPL DIVIDENDE on 2026-02-15: Cash inflow in EUR = 25.00 EUR
  insertPortfolioTransaction.run(
    brokerId,
    personId,
    '2026-02-15',
    'Dividendes Apple Inc.',
    'Revenus passifs',
    'inflow',
    25_00,
    'DIVIDENDE',
    aaplId,
    null,
    null,
    0
  );

  // CW8 ACHAT on 2026-01-02: 30 units @ 430.00 EUR. Cash outflow in EUR = 30 * 430.00 + 10.00 (12910.00 EUR)
  insertPortfolioTransaction.run(
    brokerId,
    personId,
    '2026-01-02',
    'Achat 30 CW8 @ 430.00 EUR',
    'Epargne',
    'outflow',
    12910_00,
    'ACHAT',
    cw8Id,
    30,
    430_00,
    10_00
  );

  // CW8 VENTE on 2026-02-15: 5 units @ 442.50 EUR. Cash inflow in EUR = 5 * 442.50 - 5.00 (2207.50 EUR)
  insertPortfolioTransaction.run(
    brokerId,
    personId,
    '2026-02-15',
    'Vente 5 CW8 @ 442.50 EUR',
    'Flux financiers',
    'inflow',
    2207_50,
    'VENTE',
    cw8Id,
    5,
    442_50,
    5_00
  );

  // BTC ACHAT on 2026-01-02: 0.1 BTC @ 45000 USD. Cash outflow in EUR = 0.1 * 45000 * 0.91 + 50 * 0.91 (approx 4140.00 EUR)
  insertPortfolioTransaction.run(
    brokerId,
    personId,
    '2026-01-02',
    'Achat 0.1 BTC @ 45000 USD',
    'Epargne',
    'outflow',
    4140_00,
    'ACHAT',
    btcId,
    0.1,
    45000_00,
    50_00
  );
});

seed();
console.log(`Demo data seeded in ${getDatabasePath()}`);
