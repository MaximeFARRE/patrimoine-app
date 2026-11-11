import { NextResponse } from 'next/server';

import { previewTrCsv } from '@/features/imports/tr-import-service';
import { getImportFile, parseOptionalPersonId } from '@/lib/http/import-input';

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const file = getImportFile(formData.get('file'), 'Fichier CSV');

    const csv = await file.text();

    const personId = parseOptionalPersonId(formData.get('personId'));

    return NextResponse.json(previewTrCsv(csv, { personId }));
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Import impossible' },
      { status: 400 }
    );
  }
}
