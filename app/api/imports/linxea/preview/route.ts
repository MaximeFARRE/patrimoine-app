import { NextResponse } from 'next/server';

import { previewLinxeaPdf } from '@/features/imports/linxea-import-service';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const file = getPdfFile(formData.get('file'));
    const personId = parsePersonId(formData.get('personId'));
    const buffer = Buffer.from(await file.arrayBuffer());

    return NextResponse.json(await previewLinxeaPdf(buffer, { personId }));
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Lecture du relevé Linxea impossible.' },
      { status: 400 }
    );
  }
}

function getPdfFile(value: FormDataEntryValue | null): File {
  if (!(value instanceof File) || value.size === 0) {
    throw new Error('Fichier PDF Linxea manquant.');
  }
  if (value.size > 10 * 1024 * 1024) {
    throw new Error('Le relevé Linxea dépasse la taille maximale de 10 Mo.');
  }
  return value;
}

function parsePersonId(value: FormDataEntryValue | null): number | null {
  if (typeof value !== 'string' || !value) return null;
  const personId = Number(value);
  return Number.isInteger(personId) && personId > 0 ? personId : null;
}
