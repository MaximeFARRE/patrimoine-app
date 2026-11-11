import { NextResponse } from 'next/server';

import { previewLinxeaPdf } from '@/features/imports/linxea-import-service';
import { getImportFile, parseOptionalPersonId } from '@/lib/http/import-input';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const file = getImportFile(formData.get('file'), 'Fichier PDF Linxea');
    const personId = parseOptionalPersonId(formData.get('personId'));
    const buffer = Buffer.from(await file.arrayBuffer());

    return NextResponse.json(await previewLinxeaPdf(buffer, { personId }));
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Lecture du relevé Linxea impossible.' },
      { status: 400 }
    );
  }
}
