import Database from 'better-sqlite3';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { saveCreditAction, savePresetAction } from './actions';

vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
}));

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
