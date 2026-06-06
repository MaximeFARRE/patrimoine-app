'use server';

import { revalidatePath } from 'next/cache';
import { getDb } from '../../lib/db/client';

const PERSON_NAME_MAX_LENGTH = 80;

export async function createPersonAction(formData: FormData) {
  const displayName = parseDisplayName(formData);
  const db = getDb();

  assertUniqueDisplayName(displayName);

  db.prepare('INSERT INTO persons (display_name) VALUES (?)').run(displayName);
  revalidatePeopleViews();
}

export async function renamePersonAction(personId: number, formData: FormData) {
  const displayName = parseDisplayName(formData);
  const db = getDb();

  const person = db.prepare('SELECT id FROM persons WHERE id = ?').get(personId) as
    | { id: number }
    | undefined;
  if (!person) {
    throw new Error("Cette personne n'existe plus.");
  }

  assertUniqueDisplayName(displayName, personId);

  db.prepare('UPDATE persons SET display_name = ? WHERE id = ?').run(displayName, personId);
  revalidatePeopleViews();
}

export async function deletePersonAction(personId: number) {
  const db = getDb();
  const usage = db
    .prepare(
      `
      SELECT
        (SELECT COUNT(*) FROM accounts WHERE person_id = ?) AS account_count,
        (SELECT COUNT(*) FROM transactions WHERE person_id = ?) AS transaction_count
      `
    )
    .get(personId, personId) as { account_count: number; transaction_count: number };

  if (usage.account_count > 0 || usage.transaction_count > 0) {
    throw new Error(
      "Impossible de supprimer cette personne tant qu'elle possede des comptes ou transactions."
    );
  }

  db.prepare('DELETE FROM persons WHERE id = ?').run(personId);
  revalidatePeopleViews();
}

function parseDisplayName(formData: FormData): string {
  const displayName = (formData.get('displayName') as string | null)?.trim();

  if (!displayName) {
    throw new Error('Le nom de la personne est obligatoire.');
  }

  if (displayName.length > PERSON_NAME_MAX_LENGTH) {
    throw new Error(`Le nom ne doit pas depasser ${PERSON_NAME_MAX_LENGTH} caracteres.`);
  }

  return displayName;
}

function assertUniqueDisplayName(displayName: string, ignoredPersonId?: number) {
  const db = getDb();
  const existing = db
    .prepare(
      `
      SELECT id
      FROM persons
      WHERE lower(display_name) = lower(?)
        AND (? IS NULL OR id != ?)
      LIMIT 1
      `
    )
    .get(displayName, ignoredPersonId ?? null, ignoredPersonId ?? null) as
    | { id: number }
    | undefined;

  if (existing) {
    throw new Error('Une personne porte deja ce nom.');
  }
}

function revalidatePeopleViews() {
  revalidatePath('/parametres');
  revalidatePath('/comptes');
  revalidatePath('/transactions');
  revalidatePath('/flux');
  revalidatePath('/portefeuille');
  revalidatePath('/projections');
  revalidatePath('/');
}
