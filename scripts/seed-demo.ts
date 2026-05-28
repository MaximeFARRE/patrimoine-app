import { getDatabasePath, getDb } from "@/lib/db/client";
import { migrateDatabase } from "@/lib/db/migrations";

migrateDatabase();

const db = getDb();

const seed = db.transaction(() => {
  db.exec(`
    DELETE FROM import_rows;
    DELETE FROM transactions;
    DELETE FROM import_batches;
    DELETE FROM accounts;
    DELETE FROM persons;
  `);

  const person = db
    .prepare("INSERT INTO persons(display_name) VALUES (?)")
    .run("Famille Demo");

  const personId = Number(person.lastInsertRowid);

  const insertAccount = db.prepare(`
    INSERT INTO accounts(person_id, name, account_type, currency, institution, opening_balance_cents)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const checking = insertAccount.run(personId, "Compte courant", "checking", "EUR", "Banque Demo", 420_000);
  const savings = insertAccount.run(personId, "Livret", "savings", "EUR", "Banque Demo", 8_500_000);
  const broker = insertAccount.run(personId, "CTO", "brokerage", "EUR", "Courtier Demo", 24_000_000);
  const mortgage = insertAccount.run(personId, "Credit immobilier", "loan", "EUR", "Banque Demo", -180_000_000);

  const insertTransaction = db.prepare(`
    INSERT INTO transactions(account_id, person_id, booked_at, label, category, direction, amount_cents, source)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'demo')
  `);

  const checkingId = Number(checking.lastInsertRowid);
  const savingsId = Number(savings.lastInsertRowid);
  const brokerId = Number(broker.lastInsertRowid);
  const mortgageId = Number(mortgage.lastInsertRowid);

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
    [mortgageId, "2026-02-28", "Mensualite credit", "Credit", "outflow", 1_050_00],
  ] as const;

  for (const row of rows) {
    insertTransaction.run(row[0], personId, row[1], row[2], row[3], row[4], row[5]);
  }
});

seed();
console.log(`Demo data seeded in ${getDatabasePath()}`);
