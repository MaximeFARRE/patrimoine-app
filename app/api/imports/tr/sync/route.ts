import { NextResponse } from 'next/server';

import { previewTrCsv } from '@/features/imports/tr-import-service';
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
    const preview = previewTrCsv(csv, { personId, portfolioSnapshot: res.portfolio });

    // Always return verification_required so the user can check tickers, prices, and balances
    return NextResponse.json({
      success: true,
      status: 'verification_required',
      preview,
      csv,
      portfolio: res.portfolio,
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
