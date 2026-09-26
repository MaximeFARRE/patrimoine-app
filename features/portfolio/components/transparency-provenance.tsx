import { Database, Pencil, ScanSearch } from 'lucide-react';

import type { PortfolioTransparencyData } from '../transparency-types';

export function TransparencyProvenance({
  provenance,
}: {
  provenance: PortfolioTransparencyData['provenance'];
}) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div>
        <h2 className="font-semibold text-slate-950">Provenance des informations</h2>
        <p className="mt-1 text-xs text-slate-500">
          « Déduit localement » ne signifie pas que la classification vient de Yahoo Finance.
        </p>
      </div>
      <div className="mt-4 grid gap-3 lg:grid-cols-3">
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-amber-950">
            <ScanSearch className="h-4 w-4" /> Déduction locale
          </div>
          <p className="mt-2 text-2xl font-bold text-amber-950">
            {provenance.locallyInferredAssets} actifs
          </p>
          <p className="mt-1 text-xs leading-relaxed text-amber-800">
            Classe, zone et poche estimées à partir du type, de l’ISIN et du nom. Pour les fonds
            actifs, le nom est la source principale.
          </p>
        </div>
        <div className="rounded-lg border border-blue-200 bg-blue-50 p-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-blue-950">
            <Database className="h-4 w-4" /> Yahoo Finance
          </div>
          <p className="mt-2 text-2xl font-bold text-blue-950">
            {provenance.yahooLookThroughAssets} ETF · {provenance.yahooLookThroughLines} lignes
          </p>
          <p className="mt-1 text-xs leading-relaxed text-blue-800">
            Compositions obtenues via des ETF proxy de l’indice économique. Les{' '}
            {provenance.yahooBenchmarkSeries} historiques de benchmark viennent aussi de proxies
            Yahoo cotés en EUR.
          </p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Pencil className="h-4 w-4" /> Corrections manuelles
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-950">
            {provenance.manuallyClassifiedAssets} actif
            {provenance.manuallyClassifiedAssets > 1 ? 's' : ''}
          </p>
          <p className="mt-1 text-xs leading-relaxed text-slate-600">
            Une classification passe ici dès qu’elle est enregistrée depuis l’éditeur ci-dessous.
          </p>
        </div>
      </div>
    </section>
  );
}
