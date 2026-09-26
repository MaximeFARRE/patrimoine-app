import { describe, expect, it } from 'vitest';

import { computeTransparencyAnalysis } from './portfolio-transparency-analysis';
import { inferExposureProfile, type ExposureProfile } from './portfolio-transparency';

describe('portfolio transparency', () => {
  it('classifies synthetic ETFs by economic exposure', () => {
    const profile = inferExposureProfile({
      id: 1,
      symbol: 'FR0013412269',
      name: 'PEA US Tech ESG EUR (Acc)',
      assetType: 'action',
    });

    expect(profile).toMatchObject({
      assetClass: 'ETF',
      geography: 'États-Unis',
      theme: 'Technologie',
      pocketKey: 'US_TECH',
      benchmarkKey: 'NASDAQ100',
      transparencyMode: 'index_proxy',
      referenceIndex: 'Nasdaq-100',
      proxyTicker: 'QQQ',
    });
  });

  it('keeps SCPI as a simple real-estate exposure', () => {
    const profile = inferExposureProfile({
      id: 2,
      symbol: 'LINXEA-IROKO-ZEN',
      name: 'SCPI Iroko Zen',
      assetType: 'autre',
    });

    expect(profile.assetClass).toBe('Immobilier');
    expect(profile.pocketKey).toBeNull();
    expect(profile.benchmarkKey).toBeNull();
  });

  it('does not mistake active funds or Netflix for ETFs', () => {
    const activeFund = inferExposureProfile({
      id: 3,
      symbol: 'LU2798962978',
      name: 'Independance Am Europe Mid A (C)',
      assetType: 'autre',
    });
    const netflix = inferExposureProfile({
      id: 4,
      symbol: 'US64110L1061',
      name: 'Netflix',
      assetType: 'etf',
    });

    expect(activeFund).toMatchObject({ assetClass: 'Fonds actif', pocketKey: 'EUROPE_SMALL' });
    expect(netflix).toMatchObject({ assetClass: 'Action', pocketKey: 'US' });
  });

  it('aggregates direct shares and duplicated ETF constituents', () => {
    const profiles: ExposureProfile[] = [
      {
        ...inferExposureProfile({
          id: 1,
          symbol: 'US5949181045',
          name: 'Microsoft',
          assetType: 'action',
        }),
      },
      {
        ...inferExposureProfile({
          id: 2,
          symbol: 'FR001400U5Q4',
          name: 'PEA Monde MSCI World',
          assetType: 'etf',
        }),
      },
    ];
    const result = computeTransparencyAnalysis(
      [
        { assetId: 1, symbol: 'MSFT', name: 'Microsoft', valuationCents: 4_000 },
        { assetId: 2, symbol: 'WPEA', name: 'MSCI World ETF', valuationCents: 6_000 },
      ],
      profiles,
      [
        {
          assetId: 2,
          symbol: 'MSFT',
          name: 'Microsoft',
          weightPct: 5,
          sector: 'Technology',
          geography: 'US',
        },
        {
          assetId: 2,
          symbol: 'AAPL',
          name: 'Apple',
          weightPct: 4,
          sector: 'Technology',
          geography: 'US',
        },
      ]
    );

    expect(result.totalValueCents).toBe(10_000);
    expect(result.classifiedPercentage).toBe(1);
    expect(result.lookThroughCoveragePercentage).toBeCloseTo(0.454);
    expect(result.magnificentSevenPercentage).toBeCloseTo(0.454);
    expect(result.topUnderlying[0]).toMatchObject({ symbol: 'MSFT', valueCents: 4_300 });
    expect(result.byAssetClass).toEqual([
      { label: 'ETF', valueCents: 6_000, percentage: 0.6 },
      { label: 'Action', valueCents: 4_000, percentage: 0.4 },
    ]);
  });
});
