import { NextResponse } from 'next/server';

import {
  importBankinCsv,
  type BankinImportDecisions,
} from '@/features/imports/bankin-import-service';

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const file = formData.get('file');

    if (!(file instanceof File)) {
      throw new Error('Fichier Bankin manquant');
    }

    const decisions = parseDecisions(formData.get('decisions'));
    const content = await file.text();
    return NextResponse.json(importBankinCsv(content, file.name, decisions));
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Import impossible' },
      { status: 400 }
    );
  }
}

function parseDecisions(value: FormDataEntryValue | null): BankinImportDecisions {
  if (typeof value !== 'string' || !value.trim()) {
    return {};
  }

  return JSON.parse(value) as BankinImportDecisions;
}
