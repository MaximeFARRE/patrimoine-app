import { NextResponse } from 'next/server';

import { importTrCsv } from '@/features/imports/tr-import-service';
import type { TrPortfolioSnapshot } from '@/lib/legacy/trade-republic';

export async function POST(request: Request) {
  try {
    const { csv, mappings, personId, customAssets, portfolio } = (await request.json()) as {
      csv: string;
      mappings: Record<string, number>;
      personId?: number | null;
      customAssets?: Record<string, { symbol: string; name: string; currency: string }>;
      portfolio?: TrPortfolioSnapshot | null;
    };

    if (!csv) {
      return NextResponse.json({ success: false, error: 'CSV manquant' }, { status: 400 });
    }

    const importResult = importTrCsv(csv, mappings || {}, 'sync_automatique.csv', {
      personId,
      customAssets,
      portfolioSnapshot: portfolio ?? undefined,
    });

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
        error: error instanceof Error ? error.message : 'Erreur validation synchronisation',
      },
      { status: 500 }
    );
  }
}
