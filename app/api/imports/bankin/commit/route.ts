import { NextResponse } from 'next/server';

import {
  importBankinCsv,
  type BankinImportDecisions,
} from '@/features/imports/bankin-import-service';
import { getImportFile, parseOptionalPersonId } from '@/lib/http/import-input';

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const file = getImportFile(formData.get('file'), 'Fichier Bankin');
    const personId = parseOptionalPersonId(formData.get('personId'));

    const decisions = parseDecisions(formData.get('decisions'));
    const content = await file.text();
    return NextResponse.json(importBankinCsv(content, file.name, decisions, { personId }));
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
