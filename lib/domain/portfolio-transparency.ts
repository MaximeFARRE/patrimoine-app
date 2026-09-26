export const POCKET_BENCHMARKS = {
  US: { label: 'Actions États-Unis', benchmarkKey: 'SP500', benchmarkLabel: 'S&P 500' },
  US_TECH: {
    label: 'Technologie États-Unis',
    benchmarkKey: 'NASDAQ100',
    benchmarkLabel: 'Nasdaq-100',
  },
  WORLD: {
    label: 'Actions monde développé',
    benchmarkKey: 'MSCI_WORLD',
    benchmarkLabel: 'MSCI World',
  },
  EMERGING: {
    label: 'Marchés émergents',
    benchmarkKey: 'MSCI_EMERGING',
    benchmarkLabel: 'MSCI Emerging Markets',
  },
  EUROPE: {
    label: 'Actions Europe',
    benchmarkKey: 'STOXX_EUROPE_600',
    benchmarkLabel: 'STOXX Europe 600',
  },
  EUROPE_SMALL: {
    label: 'Petites et moyennes capitalisations Europe',
    benchmarkKey: 'MSCI_EUROPE_SMALL',
    benchmarkLabel: 'MSCI Europe Small Cap',
  },
  CASH_EUR: { label: 'Liquidités en euros', benchmarkKey: 'ESTR', benchmarkLabel: '€STR' },
} as const;

export type PocketKey = keyof typeof POCKET_BENCHMARKS;
export type TransparencyMode = 'direct' | 'index_proxy' | 'manual';

export interface ExposureProfile {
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
}

export interface ExposureAsset {
  id: number;
  symbol: string;
  name: string;
  assetType: string;
}

const ETF_RULES: Array<{
  pattern: RegExp;
  pocket: PocketKey;
  geography: string;
  theme?: string;
  index: string;
  proxy: string;
}> = [
  {
    pattern: /us tech|nasdaq/i,
    pocket: 'US_TECH',
    geography: 'États-Unis',
    theme: 'Technologie',
    index: 'Nasdaq-100',
    proxy: 'QQQ',
  },
  {
    pattern: /emerging|emergent/i,
    pocket: 'EMERGING',
    geography: 'Marchés émergents',
    index: 'MSCI Emerging Markets',
    proxy: 'EEM',
  },
  {
    pattern: /world|monde/i,
    pocket: 'WORLD',
    geography: 'Monde développé',
    index: 'MSCI World',
    proxy: 'URTH',
  },
  {
    pattern: /stoxx|europe|euro dividend/i,
    pocket: 'EUROPE',
    geography: 'Europe',
    index: 'STOXX Europe 600',
    proxy: 'VGK',
  },
  {
    pattern: /s&p 500|sp500/i,
    pocket: 'US',
    geography: 'États-Unis',
    index: 'S&P 500',
    proxy: 'SPY',
  },
];

function withPocket(
  asset: ExposureAsset,
  pocket: PocketKey,
  overrides: Partial<ExposureProfile> = {}
): ExposureProfile {
  const benchmark = POCKET_BENCHMARKS[pocket];
  return {
    assetId: asset.id,
    assetClass: 'Fonds actif',
    geography: null,
    style: null,
    theme: null,
    pocketKey: pocket,
    benchmarkKey: benchmark.benchmarkKey,
    transparencyMode: 'manual',
    referenceIndex: null,
    proxyTicker: null,
    source: 'automatic',
    ...overrides,
  };
}

export function inferExposureProfile(asset: ExposureAsset): ExposureProfile {
  const text = `${asset.symbol} ${asset.name}`;
  if (/scpi|iroko/i.test(text)) {
    return withPocket(asset, 'EUROPE', {
      assetClass: 'Immobilier',
      geography: 'Europe',
      pocketKey: null,
      benchmarkKey: null,
    });
  }
  if (asset.assetType === 'cash_equivalent' || /fonds euro|cash/i.test(text)) {
    return withPocket(asset, 'CASH_EUR', { assetClass: 'Liquidités', geography: 'Zone euro' });
  }
  if (asset.symbol.startsWith('US') && !/\b(?:fund|fonds|etf)\b/i.test(text)) {
    return withPocket(asset, 'US', {
      assetClass: 'Action',
      geography: 'États-Unis',
      transparencyMode: 'direct',
    });
  }
  const isIndexFund =
    asset.assetType === 'etf' || /\bucits etf\b|msci|stoxx|s&p|us tech esg/i.test(text);
  const etfRule = isIndexFund ? ETF_RULES.find((rule) => rule.pattern.test(text)) : undefined;
  if (etfRule) {
    return withPocket(asset, etfRule.pocket, {
      assetClass: 'ETF',
      geography: etfRule.geography,
      theme: etfRule.theme ?? null,
      transparencyMode: 'index_proxy',
      referenceIndex: etfRule.index,
      proxyTicker: etfRule.proxy,
    });
  }
  if (asset.symbol.startsWith('FR') && asset.assetType === 'action') {
    return withPocket(asset, 'EUROPE', {
      assetClass: 'Action',
      geography: 'Europe',
      transparencyMode: 'direct',
    });
  }
  if (/^(?:CN|HK)/.test(asset.symbol) && asset.assetType === 'action') {
    return withPocket(asset, 'EMERGING', {
      assetClass: 'Action',
      geography: 'Marchés émergents',
      transparencyMode: 'direct',
    });
  }
  if (/small|\bmid\b|mid.?cap/i.test(text)) {
    return withPocket(asset, 'EUROPE_SMALL', { geography: 'Europe', style: 'Small & Mid Cap' });
  }
  if (/emergent|emerging/i.test(text)) {
    return withPocket(asset, 'EMERGING', { geography: 'Marchés émergents' });
  }
  if (/u\.s\.|usa|americ/i.test(text)) {
    return withPocket(asset, 'US', { geography: 'États-Unis' });
  }
  if (/world|monde|global/i.test(text)) {
    return withPocket(asset, 'WORLD', { geography: 'Monde développé' });
  }
  if (/europe|euro/i.test(text)) {
    return withPocket(asset, 'EUROPE', { geography: 'Europe' });
  }
  const direct = asset.assetType === 'action';
  return {
    ...withPocket(asset, 'EUROPE', {
      assetClass: direct ? 'Action' : 'Autre',
      pocketKey: null,
      benchmarkKey: null,
    }),
    transparencyMode: direct ? 'direct' : 'manual',
  };
}
