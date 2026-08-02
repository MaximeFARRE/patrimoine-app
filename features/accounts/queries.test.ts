import Database from 'better-sqlite3';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';

import { getAccountDetailPageData, getAccountsPageData } from './queries';

describe('accounts queries', () => {
  let db: Database.Database;

  beforeAll(() => {
    db = new Database(':memory:');
    const schema = readFileSync(join(process.cwd(), 'lib', 'db', 'schema.sql'), 'utf8');
    db.exec(schema);
    globalThis.patrimoineDb = db;

    // Seed some base data
    db.prepare("INSERT INTO persons (id, display_name) VALUES (1, 'Famille')").run();
  });

  it('returns null for non-existent accounts', () => {
    const data = getAccountDetailPageData(9999);
    expect(data).toBeNull();
  });

  it('retrieves detailed account data correctly', () => {
    // Insert account
    db.prepare(
      `
      INSERT INTO accounts (id, person_id, name, account_type, currency, institution, opening_balance_cents)
      VALUES (42, 1, 'Compte Courant Test', 'checking', 'EUR', 'Boursorama', 100000)
    `
    ).run();

    // Insert transactions
    db.prepare(
      `
      INSERT INTO transactions (account_id, person_id, booked_at, label, category, direction, amount_cents)
      VALUES 
        (42, 1, '2026-05-10', 'Salaire', 'Salaire', 'inflow', 200000),
        (42, 1, '2026-05-12', 'Courses', 'Alimentation', 'outflow', 50000),
        (42, 1, '2026-05-15', 'Non classé', 'Non classe', 'outflow', 10000)
    `
    ).run();

    const data = getAccountDetailPageData(42);
    expect(data).not.toBeNull();
    if (!data) return;

    // Validate account info
    expect(data.account).toEqual({
      id: 42,
      name: 'Compte Courant Test',
      type: 'checking',
      currency: 'EUR',
      institution: 'Boursorama',
      openingBalanceCents: 100000,
      openingBalanceEurCents: 100000,
      balanceCents: 240000, // 100000 + 200000 - 50000 - 10000
      nativeBalanceCents: 240000,
      transactionCount: 3,
      latestTransactionDate: '2026-05-15',
      cashBalanceCents: null,
      nativeCashBalanceCents: null,
      interestRateAnnual: null,
      fxRate: 1,
      fxRateDate: expect.any(String),
      isFxMissing: false,
      ownerships: [{ personId: 1, displayName: 'Famille', ownershipPct: 100 }],
    });

    // Validate transactions list (sorted DESC by bookedAt)
    expect(data.transactions).toHaveLength(3);
    expect(data.transactions[0].label).toBe('Non classé');
    expect(data.transactions[0].category).toBe('Non classe');
    expect(data.transactions[2].label).toBe('Salaire');

    // Validate monthly balances (should end at anchor month '2026-05' and go back 12 months)
    expect(data.monthlyBalances).toHaveLength(12);
    const lastMonthBalance = data.monthlyBalances.at(-1);
    expect(lastMonthBalance?.month).toBe('2026-05');
    expect(lastMonthBalance?.balanceCents).toBe(240000);

    // Validate quality issues
    // Should have 'uncategorized-transactions' issue since one category is 'Non classe'
    const uncategorizedIssue = data.qualityIssues.find(
      (issue) => issue.id === 'uncategorized-transactions'
    );
    expect(uncategorizedIssue).toBeDefined();
    expect(uncategorizedIssue?.severity).toBe('high');
  });

  it('calculates hybrid balance for brokerage accounts correctly', () => {
    // 1. Insert asset
    db.prepare(
      `
      INSERT INTO assets (id, symbol, name, asset_type, currency)
      VALUES (101, 'AAPL', 'Apple Inc.', 'action', 'USD')
    `
    ).run();

    // 2. Insert price for AAPL: 150 USD on 2026-06-01
    db.prepare(
      `
      INSERT INTO prices (asset_id, date, price_cents, currency, source)
      VALUES (101, '2026-06-01', 15000, 'USD', 'test')
    `
    ).run();

    // 3. Insert FX rate USD/EUR: 0.9 on 2026-06-01
    db.prepare(
      `
      INSERT INTO fx_rates (base_ccy, quote_ccy, asof, rate)
      VALUES ('USD', 'EUR', '2026-06-01', 0.9)
    `
    ).run();

    // 4. Insert brokerage account
    db.prepare(
      `
      INSERT INTO accounts (id, person_id, name, account_type, currency, institution, opening_balance_cents)
      VALUES (43, 1, 'CTO Test', 'brokerage', 'EUR', 'Revolut', 100000)
    `
    ).run();

    // 5. Insert buy transaction of 10 AAPL @ 150 USD, fee = 10 USD
    // Cash outflow = 10 * 150 * 0.9 (EUR) + 10 * 0.9 = 1350 + 9 = 1359 EUR (135900 cents)
    db.prepare(
      `
      INSERT INTO transactions (
        account_id, person_id, booked_at, label, category, direction, amount_cents,
        transaction_type, asset_id, quantity, unit_price_cents, fees_cents
      )
      VALUES (
        43, 1, '2026-06-01', 'Achat AAPL', 'Investissement', 'outflow', 135900,
        'ACHAT', 101, 10, 15000, 1000
      )
    `
    ).run();

    // Total book cash balance = 100000 (opening) - 135900 (outflow) = -35900 cents (Negative cash pocket)
    // Securities market value = 10 AAPL * 150 USD * 0.9 = 1350 USD * 0.9 = 1215 EUR (121500 cents)
    // Hybrid balance = -35900 + 121500 = 85600 cents (856 EUR)

    const data = getAccountDetailPageData(43);
    expect(data).not.toBeNull();
    if (!data) return;

    expect(data.account.cashBalanceCents).toBe(-35900);
    expect(data.account.balanceCents).toBe(99100);
  });

  it('supports scoped querying of account details', () => {
    // Insert another person
    db.prepare("INSERT INTO persons (id, display_name) VALUES (2, 'Personne 2')").run();

    // Insert account belonging to Person 2
    db.prepare(
      `
      INSERT INTO accounts (id, person_id, name, account_type, currency, institution, opening_balance_cents)
      VALUES (44, 2, 'Compte Perso 2', 'checking', 'EUR', 'Boursorama', 50000)
    `
    ).run();

    // Query account 42 (belongs to Person 1) with family scope
    const familyData = getAccountDetailPageData(42, { type: 'family' });
    expect(familyData).not.toBeNull();
    expect(familyData?.account.id).toBe(42);

    // Query account 42 with person 1 scope
    const person1Data = getAccountDetailPageData(42, { type: 'person', personId: 1 });
    expect(person1Data).not.toBeNull();
    expect(person1Data?.account.id).toBe(42);

    // Query account 42 with person 2 scope -> should return null
    const person2Data = getAccountDetailPageData(42, { type: 'person', personId: 2 });
    expect(person2Data).toBeNull();

    // Query account 44 (belongs to Person 2) with person 1 scope -> should return null
    const wrongData = getAccountDetailPageData(44, { type: 'person', personId: 1 });
    expect(wrongData).toBeNull();

    // Query account 44 with person 2 scope -> should succeed and allAccounts should only list accounts of person 2
    const correctData = getAccountDetailPageData(44, { type: 'person', personId: 2 });
    expect(correctData).not.toBeNull();
    expect(correctData?.account.id).toBe(44);

    // Since we inserted accounts 42, 43, 44:
    // account 42 -> person 1
    // account 43 -> person 1
    // account 44 -> person 2
    // If scope is person 2, only account 44 should be returned in `allAccounts` list
    expect(correctData?.accounts).toHaveLength(1);
    expect(correctData?.accounts[0].id).toBe(44);
  });

  it('shows the same shared account at each personal quote-part', () => {
    db.prepare("INSERT OR IGNORE INTO persons(id, display_name) VALUES (2, 'Personne 2')").run();
    db.prepare(
      'INSERT INTO account_ownerships(account_id, person_id, ownership_pct) VALUES (42, 1, 50), (42, 2, 50)'
    ).run();

    const family = getAccountDetailPageData(42, { type: 'family' });
    const person1 = getAccountDetailPageData(42, { type: 'person', personId: 1 });
    const person2 = getAccountDetailPageData(42, { type: 'person', personId: 2 });

    expect(person1?.account.balanceCents).toBe(
      Math.round((family!.account.balanceCents * 50) / 100)
    );
    expect(person2?.account.balanceCents).toBe(person1?.account.balanceCents);
  });

  it('keeps a foreign account in native currency and values it with the latest known rate', () => {
    db.prepare(
      `
      INSERT INTO accounts (id, person_id, name, account_type, currency, institution, opening_balance_cents)
      VALUES (45, 1, 'Revolut USD', 'savings', 'USD', 'Revolut', 10000)
      `
    ).run();
    db.prepare(
      `
      INSERT INTO transactions(account_id, person_id, booked_at, label, category, direction, amount_cents)
      VALUES (45, 1, '2026-06-15', 'Interest paid', 'Interest income', 'inflow', 1000)
      `
    ).run();
    db.prepare(
      `
      INSERT OR REPLACE INTO fx_rates(base_ccy, quote_ccy, asof, rate)
      VALUES ('USD', 'EUR', '2026-06-01', 0.9), ('USD', 'EUR', '2026-08-01', 0.8)
      `
    ).run();

    const detail = getAccountDetailPageData(45);
    const accountsPage = getAccountsPageData();
    const listItem = accountsPage.accounts.find((account) => account.id === 45);

    expect(detail?.account).toMatchObject({
      currency: 'USD',
      nativeBalanceCents: 11000,
      balanceCents: 8800,
      fxRate: 0.8,
      fxRateDate: '2026-08-01',
      isFxMissing: false,
    });
    expect(detail?.monthlyBalances.at(-1)?.balanceCents).toBe(9900);
    expect(detail?.interestSummary).toMatchObject({
      receivedNativeCents: 1000,
      receivedEurCents: 900,
    });
    expect(detail?.interestSummary?.realizedAnnualRate).toBeGreaterThan(0);
    expect(listItem).toMatchObject({ nativeBalanceCents: 11000, balanceCents: 8800 });
    expect(accountsPage.currencyExposure.find((item) => item.currency === 'USD')).toMatchObject({
      nativeBalanceCents: 11000,
      eurValueCents: 8800,
      isFxMissing: false,
    });
    expect(accountsPage.fxDownTenPercentImpactCents).toBe(880);
  });

  it('flags a foreign balance when no rate is available', () => {
    db.prepare(
      `
      INSERT INTO accounts (id, person_id, name, account_type, currency, institution, opening_balance_cents)
      VALUES (46, 1, 'Revolut CHF', 'savings', 'CHF', 'Revolut', 25000)
      `
    ).run();

    const account = getAccountsPageData().accounts.find((item) => item.id === 46);

    expect(account).toMatchObject({
      nativeBalanceCents: 25000,
      balanceCents: 0,
      fxRate: null,
      isFxMissing: true,
    });
  });
});
