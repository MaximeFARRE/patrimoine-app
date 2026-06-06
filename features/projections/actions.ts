'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { getDb } from '../../lib/db/client';

const presetSchema = z.object({
  scopeType: z.enum(['family', 'person']),
  scopeId: z.number().nullable(),
  preset: z.enum(['pessimiste', 'realiste', 'optimiste']),
  returnLiquiditesPct: z.number().min(-100).max(100),
  returnBoursePct: z.number().min(-100).max(100),
  returnImmobilierPct: z.number().min(-100).max(100),
  returnPePct: z.number().min(-100).max(100),
  returnEntreprisesPct: z.number().min(-100).max(100),
  volLiquiditesPct: z.number().min(0).max(100),
  volBoursePct: z.number().min(0).max(100),
  volImmobilierPct: z.number().min(0).max(100),
  volPePct: z.number().min(0).max(100),
  volEntreprisesPct: z.number().min(0).max(100),
  volCryptoPct: z.number().min(0).max(100),
  inflationPct: z.number().min(-50).max(50),
  incomeGrowthPct: z.number().min(-50).max(50),
  expenseGrowthPct: z.number().min(-50).max(50),
  fireMultiple: z.number().min(1).max(100),
  savingsFactor: z.number().min(0).max(10),
});

export type SavePresetInput = z.infer<typeof presetSchema>;

function validationErrorMessage(error: z.ZodError): string {
  const firstIssue = error.issues[0];
  if (!firstIssue) {
    return 'Les données envoyées sont invalides.';
  }

  return `Champ invalide (${firstIssue.path.join('.') || 'formulaire'}) : ${firstIssue.message}`;
}

export async function savePresetAction(input: SavePresetInput) {
  const result = presetSchema.safeParse(input);
  if (!result.success) {
    throw new Error(validationErrorMessage(result.error));
  }

  const data = result.data;
  const db = getDb();
  const existingPreset = db
    .prepare(
      `
      SELECT id
      FROM simulation_preset_settings
      WHERE scope_type = ?
        AND preset = ?
        AND ${data.scopeId === null ? 'scope_id IS NULL' : 'scope_id = ?'}
    `
    )
    .get(
      ...(data.scopeId === null
        ? [data.scopeType, data.preset]
        : [data.scopeType, data.preset, data.scopeId])
    ) as { id: number } | undefined;

  const values = [
    data.returnLiquiditesPct,
    data.returnBoursePct,
    data.returnImmobilierPct,
    data.returnPePct,
    data.returnEntreprisesPct,
    data.volLiquiditesPct,
    data.volBoursePct,
    data.volImmobilierPct,
    data.volPePct,
    data.volEntreprisesPct,
    data.volCryptoPct,
    data.inflationPct,
    data.incomeGrowthPct,
    data.expenseGrowthPct,
    data.fireMultiple,
    data.savingsFactor,
  ];

  if (existingPreset) {
    db.prepare(
      `
      UPDATE simulation_preset_settings
      SET
        return_liquidites_pct = ?,
        return_bourse_pct = ?,
        return_immobilier_pct = ?,
        return_pe_pct = ?,
        return_entreprises_pct = ?,
        vol_liquidites_pct = ?,
        vol_bourse_pct = ?,
        vol_immobilier_pct = ?,
        vol_pe_pct = ?,
        vol_entreprises_pct = ?,
        vol_crypto_pct = ?,
        inflation_pct = ?,
        income_growth_pct = ?,
        expense_growth_pct = ?,
        fire_multiple = ?,
        savings_factor = ?
      WHERE id = ?
    `
    ).run(...values, existingPreset.id);

    revalidatePath('/projections');
    return { success: true };
  }

  db.prepare(
    `
    INSERT INTO simulation_preset_settings (
      scope_type, scope_id, preset,
      return_liquidites_pct, return_bourse_pct, return_immobilier_pct, return_pe_pct, return_entreprises_pct,
      vol_liquidites_pct, vol_bourse_pct, vol_immobilier_pct, vol_pe_pct, vol_entreprises_pct, vol_crypto_pct,
      inflation_pct, income_growth_pct, expense_growth_pct, fire_multiple, savings_factor
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `
  ).run(data.scopeType, data.scopeId, data.preset, ...values);

  revalidatePath('/projections');
  return { success: true };
}

const creditSchema = z.object({
  accountId: z.number(),
  capitalCents: z.number().positive(),
  rateAnnual: z.number().min(0).max(50),
  durationMonths: z.number().int().positive(),
  dateStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  insuranceMonthlyCents: z.number().min(0),
});

export type SaveCreditInput = z.infer<typeof creditSchema>;

