import { getAssetDisplayLabel } from '@/lib/domain/portfolio';

import { formatCurrency } from '../portfolio-formatters';
import type { PortfolioPageData } from '../queries';

type Price = PortfolioPageData['prices'][number];
type FxRate = PortfolioPageData['fxRates'][number];

export function PortfolioMarketHistory({
  fxRates,
  prices,
}: {
  fxRates: FxRate[];
  prices: Price[];
}) {
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <PriceHistory prices={prices} />
      <FxRateHistory fxRates={fxRates} />
    </div>
  );
}

function PriceHistory({ prices }: { prices: Price[] }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white shadow-sm overflow-hidden">
      <h4 className="bg-slate-50 border-b border-slate-100 px-4 py-3 text-xs font-semibold uppercase text-slate-500 flex items-center justify-between">
        <span>Derniers prix enregistrés</span>
        <span className="text-[10px] text-slate-400">Total : {prices.length}</span>
      </h4>
      <div className="max-h-[300px] overflow-y-auto divide-y divide-slate-100">
        {prices.slice(0, 50).map((price) => (
          <div
            className="flex items-center justify-between px-4 py-2.5 text-sm hover:bg-slate-50 transition"
            key={price.id}
          >
            <div>
              <span className="font-semibold text-slate-800">
                {getAssetDisplayLabel({
                  symbol: price.assetSymbol,
                  name: price.assetName,
                })}
              </span>
              <span className="text-slate-400 text-xs ml-2">({price.date})</span>
            </div>
            <div className="font-medium text-slate-900">
              {formatCurrency(price.priceCents, price.currency)}
            </div>
          </div>
        ))}
        {prices.length === 0 && (
          <div className="p-4 text-center text-slate-400 text-sm">
            Aucun cours de clôture enregistré.
          </div>
        )}
      </div>
    </div>
  );
}

function FxRateHistory({ fxRates }: { fxRates: FxRate[] }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white shadow-sm overflow-hidden">
      <h4 className="bg-slate-50 border-b border-slate-100 px-4 py-3 text-xs font-semibold uppercase text-slate-500 flex items-center justify-between">
        <span>Dernières parités de change</span>
        <span className="text-[10px] text-slate-400">Total : {fxRates.length}</span>
      </h4>
      <div className="max-h-[300px] overflow-y-auto divide-y divide-slate-100">
        {fxRates.slice(0, 50).map((fx) => (
          <div
            className="flex items-center justify-between px-4 py-2.5 text-sm hover:bg-slate-50 transition"
            key={fx.id}
          >
            <div>
              <span className="font-semibold text-slate-800">
                {fx.baseCcy} / {fx.quoteCcy}
              </span>
              <span className="text-slate-400 text-xs ml-2">({fx.asof})</span>
            </div>
            <div className="font-medium text-slate-900">{fx.rate.toFixed(4)}</div>
          </div>
        ))}
        {fxRates.length === 0 && (
          <div className="p-4 text-center text-slate-400 text-sm">
            Aucune parité de change enregistrée.
          </div>
        )}
      </div>
    </div>
  );
}
