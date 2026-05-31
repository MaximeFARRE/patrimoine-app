import { NextResponse } from 'next/server';

import { importBankinCsv } from '@/features/imports/bankin-import-service';

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const file = formData.get('file');

    if (!(file instanceof File)) {
      throw new Error('Fichier CSV manquant');
    }

    const csv = await file.text();
    return NextResponse.json(importBankinCsv(csv, file.name));
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Import impossible' },
      { status: 400 }
    );
  }
}