export async function saveCreditAction(input: SaveCreditInput) {
  const result = creditSchema.safeParse(input);
  if (!result.success) {
    throw new Error(validationErrorMessage(result.error));
  }

  const data = result.data;
  const db = getDb();
  const account = db.prepare('SELECT person_id FROM accounts WHERE id = ?').get(data.accountId) as
    | { person_id: number }
    | undefined;

  if (!account) {
    throw new Error('Compte de crédit introuvable.');
  }

  db.prepare(
    `
    INSERT INTO credits (account_id, person_id, capital_cents, rate_annual, duration_months, date_start, insurance_monthly_cents)
    VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(account_id) DO UPDATE SET
      capital_cents = excluded.capital_cents,
      rate_annual = excluded.rate_annual,
      duration_months = excluded.duration_months,
      date_start = excluded.date_start,
      insurance_monthly_cents = excluded.insurance_monthly_cents
  `
  ).run(
    data.accountId,
    account.person_id,
    data.capitalCents,
    data.rateAnnual,
    data.durationMonths,
    data.dateStart,
    data.insuranceMonthlyCents
  );

  revalidatePath('/projections');
  return { success: true };
}

export async function deleteCreditAction(accountId: number) {
  const db = getDb();
  db.prepare('DELETE FROM credits WHERE account_id = ?').run(accountId);
  revalidatePath('/projections');
  return { success: true };
}

const goalSchema = z.object({
  id: z.number().optional(),
  name: z.string().min(1, "Le nom de l'objectif est requis"),
  scopeType: z.enum(['family', 'person']),
  scopeId: z.number().nullable(),
  category: z.string().min(1, 'La catégorie est requise'),
  targetAmountCents: z.number().nonnegative(),
  currentAmountCents: z.number().nonnegative().default(0),
  targetDate: z.string().regex(/^\d{4}-\d{2}$/, 'Le format de la date doit être YYYY-MM'),
  priority: z.enum(['high', 'medium', 'low']).default('medium'),
  status: z.enum(['active', 'achieved', 'paused', 'archived']).default('active'),
  notes: z.string().optional().nullable(),
});

export type SaveGoalInput = z.infer<typeof goalSchema>;

export async function saveGoalAction(input: SaveGoalInput) {
  const result = goalSchema.safeParse(input);
  if (!result.success) {
    throw new Error(validationErrorMessage(result.error));
  }

  const data = result.data;
  const db = getDb();

  if (data.id) {
    db.prepare(
      `
      UPDATE financial_goals
      SET
        name = ?,
        scope_type = ?,
        scope_id = ?,
        category = ?,
        target_amount_cents = ?,
        current_amount_cents = ?,
        target_date = ?,
        priority = ?,
        status = ?,
        notes = ?,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `
    ).run(
      data.name,
      data.scopeType,
      data.scopeId,
      data.category,
      data.targetAmountCents,
      data.currentAmountCents,
      data.targetDate,
      data.priority,
      data.status,
      data.notes || null,
      data.id
    );
  } else {
    db.prepare(
      `
      INSERT INTO financial_goals (
        name, scope_type, scope_id, category, target_amount_cents, current_amount_cents, target_date, priority, status, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `
    ).run(
      data.name,
      data.scopeType,
      data.scopeId,
      data.category,
      data.targetAmountCents,
      data.currentAmountCents,
      data.targetDate,
      data.priority,
      data.status,
      data.notes || null
    );
  }

  revalidatePath('/projections');
  return { success: true };
}

export async function deleteGoalAction(id: number) {
  const db = getDb();
  db.prepare('DELETE FROM financial_goals WHERE id = ?').run(id);
  revalidatePath('/projections');
  return { success: true };
}

const scenarioSchema = z.object({
  id: z.number().optional(),
  name: z.string().min(1, 'Le nom du scénario est requis'),
  scopeType: z.enum(['family', 'person']),
  scopeId: z.number().nullable(),
  isDefault: z.boolean().default(false),
  returnLiquiditesPct: z.number().min(-100).max(100),
  returnBoursePct: z.number().min(-100).max(100),
  returnImmobilierPct: z.number().min(-100).max(100),
  returnPePct: z.number().min(-100).max(100),
  returnEntreprisesPct: z.number().min(-100).max(100),
  volLiquiditesPct: z.number().min(0).max(100),
  volBoursePct: z.number().min(0).max(100),
  volImmobilierPct: z.number().min(0).max(100),
  volPePct: z.number().min(0).max(100),
  volEntreprisesPct: z.number().min(0).max(100),
  volCryptoPct: z.number().min(0).max(100),
  inflationPct: z.number().min(-50).max(50),
  incomeGrowthPct: z.number().min(-50).max(50),
  expenseGrowthPct: z.number().min(-50).max(50),
  fireMultiple: z.number().min(1).max(100),
  savingsFactor: z.number().min(0).max(10),
  overrideSavings: z.number().nullable().optional(),
  overrideGoal: z.number().nullable().optional(),
});

