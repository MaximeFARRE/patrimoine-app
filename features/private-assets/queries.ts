import { getDb } from '../../lib/db/client';
import { migrateDatabase } from '../../lib/db/migrations';
import { type DataScope } from '../../lib/domain/scope';
import { type PrivateAssetType } from '../../lib/domain/private-assets';

export interface PrivateAssetOwnerDetail {
  personId: number;
  displayName: string;
  ownershipPct: number;
}

export interface PrivateAssetValuationDetail {
  id: number;
  valuationDate: string;
  valueCents: number;
  note: string | null;
  source: string;
}

export interface PrivateAssetDetail {
  id: number;
  name: string;
  assetType: PrivateAssetType;
  currency: string;
  ownerNote: string | null;
  provider: string | null;
  initialTotalInvestmentCents: number | null;
  createdAt: string;
  owners: PrivateAssetOwnerDetail[];
  valuations: PrivateAssetValuationDetail[];
  latestValuationCents: number;
  activeScopeOwnershipPct: number;
  quotePartCents: number;
}

export interface PrivateAssetsPageData {
  scopeType: 'family' | 'person';
  scopeId: number | null;
  assets: PrivateAssetDetail[];
  people: Array<{ id: number; displayName: string }>;
  providers: string[];
  totalRealEstateQuotePartCents: number;
  totalCompanyQuotePartCents: number;
  totalPrivateEquityQuotePartCents: number;
  totalPrivateAssetsQuotePartCents: number;
}

export function getPrivateAssetsPageData(
  scope: DataScope = { type: 'family' }
): PrivateAssetsPageData {
  migrateDatabase();
  const db = getDb();

  const scopeType = scope.type;
  const scopeId = scope.type === 'person' ? scope.personId : null;

  // 1. Fetch all people for forms
  const people = db
    .prepare('SELECT id, display_name as displayName FROM persons ORDER BY id')
    .all() as Array<{ id: number; displayName: string }>;

  // 2. Fetch all private assets
  const assetRows = db.prepare('SELECT * FROM private_assets ORDER BY name ASC').all() as Array<{
    id: number;
    name: string;
    asset_type: string;
    currency: string;
    owner_note: string | null;
    provider: string | null;
    initial_total_investment_cents: number | null;
    created_at: string;
  }>;

  const assets: PrivateAssetDetail[] = [];

  for (const row of assetRows) {
    // Fetch co-owners for this asset
    const ownerRows = db
      .prepare(
        `
        SELECT 
          persons.id as personId, 
          persons.display_name as displayName,
          COALESCE(private_asset_owners.ownership_pct, 0) as ownershipPct
        FROM persons
        LEFT JOIN private_asset_owners ON private_asset_owners.person_id = persons.id AND private_asset_owners.asset_id = ?
      `
      )
      .all(row.id) as PrivateAssetOwnerDetail[];

    // Fetch valuations history
    const valRows = db
      .prepare(
        `
        SELECT id, valuation_date as valuationDate, value_cents as valueCents, note, source
        FROM private_asset_valuations
        WHERE asset_id = ?
        ORDER BY valuation_date DESC, id DESC
      `
      )
      .all(row.id) as PrivateAssetValuationDetail[];

    const latestValuationCents = valRows[0]?.valueCents ?? 0;

    // Calculate active scope ownership
    let activeScopeOwnershipPct = 0;
    if (scope.type === 'person') {
      const personalOwner = ownerRows.find((o) => o.personId === scope.personId);
      activeScopeOwnershipPct = personalOwner ? personalOwner.ownershipPct : 0;
    } else {
      // Family scope: sum of ownership percents of all tracked members
      activeScopeOwnershipPct = ownerRows.reduce((sum, o) => sum + o.ownershipPct, 0);
    }

    // Filter out assets in person scope if the person has 0% ownership
    if (scope.type === 'person' && activeScopeOwnershipPct <= 0) {
      continue;
    }

    const quotePartCents = Math.round((latestValuationCents * activeScopeOwnershipPct) / 100);

    assets.push({
      id: row.id,
      name: row.name,
      assetType: row.asset_type as PrivateAssetType,
      currency: row.currency,
      ownerNote: row.owner_note,
      provider: row.provider,
      initialTotalInvestmentCents: row.initial_total_investment_cents,
      createdAt: row.created_at,
      owners: ownerRows.filter((o) => o.ownershipPct > 0),
      valuations: valRows,
      latestValuationCents,
      activeScopeOwnershipPct,
      quotePartCents,
    });
  }

  // Calculate aggregates
  let totalRealEstateQuotePartCents = 0;
  let totalCompanyQuotePartCents = 0;
  let totalPrivateEquityQuotePartCents = 0;

  for (const asset of assets) {
    if (asset.assetType === 'real_estate') {
      totalRealEstateQuotePartCents += asset.quotePartCents;
    } else if (asset.assetType === 'company') {
      totalCompanyQuotePartCents += asset.quotePartCents;
    } else if (asset.assetType === 'private_equity') {
      totalPrivateEquityQuotePartCents += asset.quotePartCents;
    }
  }

  const totalPrivateAssetsQuotePartCents =
    totalRealEstateQuotePartCents + totalCompanyQuotePartCents + totalPrivateEquityQuotePartCents;

  const providersRows = db
    .prepare(
      "SELECT DISTINCT provider FROM private_assets WHERE provider IS NOT NULL AND provider != '' ORDER BY provider ASC"
    )
    .all() as Array<{ provider: string }>;
  const providers = providersRows.map((r) => r.provider);

  return {
    scopeType,
    scopeId,
    assets,
    people,
    providers,
    totalRealEstateQuotePartCents,
    totalCompanyQuotePartCents,
    totalPrivateEquityQuotePartCents,
    totalPrivateAssetsQuotePartCents,
  };
}

