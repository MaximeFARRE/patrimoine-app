import { NextResponse } from 'next/server';

import { initiateTrLogin } from '@/lib/legacy/trade-republic';

export async function POST(request: Request) {
  try {
    const { phone, pin, wafToken } = (await request.json()) as {
      phone: string;
      pin: string;
      wafToken?: string;
    };

    if (!phone || !pin) {
      return NextResponse.json(
        { success: false, error: 'Téléphone et code PIN requis' },
        { status: 400 }
      );
    }

    const res = await initiateTrLogin(phone, pin, wafToken);
    if (!res.success) {
      return NextResponse.json(
        { success: false, reason: res.reason, error: res.error },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      processId: res.processId,
      countdown: res.countdown,
    });
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        reason: 'bridge_failed',
        error: error instanceof Error ? error.message : 'Erreur initiation login',
      },
      { status: 500 }
    );
  }
}
