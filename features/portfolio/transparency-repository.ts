import type Database from 'better-sqlite3';

import type { Asset } from '@/lib/domain/portfolio';
import {
  inferExposureProfile,
  type ExposureProfile,
  type PocketKey,
  type TransparencyMode,
} from '@/lib/domain/portfolio-transparency';
import type { UnderlyingHolding } from '@/lib/domain/portfolio-transparency-types';

type ProfileRow = {
  assetId: number;
  assetClass: string;
  geography: string | null;
  style: string | null;
  theme: string | null;
  pocketKey: PocketKey | null;
  benchmarkKey: string | null;
  transparencyMode: TransparencyMode;
  referenceIndex: string | null;
  proxyTicker: string | null;
  source: 'automatic' | 'manual';
};

export function ensureExposureProfiles(db: Database.Database, assets: Asset[]): void {
  const insert = db.prepare(`
    INSERT INTO asset_exposure_profiles (
      asset_id, asset_class, geography, style, theme, pocket_key, benchmark_key,
      transparency_mode, reference_index, proxy_ticker, source
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(asset_id) DO UPDATE SET
      asset_class = excluded.asset_class,
      geography = excluded.geography,
      style = excluded.style,
      theme = excluded.theme,
      pocket_key = excluded.pocket_key,
      benchmark_key = excluded.benchmark_key,
      transparency_mode = excluded.transparency_mode,
      reference_index = excluded.reference_index,
      proxy_ticker = excluded.proxy_ticker,
      updated_at = CURRENT_TIMESTAMP
    WHERE asset_exposure_profiles.source = 'automatic'
  `);
  const seed = db.transaction((items: Asset[]) => {
    for (const asset of items) {
      const profile = inferExposureProfile(asset);
      insert.run(
        profile.assetId,
        profile.assetClass,
        profile.geography,
        profile.style,
        profile.theme,
        profile.pocketKey,
        profile.benchmarkKey,
        profile.transparencyMode,
        profile.referenceIndex,
        profile.proxyTicker,
        profile.source
      );
    }
  });
  seed(assets);
}

export function getExposureProfiles(db: Database.Database): ExposureProfile[] {
  return db
    .prepare(
      `SELECT
        asset_id AS assetId, asset_class AS assetClass, geography, style, theme,
        pocket_key AS pocketKey, benchmark_key AS benchmarkKey,
        transparency_mode AS transparencyMode, reference_index AS referenceIndex,
        proxy_ticker AS proxyTicker, source
      FROM asset_exposure_profiles
      ORDER BY asset_id`
    )
    .all() as ProfileRow[];
}

export function getUnderlyingHoldings(db: Database.Database): UnderlyingHolding[] {
  return db
    .prepare(
      `SELECT
        asset_id AS assetId, constituent_symbol AS symbol, constituent_name AS name,
        weight_pct AS weightPct, sector, geography
      FROM asset_underlying_holdings
      ORDER BY asset_id, weight_pct DESC`
    )
    .all() as UnderlyingHolding[];
}

export function saveExposureProfile(db: Database.Database, profile: ExposureProfile): void {
  db.prepare(
    `INSERT INTO asset_exposure_profiles (
      asset_id, asset_class, geography, style, theme, pocket_key, benchmark_key,
      transparency_mode, reference_index, proxy_ticker, source, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'manual', CURRENT_TIMESTAMP)
    ON CONFLICT(asset_id) DO UPDATE SET
      asset_class = excluded.asset_class,
      geography = excluded.geography,
      style = excluded.style,
      theme = excluded.theme,
      pocket_key = excluded.pocket_key,
      benchmark_key = excluded.benchmark_key,
      transparency_mode = excluded.transparency_mode,
      reference_index = excluded.reference_index,
      proxy_ticker = excluded.proxy_ticker,
      source = 'manual',
      updated_at = CURRENT_TIMESTAMP`
  ).run(
    profile.assetId,
    profile.assetClass,
    profile.geography,
    profile.style,
    profile.theme,
    profile.pocketKey,
    profile.benchmarkKey,
    profile.transparencyMode,
    profile.referenceIndex,
    profile.proxyTicker
  );
}
