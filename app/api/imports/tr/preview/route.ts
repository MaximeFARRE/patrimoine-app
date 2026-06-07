import { NextResponse } from 'next/server';

import { previewTrCsv } from '@/features/imports/tr-import-service';

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const file = formData.get('file');

    if (!(file instanceof File)) {
      throw new Error('Fichier CSV manquant');
    }

    const csv = await file.text();

    const personIdValue = formData.get('personId');
    const personId =
      typeof personIdValue === 'string' && personIdValue.length > 0 ? Number(personIdValue) : null;

    return NextResponse.json(previewTrCsv(csv, { personId }));
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Import impossible' },
      { status: 400 }
    );
  }
}
