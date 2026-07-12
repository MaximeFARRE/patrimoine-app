import { NextResponse } from 'next/server';

import { previewBankinCsv } from '@/features/imports/bankin-import-service';

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const file = formData.get('file');

    if (!(file instanceof File)) {
      throw new Error('Fichier Bankin manquant');
    }

    const personIdValue = formData.get('personId');
    const personId =
      typeof personIdValue === 'string' && personIdValue.length > 0 ? Number(personIdValue) : null;

    return NextResponse.json(previewBankinCsv(await file.text(), { personId }));
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Import impossible' },
      { status: 400 }
    );
  }
}
