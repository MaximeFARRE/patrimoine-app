import { NextResponse } from 'next/server';

import { importLinxeaPdf } from '@/features/imports/linxea-import-service';
import type { LinxeaImportDecision } from '@/features/imports/linxea-import-types';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const file = formData.get('file');
    if (!(file instanceof File) || file.size === 0) {
      throw new Error('Fichier PDF Linxea manquant.');
    }
    if (file.size > 10 * 1024 * 1024) {
      throw new Error('Le relevé Linxea dépasse la taille maximale de 10 Mo.');
    }

    const personIdValue = formData.get('personId');
    const personId =
      typeof personIdValue === 'string' && Number(personIdValue) > 0 ? Number(personIdValue) : null;
    const decision = parseDecision(formData.get('decision'));
    const buffer = Buffer.from(await file.arrayBuffer());

    return NextResponse.json(await importLinxeaPdf(buffer, file.name, decision, { personId }));
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Import du relevé Linxea impossible.' },
      { status: 400 }
    );
  }
}

function parseDecision(value: FormDataEntryValue | null): LinxeaImportDecision {
  if (typeof value !== 'string' || !value.trim()) {
    return { action: 'create' };
  }
  const decision = JSON.parse(value) as LinxeaImportDecision;
  if (decision.action !== 'create' && decision.action !== 'map') {
    throw new Error("Décision d'import Linxea invalide.");
  }
  return decision;
}
