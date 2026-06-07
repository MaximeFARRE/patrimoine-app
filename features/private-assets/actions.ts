'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { getDb } from '../../lib/db/client';
import { validateOwnerships } from '../../lib/domain/private-assets';

const ownerInputSchema = z.object({
  personId: z.number().int().positive(),
  ownershipPct: z.number().min(0).max(100),
});

const createAssetSchema = z.object({
  name: z.string().min(1, 'Le nom est requis.'),
  assetType: z.enum(['real_estate', 'company', 'private_equity']),
  currency: z.string().min(1).default('EUR'),
  ownerNote: z.string().optional(),
  provider: z.string().optional(),
  initialValuationCents: z.number().int().min(0, 'Le montant doit être positif.'),
  initialTotalInvestmentCents: z.number().int().min(0, 'Le montant doit être positif.').optional(),
  initialValuationDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date invalide (format AAAA-MM-JJ).'),
  owners: z.array(ownerInputSchema),
});

const updateAssetSchema = z.object({
  id: z.number().int().positive(),
  name: z.string().min(1, 'Le nom est requis.'),
  assetType: z.enum(['real_estate', 'company', 'private_equity']),
  currency: z.string().min(1).default('EUR'),
  ownerNote: z.string().optional(),
  provider: z.string().optional(),
  initialTotalInvestmentCents: z.number().int().min(0, 'Le montant doit être positif.').optional(),
  initialValuationCents: z.number().int().min(0, 'Le montant doit être positif.').optional(),
  owners: z.array(ownerInputSchema),
});

const addValuationSchema = z.object({
  assetId: z.number().int().positive(),
  valuationDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date invalide (format AAAA-MM-JJ).'),
  valueCents: z.number().int().min(0, 'Le montant doit être positif.'),
  note: z.string().optional(),
});

function validationErrorMessage(error: z.ZodError): string {
  const firstIssue = error.issues[0];
  if (!firstIssue) {
    return 'Données invalides.';
  }
  return `${firstIssue.message} (Champ: ${firstIssue.path.join('.')})`;
}

export async function createPrivateAssetAction(input: z.infer<typeof createAssetSchema>) {
  const result = createAssetSchema.safeParse(input);
  if (!result.success) {
    throw new Error(validationErrorMessage(result.error));
  }

  const data = result.data;
  validateOwnerships(data.owners);

  const db = getDb();

  db.transaction(() => {
    const initialTotalInvestment = data.initialTotalInvestmentCents ?? data.initialValuationCents;

    // 1. Insert asset
    const assetStmt = db.prepare(`
      INSERT INTO private_assets (name, asset_type, currency, owner_note, provider, initial_total_investment_cents)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    const runResult = assetStmt.run(
      data.name,
      data.assetType,
      data.currency,
      data.ownerNote || null,
      data.provider || null,
      initialTotalInvestment
    );
    const assetId = Number(runResult.lastInsertRowid);

    // 2. Insert owners (only if they have positive ownership)
    const ownerStmt = db.prepare(`
      INSERT INTO private_asset_owners (asset_id, person_id, ownership_pct)
      VALUES (?, ?, ?)
    `);
    for (const owner of data.owners) {
      if (owner.ownershipPct > 0) {
        ownerStmt.run(assetId, owner.personId, owner.ownershipPct);
      }
    }

    // 3. Insert initial valuation
    const valStmt = db.prepare(`
      INSERT INTO private_asset_valuations (asset_id, valuation_date, value_cents, note)
      VALUES (?, ?, ?, ?)
    `);
    valStmt.run(
      assetId,
      data.initialValuationDate,
      data.initialValuationCents,
      'Valorisation initiale'
    );
  })();

  revalidatePath('/patrimoine');
  revalidatePath('/');
  revalidatePath('/projections');
}

export async function updatePrivateAssetAction(input: z.infer<typeof updateAssetSchema>) {
  const result = updateAssetSchema.safeParse(input);
  if (!result.success) {
    throw new Error(validationErrorMessage(result.error));
  }

  const data = result.data;
  validateOwnerships(data.owners);

  const db = getDb();

  db.transaction(() => {
    // 1. Update asset details
    const assetStmt = db.prepare(`
      UPDATE private_assets
      SET name = ?, asset_type = ?, currency = ?, owner_note = ?, provider = ?, initial_total_investment_cents = ?
      WHERE id = ?
    `);
    assetStmt.run(
      data.name,
      data.assetType,
      data.currency,
      data.ownerNote || null,
      data.provider || null,
      data.initialTotalInvestmentCents ?? null,
      data.id
    );

    // 1.5 Update initial valuation if provided
    if (data.initialValuationCents !== undefined) {
      const oldestValuation = db
        .prepare(
          `
        SELECT id FROM private_asset_valuations
        WHERE asset_id = ?
        ORDER BY valuation_date ASC, id ASC
        LIMIT 1
      `
        )
        .get(data.id) as { id: number } | undefined;

      if (oldestValuation) {
        db.prepare(
          `
          UPDATE private_asset_valuations
          SET value_cents = ?
          WHERE id = ?
        `
        ).run(data.initialValuationCents, oldestValuation.id);
      }
    }

    // 2. Delete old owners
    db.prepare('DELETE FROM private_asset_owners WHERE asset_id = ?').run(data.id);

    // 3. Insert new owners (only if they have positive ownership)
    const ownerStmt = db.prepare(`
      INSERT INTO private_asset_owners (asset_id, person_id, ownership_pct)
      VALUES (?, ?, ?)
    `);
    for (const owner of data.owners) {
      if (owner.ownershipPct > 0) {
        ownerStmt.run(data.id, owner.personId, owner.ownershipPct);
      }
    }
  })();

  revalidatePath('/patrimoine');
  revalidatePath('/');
  revalidatePath('/projections');
}

export async function deletePrivateAssetAction(id: number) {
  const db = getDb();
  db.prepare('DELETE FROM private_assets WHERE id = ?').run(id);

  revalidatePath('/patrimoine');
  revalidatePath('/');
  revalidatePath('/projections');
}

export async function addPrivateAssetValuationAction(input: z.infer<typeof addValuationSchema>) {
  const result = addValuationSchema.safeParse(input);
  if (!result.success) {
    throw new Error(validationErrorMessage(result.error));
  }

  const data = result.data;
  const db = getDb();

  const stmt = db.prepare(`
    INSERT INTO private_asset_valuations (asset_id, valuation_date, value_cents, note)
    VALUES (?, ?, ?, ?)
  `);
  stmt.run(data.assetId, data.valuationDate, data.valueCents, data.note || null);

  revalidatePath('/patrimoine');
  revalidatePath('/');
  revalidatePath('/projections');
}

export async function deletePrivateAssetValuationAction(id: number) {
  const db = getDb();
  db.prepare('DELETE FROM private_asset_valuations WHERE id = ?').run(id);

  revalidatePath('/patrimoine');
  revalidatePath('/');
  revalidatePath('/projections');
}
