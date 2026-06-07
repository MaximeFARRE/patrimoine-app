import { NextResponse } from 'next/server';

import { importTrCsv } from '@/features/imports/tr-import-service';

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const file = formData.get('file');

    if (!(file instanceof File)) {
      throw new Error('Fichier CSV manquant');
    }

    const csv = await file.text();

    const mappingsStr = formData.get('mappings');
    let mappings: Record<string, number> = {};
    if (typeof mappingsStr === 'string') {
      try {
        mappings = JSON.parse(mappingsStr) as Record<string, number>;
      } catch {
        // Fallback
      }
    }

    const customAssetsStr = formData.get('customAssets');
    let customAssets: Record<string, { symbol: string; name: string; currency: string }> = {};
    if (typeof customAssetsStr === 'string') {
      try {
        customAssets = JSON.parse(customAssetsStr) as Record<
          string,
          { symbol: string; name: string; currency: string }
        >;
      } catch {
        // Fallback
      }
    }

    const personIdValue = formData.get('personId');
    const personId =
      typeof personIdValue === 'string' && personIdValue.length > 0 ? Number(personIdValue) : null;

    return NextResponse.json(importTrCsv(csv, mappings, file.name, { personId, customAssets }));
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Import impossible' },
      { status: 400 }
    );
  }
}
