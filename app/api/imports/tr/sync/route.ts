import { NextResponse } from 'next/server';

import { previewTrCsv, importTrCsv } from '@/features/imports/tr-import-service';
import { syncTrData } from '@/lib/legacy/trade-republic';

export async function POST(request: Request) {
  try {
    let personId: number | null = null;
    try {
      const payload = (await request.json()) as { personId?: number | null };
      personId = payload.personId ?? null;
    } catch {
      personId = null;
    }

    const res = await syncTrData();

    if (!res.success) {
      if (res.reason === 'credentials_required') {
        return NextResponse.json({
          success: false,
          reason: 'credentials_required',
          error: res.error || 'Identifiants requis ou expirés',
        });
      }
      return NextResponse.json(
        { success: false, reason: res.reason, error: res.error },
        { status: 400 }
      );
    }

    const csv = res.csv || '';
    if (!csv.trim()) {
      return NextResponse.json({
        success: true,
        status: 'imported',
        inserted: 0,
        duplicates: 0,
        message: 'Aucune transaction à importer.',
      });
    }

    // Run preview on downloaded CSV
    const preview = previewTrCsv(csv);

    // If there are unknown assets, we must request mapping in the UI
    if (preview.unknownAssets.length > 0) {
      return NextResponse.json({
        success: true,
        status: 'mapping_required',
        preview,
        csv,
      });
    }

    // Otherwise, we can directly commit the import
    const importResult = importTrCsv(csv, {}, 'sync_automatique.csv', { personId });
    return NextResponse.json({
      success: true,
      status: 'imported',
      inserted: importResult.inserted,
      duplicates: importResult.duplicates,
    });
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        reason: 'sync_failed',
        error: error instanceof Error ? error.message : 'Erreur de synchronisation',
      },
      { status: 500 }
    );
  }
}