export type SaveScenarioInput = z.infer<typeof scenarioSchema>;

export async function saveScenarioAction(input: SaveScenarioInput) {
  const result = scenarioSchema.safeParse(input);
  if (!result.success) {
    throw new Error(validationErrorMessage(result.error));
  }

  const data = result.data;
  const db = getDb();

  const existing = db
    .prepare(
      `
      SELECT id FROM projection_scenarios
      WHERE scope_type = ? AND name = ? AND ${data.scopeId === null ? 'scope_id IS NULL' : 'scope_id = ?'}
    `
    )
    .get(
      ...(data.scopeId === null
        ? [data.scopeType, data.name]
        : [data.scopeType, data.name, data.scopeId])
    ) as { id: number } | undefined;

  const values = [
    data.name,
    data.scopeType,
    data.scopeId,
    data.isDefault ? 1 : 0,
    data.returnLiquiditesPct,
    data.returnBoursePct,
    data.returnImmobilierPct,
    data.returnPePct,
    data.returnEntreprisesPct,
    data.volLiquiditesPct,
    data.volBoursePct,
    data.volImmobilierPct,
    data.volPePct,
    data.volEntreprisesPct,
    data.volCryptoPct,
    data.inflationPct,
    data.incomeGrowthPct,
    data.expenseGrowthPct,
    data.fireMultiple,
    data.savingsFactor,
    data.overrideSavings !== undefined ? data.overrideSavings : null,
    data.overrideGoal !== undefined ? data.overrideGoal : null,
  ];

  db.transaction(() => {
    if (data.isDefault) {
      db.prepare(
        `
        UPDATE projection_scenarios
        SET is_default = 0
        WHERE scope_type = ? AND ${data.scopeId === null ? 'scope_id IS NULL' : 'scope_id = ?'}
      `
      ).run(...(data.scopeId === null ? [data.scopeType] : [data.scopeType, data.scopeId]));
    }

    if (existing) {
      db.prepare(
        `
        UPDATE projection_scenarios
        SET
          name = ?,
          scope_type = ?,
          scope_id = ?,
          is_default = ?,
          return_liquidites_pct = ?,
          return_bourse_pct = ?,
          return_immobilier_pct = ?,
          return_pe_pct = ?,
          return_entreprises_pct = ?,
          vol_liquidites_pct = ?,
          vol_bourse_pct = ?,
          vol_immobilier_pct = ?,
          vol_pe_pct = ?,
          vol_entreprises_pct = ?,
          vol_crypto_pct = ?,
          inflation_pct = ?,
          income_growth_pct = ?,
          expense_growth_pct = ?,
          fire_multiple = ?,
          savings_factor = ?,
          override_savings = ?,
          override_goal = ?,
          updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `
      ).run(...values, existing.id);
    } else {
      db.prepare(
        `
        INSERT INTO projection_scenarios (
          name, scope_type, scope_id, is_default,
          return_liquidites_pct, return_bourse_pct, return_immobilier_pct, return_pe_pct, return_entreprises_pct,
          vol_liquidites_pct, vol_bourse_pct, vol_immobilier_pct, vol_pe_pct, vol_entreprises_pct, vol_crypto_pct,
          inflation_pct, income_growth_pct, expense_growth_pct, fire_multiple, savings_factor,
          override_savings, override_goal
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `
      ).run(...values);
    }
  })();

  revalidatePath('/projections');
  return { success: true };
}

export async function deleteScenarioAction(id: number) {
  const db = getDb();
  db.prepare('DELETE FROM projection_scenarios WHERE id = ?').run(id);
  revalidatePath('/projections');
  return { success: true };
}

export async function setDefaultScenarioAction(
  id: number,
  scopeType: 'family' | 'person',
  scopeId: number | null
) {
  const db = getDb();
  db.transaction(() => {
    db.prepare(
      `
      UPDATE projection_scenarios
      SET is_default = 0
      WHERE scope_type = ? AND ${scopeId === null ? 'scope_id IS NULL' : 'scope_id = ?'}
    `
    ).run(...(scopeId === null ? [scopeType] : [scopeType, scopeId]));

    db.prepare(
      `
      UPDATE projection_scenarios
      SET is_default = 1
      WHERE id = ?
    `
    ).run(id);
  })();

  revalidatePath('/projections');
  return { success: true };
}
