import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

import { isTrustedLocalMutation } from '@/lib/http/local-origin';

export function proxy(request: NextRequest) {
  if (request.method !== 'POST') return NextResponse.next();

  if (!isTrustedLocalMutation(request.headers.get('origin'), request.headers.get('host'))) {
    return NextResponse.json(
      { error: 'Cette opération est réservée à l’application locale.' },
      { status: 403 }
    );
  }

  return NextResponse.next();
}

export const config = {
  matcher: '/api/imports/:path*',
};
