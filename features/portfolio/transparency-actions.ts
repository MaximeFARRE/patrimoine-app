'use server';

import { revalidatePath } from 'next/cache';

import { getDb } from '@/lib/db/client';
import { migrateDatabase } from '@/lib/db/migrations';
import { syncPortfolioExposures } from '@/lib/legacy/sync-market-data';
import {
  POCKET_BENCHMARKS,
  type ExposureProfile,
  type PocketKey,
  type TransparencyMode,
} from '@/lib/domain/portfolio-transparency';

import { saveExposureProfile } from './transparency-repository';

const MODES = new Set<TransparencyMode>(['direct', 'index_proxy', 'manual']);

function optionalText(formData: FormData, key: string): string | null {
  const value = String(formData.get(key) ?? '').trim();
  return value || null;
}

export async function updateExposureProfileAction(formData: FormData): Promise<void> {
  migrateDatabase();
  const assetId = Number(formData.get('assetId'));
  const assetClass = String(formData.get('assetClass') ?? '').trim();
  const pocketValue = optionalText(formData, 'pocketKey');
  const pocketKey =
    pocketValue && pocketValue in POCKET_BENCHMARKS ? (pocketValue as PocketKey) : null;
  const modeValue = String(formData.get('transparencyMode') ?? 'manual');
  const transparencyMode = MODES.has(modeValue as TransparencyMode)
    ? (modeValue as TransparencyMode)
    : 'manual';

  if (!assetId || !assetClass) {
    throw new Error("L'actif et la classe d'actifs sont obligatoires.");
  }
  const db = getDb();
  const asset = db.prepare('SELECT id FROM assets WHERE id = ?').get(assetId);
  if (!asset) throw new Error('Actif introuvable.');

  const profile: ExposureProfile = {
    assetId,
    assetClass,
    geography: optionalText(formData, 'geography'),
    style: optionalText(formData, 'style'),
    theme: optionalText(formData, 'theme'),
    pocketKey,
    benchmarkKey: pocketKey ? POCKET_BENCHMARKS[pocketKey].benchmarkKey : null,
    transparencyMode,
    referenceIndex: optionalText(formData, 'referenceIndex'),
    proxyTicker: optionalText(formData, 'proxyTicker'),
    source: 'manual',
  };
  saveExposureProfile(db, profile);
  revalidatePath('/portefeuille/transparence');
}

export async function syncPortfolioExposuresAction(): Promise<void> {
  migrateDatabase();
  const result = await syncPortfolioExposures();
  if (!result.success) {
    throw new Error(result.error || 'La synchronisation des sous-jacents a échoué.');
  }
  revalidatePath('/portefeuille/transparence');
}
