import { NextResponse } from 'next/server';

import { completeTrLogin, getTrStatus } from '@/lib/legacy/trade-republic';

export async function POST(request: Request) {
  try {
    const { phone, pin, processId, code } = (await request.json()) as {
      phone: string;
      pin: string;
      processId: string;
      code: string;
    };

    if (!phone || !pin || !processId || !code) {
      return NextResponse.json(
        { success: false, error: 'Champs requis manquants' },
        { status: 400 }
      );
    }

    const res = await completeTrLogin(phone, pin, processId, code);
    if (!res.success) {
      return NextResponse.json(
        { success: false, reason: res.reason, error: res.error },
        { status: 400 }
      );
    }

    const statusRes = await getTrStatus();
    if (!statusRes.success || !statusRes.connected) {
      return NextResponse.json(
        {
          success: false,
          reason: statusRes.reason ?? 'session_expired',
          error: statusRes.error ?? 'Connexion validée mais session pytr indisponible.',
        },
        { status: 400 }
      );
    }

    return NextResponse.json({ success: true, connected: true, phone_no: statusRes.phone_no });
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        reason: 'bridge_failed',
        error: error instanceof Error ? error.message : 'Erreur complétion login',
      },
      { status: 500 }
    );
  }
}
