import { ArrowLeft, Info } from 'lucide-react';
import Link from 'next/link';

import { AppShell } from '@/components/app-shell';
import { ExposureProfileEditor } from '@/features/portfolio/components/exposure-profile-editor';
import { PocketBenchmarkComparison } from '@/features/portfolio/components/pocket-benchmark-comparison';
import { PocketWeightHistoryChart } from '@/features/portfolio/components/pocket-weight-history-chart';
import { TransparencyOverview } from '@/features/portfolio/components/transparency-overview';
import { TransparencyProvenance } from '@/features/portfolio/components/transparency-provenance';
import { TransparencySyncButton } from '@/features/portfolio/components/transparency-sync-button';
import { getPortfolioTransparencyData } from '@/features/portfolio/transparency-queries';
import { getScopeSelectorData } from '@/features/scope/queries';

export const dynamic = 'force-dynamic';

type PageProps = {
  searchParams: Promise<{ scope?: string }>;
};

export default async function Page({ searchParams }: PageProps) {
  const scopeData = getScopeSelectorData((await searchParams).scope);
  const data = getPortfolioTransparencyData(scopeData.activeScope);

  return (
    <AppShell
      activeHref="/portefeuille"
      scopeData={scopeData}
      scopeHref="/portefeuille/transparence"
    >
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
          <div>
            <Link
              className="mb-3 inline-flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-slate-900"
              href={{ pathname: '/portefeuille', query: { scope: scopeData.activeValue } }}
            >
              <ArrowLeft className="h-4 w-4" /> Portefeuille
            </Link>
            <h1 className="text-2xl font-bold tracking-tight text-slate-950">
              Transparisation du portefeuille
            </h1>
            <p className="mt-1 max-w-3xl text-sm text-slate-600">
              Répartition économique, doublons entre lignes et comparaison TWR de chaque poche avec
              son benchmark.
            </p>
          </div>
          <TransparencySyncButton lastSync={data.lastHoldingsSync} />
        </div>

        <div className="flex gap-3 rounded-lg border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900">
          <Info className="mt-0.5 h-4 w-4 shrink-0" />
          <p>
            Pour les ETF synthétiques, les sous-jacents correspondent à l’indice répliqué via un
            proxy, et non au panier de garantie du swap. Les fonds actifs restent volontairement
            classés à un niveau large et modifiable.
          </p>
        </div>

        <TransparencyProvenance provenance={data.provenance} />
        <PocketWeightHistoryChart history={data.pocketWeightHistory} />
        <TransparencyOverview analysis={data.analysis} />
        <PocketBenchmarkComparison pockets={data.pockets} />
        <ExposureProfileEditor assets={data.assets} />
      </div>
    </AppShell>
  );
}
