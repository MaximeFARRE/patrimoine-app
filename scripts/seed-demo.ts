import { getDatabasePath, getDb } from "@/lib/db/client";
import { migrateDatabase } from "@/lib/db/migrations";
import { PRESET_DEFAULTS } from "@/lib/domain/projections";

migrateDatabase();

const db = getDb();

const seed = db.transaction(() => {
  db.exec(`
    DELETE FROM import_rows;
    DELETE FROM transactions;
    DELETE FROM import_batches;
    DELETE FROM accounts;
    DELETE FROM credits;
    DELETE FROM simulation_preset_settings;
    DELETE FROM persons;
  `);

  const person = db
    .prepare("INSERT INTO persons(display_name) VALUES (?)")
    .run("Famille Demo");

  const personId = Number(person.lastInsertRowid);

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

  const insertAccount = db.prepare(`
    INSERT INTO accounts(person_id, name, account_type, currency, institution, opening_balance_cents)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const checking = insertAccount.run(personId, "Compte courant", "checking", "EUR", "Banque Demo", 420_000);
  const savings = insertAccount.run(personId, "Livret", "savings", "EUR", "Banque Demo", 8_500_000);
  const broker = insertAccount.run(personId, "CTO", "brokerage", "EUR", "Courtier Demo", 24_000_000);
  insertAccount.run(personId, "Credit immobilier", "loan", "EUR", "Banque Demo", -18_000_000);

  const insertTransaction = db.prepare(`
    INSERT INTO transactions(account_id, person_id, booked_at, label, category, direction, amount_cents, source)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'demo')
  `);

  const checkingId = Number(checking.lastInsertRowid);
  const savingsId = Number(savings.lastInsertRowid);
  const brokerId = Number(broker.lastInsertRowid);
  const rows = [
    [checkingId, "2026-01-02", "Salaire", "Revenus", "inflow", 5_200_00],
    [checkingId, "2026-01-03", "Courses", "Vie courante", "outflow", 680_00],
    [checkingId, "2026-01-05", "Loyer", "Logement", "outflow", 1_450_00],
    [checkingId, "2026-01-10", "Restaurant", "Loisirs", "outflow", 120_00],
    [checkingId, "2026-02-02", "Salaire", "Revenus", "inflow", 5_200_00],
    [checkingId, "2026-02-04", "Courses", "Vie courante", "outflow", 710_00],
    [checkingId, "2026-02-15", "Virement epargne", "Epargne", "outflow", 1_200_00],
    [savingsId, "2026-02-15", "Virement entrant", "Epargne", "inflow", 1_200_00],
    [brokerId, "2026-02-20", "Dividende ETF", "Revenus passifs", "inflow", 96_00],
    [checkingId, "2026-02-28", "Mensualite credit", "Credit", "outflow", 1_050_00],
  ] as const;

  for (const row of rows) {
    insertTransaction.run(row[0], personId, row[1], row[2], row[3], row[4], row[5]);
  }
});

seed();
console.log(`Demo data seeded in ${getDatabasePath()}`);
