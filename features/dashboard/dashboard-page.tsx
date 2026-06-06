import {
  ArrowDownRight,
  ArrowUpRight,
  AlertTriangle,
  BadgeEuro,
  CircleDollarSign,
  Clock3,
  ShieldCheck,
  Award,
} from 'lucide-react';

import { getDataQualityData } from '@/features/data-quality/queries';
import { getDashboardData } from '@/features/dashboard/queries';
import { formatEuros, formatPercent, formatSignedEuros } from '@/lib/domain/format';
import type { DataScope } from '@/lib/domain/scope';

const formatter = new Intl.DateTimeFormat('fr-FR', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
});

export function DashboardPage({ scope }: { scope: DataScope }) {
  const dataQuality = getDataQualityData(scope);
  const data = getDashboardData(scope, dataQuality.scopeLabel);
  const { summary } = data;
  const qualitySummary = dataQuality.summary;
  const latestTransactionLabel = summary.latestTransactionDate
    ? formatter.format(new Date(summary.latestTransactionDate))
    : 'Aucune opération';

  return (
    <div className="px-5 py-5 lg:px-8 lg:py-7">
      <header className="mb-7 flex flex-col gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-sm font-medium text-slate-500">{data.personName}</p>
          <h2 className="mt-1 text-3xl font-semibold tracking-normal text-slate-950">
            {"Vue d'ensemble"}
          </h2>
        </div>
        <div className="flex items-center gap-2 text-sm text-slate-500">
          <BadgeEuro aria-hidden="true" className="size-4" />
          <span>Période active : {data.month}</span>
        </div>
      </header>

      <section
        className="grid gap-3 md:grid-cols-2 xl:grid-cols-4"
        aria-label="Indicateurs principaux"
      >
        <Metric label="Patrimoine net" value={formatEuros(summary.netWorthCents)} tone="strong" />
        <Metric label="Liquidités" value={formatEuros(summary.liquidAssetsCents)} />
        <Metric label="Actifs investis" value={formatEuros(summary.investedAssetsCents)} />
        <Metric label="Dette restante" value={formatEuros(summary.debtCents)} tone="warning" />
      </section>

      <section className="mt-6 grid gap-6 xl:grid-cols-[1fr_380px]">
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="mb-5 flex items-center justify-between gap-4">
            <div>
              <h3 className="text-lg font-semibold">Flux du mois</h3>
              <p className="mt-1 text-sm text-slate-500">
                Synthèse basée sur les transactions locales.
              </p>
            </div>
            <CircleDollarSign aria-hidden="true" className="size-5 text-slate-400" />
          </div>

          <div className="grid gap-3 md:grid-cols-3">
            <FlowMetric icon="in" label="Entrées" value={formatEuros(summary.monthInflowCents)} />
            <FlowMetric icon="out" label="Sorties" value={formatEuros(summary.monthOutflowCents)} />
            <FlowMetric
              icon="net"
              label="Épargne"
              value={formatSignedEuros(summary.monthSavingsCents)}
            />
          </div>

          <div className="mt-5 grid gap-3 border-t border-slate-100 pt-5 md:grid-cols-3">
            <CompactMetric
              label="Épargne 12 mois"
              value={formatSignedEuros(summary.trailingTwelveMonthSavingsCents)}
            />
            <CompactMetric
              label="Taux d'épargne 12 mois"
              value={
                summary.trailingTwelveMonthSavingsRate === null
                  ? 'n/a'
                  : formatPercent(summary.trailingTwelveMonthSavingsRate)
              }
            />
            <CompactMetric label="Mois couverts" value={`${summary.cashflowCoverageMonths}/12`} />
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <h3 className="text-lg font-semibold">Dernières opérations</h3>
          <div className="mt-4 divide-y divide-slate-100">
            {data.recentTransactions.map((transaction) => (
              <div
                className="flex items-center justify-between gap-4 py-3"
                key={`${transaction.bookedAt}-${transaction.label}`}
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-950">{transaction.label}</p>
                  <p className="mt-1 text-xs text-slate-500">
                    {formatter.format(new Date(transaction.bookedAt))} · {transaction.category}
                  </p>
                </div>
                <p
                  className={`shrink-0 text-sm font-semibold ${
                    transaction.direction === 'inflow' ? 'text-emerald-700' : 'text-slate-700'
                  }`}
                >
                  {transaction.direction === 'inflow'
                    ? formatSignedEuros(transaction.amountCents)
                    : formatSignedEuros(-transaction.amountCents)}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mt-6 grid gap-6 xl:grid-cols-[1fr_380px]">
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <h3 className="text-lg font-semibold">Allocation simple</h3>
          <div className="mt-5 space-y-4">
            {summary.allocation.map((slice) => (
              <AllocationRow
                key={slice.label}
                label={slice.label}
                value={formatEuros(slice.valueCents)}
                share={slice.share}
              />
            ))}
          </div>
        </div>

        <div className="space-y-6">
          {/* Jalon Patrimonial */}
          <div className="rounded-lg border border-slate-200 bg-white p-5">
            <div className="mb-4 flex items-center gap-2">
              <Award aria-hidden="true" className="size-5 text-indigo-600" />
              <h3 className="text-lg font-semibold">Jalon patrimonial</h3>
            </div>

            <div className="space-y-3">
              <div className="flex justify-between items-baseline">
                <span className="text-xs font-bold text-slate-500 uppercase">Niveau actuel</span>
                <span className="text-sm font-semibold text-slate-900">
                  Niveau {data.milestoneProgress.currentMilestone.level} ·{' '}
                  {data.milestoneProgress.currentMilestone.label}
                </span>
              </div>

              <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-indigo-600 transition-all duration-500"
                  style={{ width: `${Math.round(data.milestoneProgress.progressPct)}%` }}
                />
              </div>

              <div className="flex justify-between items-center text-[11px] text-slate-500">
                <span>Progression : {Math.round(data.milestoneProgress.progressPct)}%</span>
                {data.milestoneProgress.nextMilestone ? (
                  <span>
                    Prochain seuil :{' '}
                    {formatEuros(data.milestoneProgress.nextMilestone.thresholdCents)}
                  </span>
                ) : (
                  <span className="text-indigo-600 font-semibold">Niveau maximum atteint !</span>
                )}
              </div>

              {data.milestoneProgress.nextMilestone && (
                <p className="text-xs text-slate-600 bg-slate-50 border border-slate-100 rounded p-2 mt-1">
                  Encore <strong>{formatEuros(data.milestoneProgress.centsToNext)}</strong> pour
                  atteindre le niveau suivant :{' '}
                  <strong>
                    Niveau {data.milestoneProgress.nextMilestone.level} -{' '}
                    {data.milestoneProgress.nextMilestone.label}
                  </strong>
                  .
                </p>
              )}
            </div>
          </div>

          {/* Qualité des données */}
          <div className="rounded-lg border border-slate-200 bg-white p-5">
            <div className="mb-4 flex items-center gap-2">
              <ShieldCheck aria-hidden="true" className="size-5 text-emerald-700" />
              <h3 className="text-lg font-semibold">Qualité des données</h3>
            </div>
            <div className="space-y-3 text-sm">
              <StatusLine label="Score qualite" value={`${qualitySummary.score}/100`} />
              <StatusLine
                icon={
                  qualitySummary.highCount > 0 ? (
                    <AlertTriangle aria-hidden="true" className="size-4 text-red-600" />
                  ) : undefined
                }
                label="Alertes fortes"
                value={String(qualitySummary.highCount)}
              />
              <StatusLine
                icon={<Clock3 aria-hidden="true" className="size-4" />}
                label="Dernière opération"
                value={latestTransactionLabel}
              />
              <StatusLine
                label="Couverture cashflow"
                value={`${summary.cashflowCoverageMonths} mois sur 12`}
              />
              <StatusLine label="Source actuelle" value="SQLite local demo" />
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

function Metric({
  label,
  value,
  tone = 'default',
}: {
  label: string;
  value: string;
  tone?: 'default' | 'strong' | 'warning';
}) {
  const toneClass =
    tone === 'strong'
      ? 'border-slate-950'
      : tone === 'warning'
        ? 'border-amber-300'
        : 'border-slate-200';

  return (
    <div className={`rounded-lg border bg-white p-4 ${toneClass}`}>
      <p className="text-sm font-medium text-slate-500">{label}</p>
      <p className="mt-3 text-2xl font-semibold text-slate-950">{value}</p>
    </div>
  );
}

function FlowMetric({
  icon,
  label,
  value,
}: {
  icon: 'in' | 'out' | 'net';
  label: string;
  value: string;
}) {
  const Icon = icon === 'in' ? ArrowUpRight : icon === 'out' ? ArrowDownRight : BadgeEuro;

  return (
    <div className="rounded-md border border-slate-100 bg-slate-50 p-4">
      <div className="mb-3 flex items-center gap-2 text-sm font-medium text-slate-500">
        <Icon aria-hidden="true" className="size-4" />
        <span>{label}</span>
      </div>
      <p className="text-xl font-semibold text-slate-950">{value}</p>
    </div>
  );
}

function CompactMetric({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs font-medium uppercase text-slate-500">{label}</p>
      <p className="mt-1 text-lg font-semibold text-slate-950">{value}</p>
    </div>
  );
}

function AllocationRow({ label, value, share }: { label: string; value: string; share: number }) {
  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-4 text-sm">
        <span className="font-medium text-slate-700">{label}</span>
        <span className="text-slate-500">
          {value} · {formatPercent(share)}
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-slate-100">
        <div
          className="h-full rounded-full bg-slate-950"
          style={{ width: `${Math.round(share * 100)}%` }}
        />
      </div>
    </div>
  );
}

function StatusLine({
  icon,
  label,
  value,
}: {
  icon?: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-md bg-slate-50 px-3 py-2">
      <span className="flex items-center gap-2 text-slate-500">
        {icon}
        {label}
      </span>
      <span className="font-medium text-slate-950">{value}</span>
    </div>
  );
}
