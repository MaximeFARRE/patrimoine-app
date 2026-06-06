import { NextResponse } from 'next/server';

import { completeTrLogin } from '@/lib/legacy/trade-republic';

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
      return NextResponse.json({ success: false, error: res.error }, { status: 400 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Erreur complétion login',
      },
      { status: 500 }
    );
  }
}
