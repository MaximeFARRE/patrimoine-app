import { NextResponse } from 'next/server';

import { getTrStatus, getTrVersion } from '@/lib/legacy/trade-republic';

export async function GET() {
  try {
    const statusRes = await getTrStatus();
    const versionRes = await getTrVersion();

    return NextResponse.json({
      success: statusRes.success && versionRes.success,
      connected: !!statusRes.connected,
      phone_no: statusRes.phone_no || null,
      version: versionRes.version || 'Inconnue',
      reason: statusRes.reason || versionRes.reason || null,
      error: statusRes.error || versionRes.error || null,
    });
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        reason: 'bridge_failed',
        error: error instanceof Error ? error.message : 'Erreur statut',
      },
      { status: 500 }
    );
  }
}
