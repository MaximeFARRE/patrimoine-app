import { NextResponse } from 'next/server';

import { resetTrCredentials } from '@/lib/legacy/trade-republic';

export async function POST() {
  try {
    const res = await resetTrCredentials();
    if (!res.success) {
      return NextResponse.json({ success: false, error: res.error }, { status: 400 });
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Erreur réinitialisation',
      },
      { status: 500 }
    );
  }
}
