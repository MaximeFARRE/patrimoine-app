import { NextResponse } from 'next/server';

import { previewBankinCsv } from '@/features/imports/bankin-import-service';

export async function POST(request: Request) {
  try {
    const file = await readImportFile(request);
    return NextResponse.json(previewBankinCsv(file));
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Import impossible' },
      { status: 400 }
    );
  }
}

async function readImportFile(request: Request): Promise<string> {
  const formData = await request.formData();
  const file = formData.get('file');

  if (!(file instanceof File)) {
    throw new Error('Fichier Bankin manquant');
  }

  return file.text();
}
