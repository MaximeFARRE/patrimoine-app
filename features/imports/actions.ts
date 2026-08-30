'use server';

import { revalidatePath } from 'next/cache';

import { getDb } from '../../lib/db/client';
import { migrateDatabase } from '../../lib/db/migrations';
import { syncHistoricalMarketData, syncMarketData } from '../../lib/legacy/sync-market-data';
import { rollbackImportBatch } from './bankin-import-service';

export async function rollbackImportBatchAction(formData: FormData) {
  const batchId = Number(formData.get('batchId'));

  if (!Number.isInteger(batchId) || batchId <= 0) {
    throw new Error('Import invalide.');
  }

  rollbackImportBatch(batchId);

  revalidatePath('/');
  revalidatePath('/comptes');
  revalidatePath('/parametres');
  revalidatePath('/flux');
  revalidatePath('/portefeuille');
  revalidatePath('/projections');
  revalidatePath('/recherche');
  revalidatePath('/transactions');
}

export async function saveBankinCategoryMappingAction(formData: FormData) {
  const sourceCategory = String(formData.get('sourceCategory') ?? '').trim();
  const sourceParentCategory = String(formData.get('sourceParentCategory') ?? '').trim();
  const targetCategory = String(formData.get('targetCategory') ?? '').trim();

  if (!sourceCategory && !sourceParentCategory) {
    throw new Error('Categorie source invalide.');
  }

  if (!targetCategory) {
    throw new Error('Categorie cible obligatoire.');
  }

  migrateDatabase();
  getDb()
    .prepare(
      `
      INSERT INTO category_mappings(source, source_category, source_parent_category, target_category)
      VALUES ('bankin', ?, ?, ?)
      ON CONFLICT(source, source_category, source_parent_category)
      DO UPDATE SET target_category = excluded.target_category
    `
    )
    .run(sourceCategory, sourceParentCategory, targetCategory);

  revalidatePath('/parametres');
}

export async function syncMarketDataAction() {
  const result = await syncMarketData();

  if (!result.success) {
    throw new Error(result.error || 'Erreur lors de la synchronisation.');
  }

  revalidatePath('/parametres');
  revalidatePath('/portefeuille');
  revalidatePath('/');
  revalidatePath('/projections');
}

export async function syncHistoricalMarketDataAction() {
  const result = await syncHistoricalMarketData();

  if (!result.success) {
    throw new Error(result.error || "Erreur lors de la récupération de l'historique.");
  }

  revalidatePath('/parametres');
  revalidatePath('/portefeuille');
  revalidatePath('/');
  revalidatePath('/projections');
}
