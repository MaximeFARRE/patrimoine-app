import { formatEuros, formatPercent } from '@/lib/domain/format';
import type {
  AllocationItem,
  TransparencyAnalysis,
} from '@/lib/domain/portfolio-transparency-types';

function Metric({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-2 text-2xl font-bold text-slate-950">{value}</p>
      <p className="mt-1 text-xs text-slate-500">{note}</p>
    </div>
  );
}

function AllocationCard({ title, items }: { title: string; items: AllocationItem[] }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="font-semibold text-slate-950">{title}</h2>
      <div className="mt-4 space-y-3">
        {items.length === 0 ? (
          <p className="text-sm text-slate-500">Aucune donnée classifiée.</p>
        ) : (
          items.slice(0, 8).map((item) => (
            <div key={item.label}>
              <div className="mb-1 flex items-center justify-between gap-3 text-xs">
                <span className="truncate font-medium text-slate-700">{item.label}</span>
                <span className="tabular-nums text-slate-500">
                  {formatPercent(item.percentage)}
                </span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-slate-800"
                  style={{ width: `${Math.min(item.percentage * 100, 100)}%` }}
                />
              </div>
            </div>
          ))
        )}
      </div>
    </section>
  );
}

export function TransparencyOverview({ analysis }: { analysis: TransparencyAnalysis }) {
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metric
          label="Portefeuille analysé"
          value={formatEuros(analysis.totalValueCents)}
          note="Positions valorisées incluses"
        />
        <Metric
          label="Actifs classifiés"
          value={formatPercent(analysis.classifiedPercentage)}
          note="Classe, zone et poche modifiables"
        />
        <Metric
          label="Couverture sous-jacents"
          value={formatPercent(analysis.lookThroughCoveragePercentage)}
          note="Actions directes + principales lignes d’ETF"
        />
        <Metric
          label="Magnificent Seven"
          value={formatPercent(analysis.magnificentSevenPercentage)}
          note="Exposition directe et via les ETF transparisés"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <AllocationCard title="Par classe d’actifs" items={analysis.byAssetClass} />
        <AllocationCard title="Par zone géographique" items={analysis.byGeography} />
        <AllocationCard title="Par style" items={analysis.byStyle} />
      </div>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="font-semibold text-slate-950">Principales expositions sous-jacentes</h2>
          <p className="mt-1 text-xs text-slate-500">
            Les mêmes sociétés sont regroupées entre détention directe et ETF.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
              <tr>
                <th className="px-5 py-3">Sous-jacent</th>
                <th className="px-5 py-3">Secteur / pays</th>
                <th className="px-5 py-3 text-right">Exposition</th>
                <th className="px-5 py-3 text-right">Poids portefeuille</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {analysis.topUnderlying.slice(0, 15).map((item) => (
                <tr key={item.symbol}>
                  <td className="px-5 py-3">
                    <span className="font-medium text-slate-900">{item.label}</span>
                    <span className="ml-2 text-xs text-slate-400">{item.symbol}</span>
                  </td>
                  <td className="px-5 py-3 text-slate-500">
                    {[item.sector, item.geography].filter(Boolean).join(' · ') || '—'}
                  </td>
                  <td className="px-5 py-3 text-right tabular-nums text-slate-700">
                    {formatEuros(item.valueCents)}
                  </td>
                  <td className="px-5 py-3 text-right font-medium tabular-nums">
                    {formatPercent(item.percentage)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
