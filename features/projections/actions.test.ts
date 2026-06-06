import Database from 'better-sqlite3';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  saveCreditAction,
  savePresetAction,
  saveGoalAction,
  deleteGoalAction,
  saveScenarioAction,
  deleteScenarioAction,
  setDefaultScenarioAction,
} from './actions';

vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
}));

interface TestGoal {
  id: number;
  name: string;
  scope_type: string;
  scope_id: number | null;
  category: string;
  target_amount_cents: number;
  current_amount_cents: number;
  target_date: string;
  priority: string;
  status: string;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

interface TestScenario {
  id: number;
  name: string;
  scope_type: string;
  scope_id: number | null;
  is_default: number;
  return_liquidites_pct: number;
  return_bourse_pct: number;
  return_immobilier_pct: number;
  return_pe_pct: number;
  return_entreprises_pct: number;
  vol_liquidites_pct: number;
  vol_bourse_pct: number;
  vol_immobilier_pct: number;
  vol_pe_pct: number;
  vol_entreprises_pct: number;
  vol_crypto_pct: number;
  inflation_pct: number;
  income_growth_pct: number;
  expense_growth_pct: number;
  fire_multiple: number;
  savings_factor: number;
  override_savings: number | null;
  override_goal: number | null;
  created_at: string;
  updated_at: string;
}

describe('projections server actions', () => {
  let db: Database.Database;

  beforeEach(() => {
    db = new Database(':memory:');
    const schema = readFileSync(join(process.cwd(), 'lib', 'db', 'schema.sql'), 'utf8');
    db.exec(schema);
    globalThis.patrimoineDb = db;

    db.prepare("INSERT INTO persons (id, display_name) VALUES (1, 'Alice')").run();
    db.prepare(
      `
      INSERT INTO accounts (id, person_id, name, account_type, currency, opening_balance_cents)
      VALUES (10, 1, 'Credit Alice', 'loan', 'EUR', -1000000)
    `
    ).run();
  });

  it('saves and updates projection presets', async () => {
    await savePresetAction(basePreset({ returnBoursePct: 7 }));
    await savePresetAction(basePreset({ returnBoursePct: 8 }));

    const rows = db
      .prepare(
        `
        SELECT preset, return_bourse_pct
        FROM simulation_preset_settings
        WHERE scope_type = 'person' AND scope_id = 1
        `
      )
      .all();

    expect(rows).toEqual([{ preset: 'realiste', return_bourse_pct: 8 }]);
  });

  it('saves credit contracts on loan accounts', async () => {
    await saveCreditAction({
      accountId: 10,
      capitalCents: 1000000,
      rateAnnual: 2.4,
      durationMonths: 180,
      dateStart: '2026-01-01',
      insuranceMonthlyCents: 1200,
    });

    const row = db.prepare('SELECT account_id, person_id, rate_annual FROM credits').get();

    expect(row).toEqual({
      account_id: 10,
      person_id: 1,
      rate_annual: 2.4,
    });
  });

  it('saves, updates, and deletes financial goals', async () => {
    // 1. Create a goal
    await saveGoalAction({
      name: 'Achat Voiture',
      scopeType: 'person',
      scopeId: 1,
      category: 'Achat',
      targetAmountCents: 1000000,
      currentAmountCents: 200000,
      targetDate: '2027-06',
      priority: 'high',
      status: 'active',
    });

    let goals = db.prepare('SELECT * FROM financial_goals').all() as TestGoal[];
    expect(goals.length).toBe(1);
    expect(goals[0].name).toBe('Achat Voiture');
    expect(goals[0].target_amount_cents).toBe(1000000);

    // 2. Update the goal
    const goalId = goals[0].id;
    await saveGoalAction({
      id: goalId,
      name: 'Achat Voiture Mis à jour',
      scopeType: 'person',
      scopeId: 1,
      category: 'Achat',
      targetAmountCents: 1200000,
      currentAmountCents: 300000,
      targetDate: '2027-12',
      priority: 'medium',
      status: 'active',
    });

    goals = db.prepare('SELECT * FROM financial_goals').all() as TestGoal[];
    expect(goals.length).toBe(1);
    expect(goals[0].name).toBe('Achat Voiture Mis à jour');
    expect(goals[0].target_amount_cents).toBe(1200000);

    // 3. Delete the goal
    await deleteGoalAction(goalId);
    goals = db.prepare('SELECT * FROM financial_goals').all() as TestGoal[];
    expect(goals.length).toBe(0);
  });

  it('saves, updates, sets default, and deletes scenarios', async () => {
    const scBase = {
      scopeType: 'person' as const,
      scopeId: 1,
      isDefault: false,
      returnLiquiditesPct: 2,
      returnBoursePct: 7,
      returnImmobilierPct: 3,
      returnPePct: 8,
      returnEntreprisesPct: 4,
      volLiquiditesPct: 1,
      volBoursePct: 12,
      volImmobilierPct: 5,
      volPePct: 15,
      volEntreprisesPct: 10,
      volCryptoPct: 30,
      inflationPct: 2,
      incomeGrowthPct: 1,
      expenseGrowthPct: 1,
      fireMultiple: 25,
      savingsFactor: 1,
    };

    // 1. Save scenario 1
    await saveScenarioAction({
      name: 'Scenario A',
      ...scBase,
    });

    let scenarios = db.prepare('SELECT * FROM projection_scenarios').all() as TestScenario[];
    expect(scenarios.length).toBe(1);
    expect(scenarios[0].name).toBe('Scenario A');

    // 2. Save scenario 2 as default (which should clear other defaults)
    await saveScenarioAction({
      name: 'Scenario B',
      ...scBase,
      isDefault: true,
    });

    scenarios = db
      .prepare('SELECT * FROM projection_scenarios ORDER BY name ASC')
      .all() as TestScenario[];
    expect(scenarios.length).toBe(2);
    expect(scenarios[0].is_default).toBe(0); // Scenario A
    expect(scenarios[1].is_default).toBe(1); // Scenario B

    // 3. Update Scenario A to be default
    await saveScenarioAction({
      name: 'Scenario A',
      ...scBase,
      isDefault: true,
    });

    scenarios = db
      .prepare('SELECT * FROM projection_scenarios ORDER BY name ASC')
      .all() as TestScenario[];
    expect(scenarios[0].is_default).toBe(1); // Scenario A
    expect(scenarios[1].is_default).toBe(0); // Scenario B

    // 4. Set default via setDefaultScenarioAction
    await setDefaultScenarioAction(scenarios[1].id, 'person', 1);
    scenarios = db
      .prepare('SELECT * FROM projection_scenarios ORDER BY name ASC')
      .all() as TestScenario[];
    expect(scenarios[0].is_default).toBe(0); // Scenario A
    expect(scenarios[1].is_default).toBe(1); // Scenario B

    // 5. Delete Scenario B
    await deleteScenarioAction(scenarios[1].id);
    scenarios = db.prepare('SELECT * FROM projection_scenarios').all() as TestScenario[];
    expect(scenarios.length).toBe(1);
    expect(scenarios[0].name).toBe('Scenario A');
  });

  it('returns normalized validation errors', async () => {
    await expect(
      saveCreditAction({
        accountId: 10,
        capitalCents: 0,
        rateAnnual: 2.4,
        durationMonths: 180,
        dateStart: '2026-01-01',
        insuranceMonthlyCents: 1200,
      })
    ).rejects.toThrow('Champ invalide (capitalCents)');
  });
});

function basePreset(overrides: Partial<Parameters<typeof savePresetAction>[0]> = {}) {
  return {
    scopeType: 'person' as const,
    scopeId: 1,
    preset: 'realiste' as const,
    returnLiquiditesPct: 2,
    returnBoursePct: 7,
    returnImmobilierPct: 3,
    returnPePct: 8,
    returnEntreprisesPct: 4,
    volLiquiditesPct: 1,
    volBoursePct: 12,
    volImmobilierPct: 5,
    volPePct: 15,
    volEntreprisesPct: 10,
    volCryptoPct: 30,
    inflationPct: 2,
    incomeGrowthPct: 1,
    expenseGrowthPct: 1,
    fireMultiple: 25,
    savingsFactor: 1,
    ...overrides,
  };
}
