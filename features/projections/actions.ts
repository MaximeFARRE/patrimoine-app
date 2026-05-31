'use server';

import { revalidatePath } from 'next/cache';
import { getDb } from '@/lib/db/client';
import { z } from 'zod';

const presetSchema = z.object({
  personId: z.number(),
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

export async function savePresetAction(input: SavePresetInput) {
  const result = presetSchema.safeParse(input);
  if (!result.success) {
    throw new Error(`Validation failed: ${result.error.message}`);
  }

  const data = result.data;
  const db = getDb();

  db.prepare(
    `
    INSERT INTO simulation_preset_settings (
      scope_type, scope_id, preset,
      return_liquidites_pct, return_bourse_pct, return_immobilier_pct, return_pe_pct, return_entreprises_pct,
      vol_liquidites_pct, vol_bourse_pct, vol_immobilier_pct, vol_pe_pct, vol_entreprises_pct, vol_crypto_pct,
      inflation_pct, income_growth_pct, expense_growth_pct, fire_multiple, savings_factor
    ) VALUES ('person', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(scope_type, scope_id, preset) DO UPDATE SET
      return_liquidites_pct = excluded.return_liquidites_pct,
      return_bourse_pct = excluded.return_bourse_pct,
      return_immobilier_pct = excluded.return_immobilier_pct,
      return_pe_pct = excluded.return_pe_pct,
      return_entreprises_pct = excluded.return_entreprises_pct,
      vol_liquidites_pct = excluded.vol_liquidites_pct,
      vol_bourse_pct = excluded.vol_bourse_pct,
      vol_immobilier_pct = excluded.vol_immobilier_pct,
      vol_pe_pct = excluded.vol_pe_pct,
      vol_entreprises_pct = excluded.vol_entreprises_pct,
      vol_crypto_pct = excluded.vol_crypto_pct,
      inflation_pct = excluded.inflation_pct,
      income_growth_pct = excluded.income_growth_pct,
      expense_growth_pct = excluded.expense_growth_pct,
      fire_multiple = excluded.fire_multiple,
      savings_factor = excluded.savings_factor
  `
  ).run(
    data.personId,
    data.preset,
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
    data.savingsFactor
  );

  revalidatePath('/projections');
  return { success: true };
}

const creditSchema = z.object({
  personId: z.number(),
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
    throw new Error(`Validation failed: ${result.error.message}`);
  }

  const data = result.data;
  const db = getDb();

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
    data.personId,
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