/**
 * Returns the aggregated private assets quote-part value (in cents) for a scope,
 * grouped by asset type.
 */
export function getPrivateAssetsSumCents(scope: DataScope): {
  realEstateCents: number;
  companyCents: number;
  privateEquityCents: number;
  totalCents: number;
} {
  migrateDatabase();
  const db = getDb();

  const assetRows = db.prepare('SELECT id, asset_type FROM private_assets').all() as Array<{
    id: number;
    asset_type: string;
  }>;

  let realEstateCents = 0;
  let companyCents = 0;
  let privateEquityCents = 0;

  for (const row of assetRows) {
    // 1. Get latest valuation
    const val = db
      .prepare(
        `
        SELECT value_cents 
        FROM private_asset_valuations 
        WHERE asset_id = ? 
        ORDER BY valuation_date DESC, id DESC 
        LIMIT 1
      `
      )
      .get(row.id) as { value_cents: number } | undefined;
    if (!val) continue;

    // 2. Get active scope ownership
    let ownershipPct = 0;
    if (scope.type === 'person') {
      const own = db
        .prepare(
          'SELECT ownership_pct FROM private_asset_owners WHERE asset_id = ? AND person_id = ?'
        )
        .get(row.id, scope.personId) as { ownership_pct: number } | undefined;
      ownershipPct = own ? own.ownership_pct : 0;
    } else {
      const owns = db
        .prepare('SELECT ownership_pct FROM private_asset_owners WHERE asset_id = ?')
        .all(row.id) as Array<{ ownership_pct: number }>;
      ownershipPct = owns.reduce((sum, o) => sum + o.ownership_pct, 0);
    }

    const quotePart = Math.round((val.value_cents * ownershipPct) / 100);

    if (row.asset_type === 'real_estate') {
      realEstateCents += quotePart;
    } else if (row.asset_type === 'company') {
      companyCents += quotePart;
    } else if (row.asset_type === 'private_equity') {
      privateEquityCents += quotePart;
    }
  }

  return {
    realEstateCents,
    companyCents,
    privateEquityCents,
    totalCents: realEstateCents + companyCents + privateEquityCents,
  };
}
