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
