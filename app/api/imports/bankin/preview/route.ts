import { NextResponse } from 'next/server';

import { previewBankinCsv } from '@/features/imports/bankin-import-service';
import { getImportFile, parseOptionalPersonId } from '@/lib/http/import-input';

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const file = getImportFile(formData.get('file'), 'Fichier Bankin');
    const personId = parseOptionalPersonId(formData.get('personId'));

    return NextResponse.json(previewBankinCsv(await file.text(), { personId }));
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Import impossible' },
      { status: 400 }
    );
  }
}
