import { formatEuros } from '@/lib/domain/format';

import type { PrivateAssetsPageData } from '../queries';

type PrivateAssetsSummaryData = Pick<
  PrivateAssetsPageData,
  | 'totalPrivateAssetsQuotePartCents'
  | 'totalRealEstateQuotePartCents'
  | 'totalCompanyQuotePartCents'
  | 'totalPrivateEquityQuotePartCents'
>;

const cards: Array<{
  label: string;
  valueKey: keyof PrivateAssetsSummaryData;
  detail: string;
}> = [
  {
    label: 'Total actifs non cotés',
    valueKey: 'totalPrivateAssetsQuotePartCents',
    detail: 'Valeur nette (quote-part du scope)',
  },
  {
    label: 'Immobilier physique',
    valueKey: 'totalRealEstateQuotePartCents',
    detail: 'Quote-part nette du scope',
  },
  {
    label: 'Sociétés / Parts',
    valueKey: 'totalCompanyQuotePartCents',
    detail: 'Quote-part nette du scope',
  },
  {
    label: 'Private Equity',
    valueKey: 'totalPrivateEquityQuotePartCents',
    detail: 'Quote-part nette du scope',
  },
];

export function PrivateAssetsSummary({ data }: { data: PrivateAssetsSummaryData }) {
  return (
    <section className="grid gap-4 md:grid-cols-4 mb-8">
      {cards.map((card) => (
        <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm" key={card.label}>
          <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
            {card.label}
          </p>
          <p className="text-2xl font-bold text-slate-950 mt-1 tracking-tight">
            {formatEuros(data[card.valueKey])}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">{card.detail}</p>
        </div>
      ))}
    </section>
  );
}
