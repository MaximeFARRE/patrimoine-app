import { NextResponse } from 'next/server';

import { importTrCsv } from '@/features/imports/tr-import-service';
import { getImportFile, parseOptionalPersonId } from '@/lib/http/import-input';

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const file = getImportFile(formData.get('file'), 'Fichier CSV');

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

    const personId = parseOptionalPersonId(formData.get('personId'));

    return NextResponse.json(importTrCsv(csv, mappings, file.name, { personId, customAssets }));
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Import impossible' },
      { status: 400 }
    );
  }
}
