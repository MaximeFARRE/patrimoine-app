'use server';

import { revalidatePath } from 'next/cache';

import { createManualBackup, restoreBackup } from './backup-service';

const RESTORE_CONFIRMATION = 'RESTAURER';

export async function createBackupAction() {
  createManualBackup();
  revalidatePath('/donnees');
}

export async function restoreBackupAction(formData: FormData) {
  const filename = String(formData.get('filename') ?? '');
  const confirmation = String(formData.get('confirmation') ?? '').trim();

  if (confirmation !== RESTORE_CONFIRMATION) {
    throw new Error(`Tape ${RESTORE_CONFIRMATION} pour confirmer la restauration.`);
  }

  restoreBackup(filename);

  revalidatePath('/');
  revalidatePath('/comptes');
  revalidatePath('/donnees');
  revalidatePath('/flux');
  revalidatePath('/personnes');
  revalidatePath('/portefeuille');
  revalidatePath('/projections');
  revalidatePath('/recherche');
  revalidatePath('/transactions');
}
