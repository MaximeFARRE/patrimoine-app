'use server';

import { revalidatePath } from 'next/cache';

import { rollbackImportBatch } from '@/features/imports/bankin-import-service';

export async function rollbackImportBatchAction(formData: FormData) {
  const batchId = Number(formData.get('batchId'));

  if (!Number.isInteger(batchId) || batchId <= 0) {
    throw new Error('Import invalide.');
  }

  rollbackImportBatch(batchId);

  revalidatePath('/');
  revalidatePath('/comptes');
  revalidatePath('/donnees');
  revalidatePath('/flux');
  revalidatePath('/portefeuille');
  revalidatePath('/projections');
  revalidatePath('/transactions');
}
