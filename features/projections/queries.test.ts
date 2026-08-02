import Database from 'better-sqlite3';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';

import { getProjectionsPageData } from './queries';

describe('projections queries', () => {
  beforeEach(() => {
    const db = new Database(':memory:');
    const schema = readFileSync(join(process.cwd(), 'lib', 'db', 'schema.sql'), 'utf8');
    db.exec(schema);
    globalThis.patrimoineDb = db;

    db.prepare("INSERT INTO persons (id, display_name) VALUES (1, 'Alice'), (2, 'Bob')").run();
    db.prepare(
      `
      INSERT INTO accounts (id, person_id, name, account_type, currency, opening_balance_cents)
      VALUES
        (1, 1, 'Compte Alice', 'checking', 'EUR', 100000),
        (2, 1, 'Credit Alice', 'loan', 'EUR', -500000),
        (3, 2, 'Compte Bob', 'checking', 'EUR', 300000),
        (4, 2, 'Credit Bob', 'loan', 'EUR', -700000)
    `
    ).run();
    db.prepare(
      `
      INSERT INTO transactions (account_id, person_id, booked_at, label, category, direction, amount_cents)
      VALUES
        (1, 1, '2026-06-01', 'Salaire Alice', 'Revenus', 'inflow', 400000),
        (1, 1, '2026-06-02', 'Loyer Alice', 'Logement', 'outflow', 120000),
        (3, 2, '2026-06-01', 'Salaire Bob', 'Revenus', 'inflow', 300000)
    `
    ).run();
    db.prepare(
      `
      INSERT INTO credits (
        account_id, person_id, capital_cents, rate_annual, duration_months, date_start, insurance_monthly_cents
      )
      VALUES
        (2, 1, 500000, 2.0, 120, '2026-01-01', 1000),
        (4, 2, 700000, 3.0, 180, '2026-01-01', 1500)
    `
    ).run();

    db.prepare(
      `
      INSERT INTO financial_goals (
        id, name, scope_type, scope_id, category, target_amount_cents, current_amount_cents, target_date, priority, status
      )
      VALUES
        (1, 'Achat Voiture Alice', 'person', 1, 'Achat', 1000000, 200000, '2027-06', 'high', 'active'),
        (2, 'Projet Famille', 'family', NULL, 'Projet', 5000000, 1000000, '2028-12', 'medium', 'active'),
        (3, 'Achat Bob', 'person', 2, 'Achat', 1500000, 500000, '2029-01', 'low', 'active')
    `
    ).run();

    db.prepare(
      `
      INSERT INTO projection_scenarios (
        id, name, scope_type, scope_id, is_default, return_liquidites_pct, return_bourse_pct, return_immobilier_pct, return_pe_pct, return_entreprises_pct,
        vol_liquidites_pct, vol_bourse_pct, vol_immobilier_pct, vol_pe_pct, vol_entreprises_pct, vol_crypto_pct,
        inflation_pct, income_growth_pct, expense_growth_pct, fire_multiple, savings_factor
      )
      VALUES
        (1, 'Scenario Alice', 'person', 1, 1, 2.0, 7.0, 3.0, 10.0, 5.0, 1.0, 15.0, 5.0, 20.0, 15.0, 50.0, 2.0, 1.0, 1.0, 25.0, 1.0),
        (2, 'Scenario Famille', 'family', NULL, 0, 1.5, 6.0, 2.5, 8.0, 4.0, 2.0, 18.0, 6.0, 22.0, 18.0, 60.0, 2.5, 0.5, 1.5, 27.0, 0.9)
    `
    ).run();

    // Seed private assets
    db.prepare(
      `
      INSERT INTO private_assets (id, name, asset_type, currency)
      VALUES (1, 'Maison Biarritz', 'real_estate', 'EUR')
    `
    ).run();
    db.prepare(
      'INSERT INTO private_asset_owners (asset_id, person_id, ownership_pct) VALUES (1, 1, 50), (1, 2, 50)'
    ).run();
    db.prepare(
      "INSERT INTO private_asset_valuations (asset_id, valuation_date, value_cents) VALUES (1, '2026-06-01', 50000000)"
    ).run(); // 500k €
  });

  it('initializes defaults for a scope and filters credits, goals, and scenarios by person', () => {
    const alice = getProjectionsPageData({ type: 'person', personId: 1 }, 'Alice');

    expect(Object.keys(alice.presets).sort()).toEqual(['optimiste', 'pessimiste', 'realiste']);
    expect(alice.credits.map((credit) => credit.account_name)).toEqual(['Credit Alice']);
    expect(alice.base.currentCash).toBe(3800);
    expect(alice.base.currentCredits).toBe(5000);
    expect(alice.base.currentRealEstate).toBe(250000);
    expect(alice.base.currentNetWorth).toBe(248800);
    expect(alice.base.currentSavingsPerYear).toBe(2800 * 12);
    expect(alice.base.currentIncomePerYear).toBe(4000 * 12);
    expect(alice.base.currentExpensesPerYear).toBe(1200 * 12);
    expect(alice.startMilestoneProgress.currentMilestone.level).toBe(5);

    // Goals check
    expect(alice.goals.map((g) => g.name)).toEqual(['Achat Voiture Alice']);
    expect(alice.goals[0].progress.remainingCents).toBe(800000);

    // Scenarios check
    expect(alice.scenarios.map((s) => s.name)).toEqual(['Scenario Alice']);
    expect(alice.scenarios[0].isDefault).toBe(true);
  });

  it('aggregates family account balances, credits, goals, and scenarios', () => {
    const family = getProjectionsPageData({ type: 'family' }, 'Famille complete');

    expect(family.credits.map((credit) => credit.account_name).sort()).toEqual([
      'Credit Alice',
      'Credit Bob',
    ]);
    expect(family.base.currentCash).toBe(9800);
    expect(family.base.currentCredits).toBe(12000);
    expect(family.base.currentRealEstate).toBe(500000);
    expect(family.base.currentNetWorth).toBe(497800);
    expect(family.base.currentIncomePerYear).toBe(7000 * 12);
    expect(family.base.currentExpensesPerYear).toBe(1200 * 12);

    // Goals check
    expect(family.goals.map((g) => g.name)).toEqual(['Projet Famille']);

    // Scenarios check
    expect(family.scenarios.map((s) => s.name)).toEqual(['Scenario Famille']);
  });

  it('weights the same credit independently in both personal scopes', () => {
    const db = globalThis.patrimoineDb!;
    db.prepare(
      'INSERT INTO account_ownerships(account_id, person_id, ownership_pct) VALUES (2, 1, 50), (2, 2, 50)'
    ).run();

    const alice = getProjectionsPageData({ type: 'person', personId: 1 }, 'Alice');
    const bob = getProjectionsPageData({ type: 'person', personId: 2 }, 'Bob');
    const family = getProjectionsPageData({ type: 'family' }, 'Famille');

    expect(alice.credits.find((credit) => credit.account_id === 2)?.capital_cents).toBe(250000);
    expect(bob.credits.find((credit) => credit.account_id === 2)?.capital_cents).toBe(250000);
    expect(family.credits.find((credit) => credit.account_id === 2)?.capital_cents).toBe(500000);
  });
});
