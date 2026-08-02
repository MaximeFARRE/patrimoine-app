'use client';

import {
  AlertTriangle,
  ArrowDownRight,
  ArrowLeft,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Coins,
  History,
  Landmark,
  ListFilter,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import React, { useState } from 'react';
import { Area, AreaChart, CartesianGrid, Tooltip, XAxis, YAxis } from 'recharts';

import { ChartFrame, StableResponsiveContainer } from '@/components/chart-frame';
import { formatCurrency, formatEuros, formatPercent, formatSignedEuros } from '@/lib/domain/format';
import type { AccountDetailData } from './queries';
import { DeleteAccountButton } from './delete-account-button';
import { EditAccountButton } from './edit-account-button';
import { EditTransactionButton } from '../transactions/edit-transaction-button';

const dateFormatter = new Intl.DateTimeFormat('fr-FR', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
});

const accountTypeLabels: Record<string, string> = {
  checking: 'Compte courant',
  savings: 'Épargne',
  brokerage: 'Bourse / Titres',
  life_insurance: 'Assurance-vie',
  loan: 'Crédit',
  real_estate: 'Immobilier',
  private_equity: 'Private equity',
  business: 'Entreprise',
};

interface AccountDetailPageProps {
  initialData: AccountDetailData;
}

export function AccountDetailPage({ initialData }: AccountDetailPageProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const scope = searchParams.get('scope');
  const returnHref = scope ? `/comptes?scope=${encodeURIComponent(scope)}` : '/comptes';
  const {
    account,
    transactions,
    monthlyBalances,
    qualityIssues,
    accounts,
    investmentPerformance,
    interestSummary,
  } = initialData;

  const [categoryFilter, setCategoryFilter] = useState<string>('all');

  const uniqueCategories = ['all', ...Array.from(new Set(transactions.map((t) => t.category)))];

  const filteredTransactions =
    categoryFilter === 'all'
      ? transactions
      : transactions.filter((t) => t.category === categoryFilter);

  const chartData = monthlyBalances.map((item) => ({
    month: item.month,
    Solde: item.balanceCents / 100,
  }));

  const latestDate = account.latestTransactionDate
    ? dateFormatter.format(new Date(account.latestTransactionDate))
    : 'Aucune opération';

  const handleDeleted = () => {
    router.push(returnHref);
    router.refresh();
  };

  return (
    <div className="px-5 py-5 lg:px-8 lg:py-7">
      {/* Back Link */}
      <div className="mb-4">
        <Link
          href={returnHref}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-800 transition"
        >
          <ArrowLeft className="size-4" />
          <span>Retour aux comptes</span>
        </Link>
      </div>

      {/* Header */}
      <header className="mb-7 flex flex-col gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-3xl font-semibold tracking-normal text-slate-950 truncate">
              {account.name}
            </h2>
            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700 border border-slate-200">
              {accountTypeLabels[account.type] ?? account.type}
            </span>
            {account.institution && (
              <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700 border border-indigo-100">
                {account.institution}
              </span>
            )}
          </div>
          <p className="mt-2 text-sm text-slate-500">
            Devise de référence :{' '}
            <span className="font-semibold text-slate-700">{account.currency}</span>
          </p>
        </div>
        <div className="flex items-center gap-2">
          <EditAccountButton account={account} />
          <DeleteAccountButton
            accountId={account.id}
            accountName={account.name}
            onSuccess={handleDeleted}
          />
        </div>
      </header>

      {/* KPIs */}
      <section
        className="grid gap-4 md:grid-cols-2 xl:grid-cols-4"
        aria-label="Indicateurs de compte"
      >
        <div className="rounded-lg border border-slate-200 bg-white p-5 flex justify-between items-start">
          <div className="space-y-1">
            <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
              Solde actuel
            </p>
            <p
              className={`text-2xl font-bold tracking-tight ${
                account.balanceCents < 0 ? 'text-amber-700' : 'text-slate-900'
              }`}
            >
              {account.currency === 'EUR'
                ? formatEuros(account.balanceCents)
                : formatCurrency(account.nativeBalanceCents, account.currency)}
            </p>
            <p className="text-xs text-slate-500 font-medium">
              {account.currency === 'EUR'
                ? 'Solde calculé temps réel'
                : account.isFxMissing
                  ? `Taux ${account.currency}/EUR manquant`
                  : `${formatEuros(account.balanceCents)} au taux de ${account.fxRate?.toFixed(4)}`}
            </p>
          </div>
          <div className="bg-slate-50 p-2 rounded-lg border border-slate-100">
            <Coins className="size-5 text-slate-600" />
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5 flex justify-between items-start">
          <div className="space-y-1">
            <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
              Opérations
            </p>
            <p className="text-2xl font-bold text-slate-900 tracking-tight">
              {account.transactionCount}
            </p>
            <p className="text-xs text-slate-500 font-medium">Total des mouvements</p>
          </div>
          <div className="bg-slate-50 p-2 rounded-lg border border-slate-100">
            <History className="size-5 text-slate-600" />
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5 flex justify-between items-start">
          <div className="space-y-1">
            <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
              Dernière opération
            </p>
            <p className="text-2xl font-bold text-slate-900 tracking-tight truncate max-w-[190px]">
              {latestDate}
            </p>
            <p className="text-xs text-slate-500 font-medium">Date du dernier mouvement</p>
          </div>
          <div className="bg-slate-50 p-2 rounded-lg border border-slate-100">
            <Clock className="size-5 text-slate-600" />
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5 flex justify-between items-start">
          <div className="space-y-1">
            <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
              Solde initial
            </p>
            <p className="text-2xl font-bold text-slate-900 tracking-tight">
              {formatCurrency(account.openingBalanceCents, account.currency)}
            </p>
            <p className="text-xs text-slate-500 font-medium">Solde à la création</p>
          </div>
          <div className="bg-slate-50 p-2 rounded-lg border border-slate-100">
            <Landmark className="size-5 text-slate-600" />
          </div>
        </div>
      </section>

      {investmentPerformance ? (
        <section
          aria-label="Performance de l'assurance-vie"
          className="mt-4 grid gap-4 md:grid-cols-3"
        >
          <PerformanceMetric
            label="Versements nets"
            value={formatEuros(investmentPerformance.netContributionsCents)}
          />
          <PerformanceMetric
            label="Gain depuis l'origine"
            tone={investmentPerformance.gainCents >= 0 ? 'positive' : 'negative'}
            value={`${formatSignedEuros(investmentPerformance.gainCents)} (${formatNullablePercent(
              investmentPerformance.gainPercent
            )})`}
          />
          <PerformanceMetric
            label="Rendement annualisé (TRI)"
            tone={(investmentPerformance.annualizedReturn ?? 0) >= 0 ? 'positive' : 'negative'}
            value={formatNullablePercent(investmentPerformance.annualizedReturn)}
          />
        </section>
      ) : null}

      {interestSummary || account.interestRateAnnual !== null ? (
        <section aria-label="Rémunération du compte" className="mt-4 grid gap-4 md:grid-cols-3">
          <PerformanceMetric
            label="Intérêts reçus sur 12 mois"
            value={
              interestSummary
                ? formatCurrency(interestSummary.receivedNativeCents, account.currency)
                : 'Aucun versement reconnu'
            }
          />
          <PerformanceMetric
            label="Taux annuel courant"
            value={
              account.interestRateAnnual === null
                ? 'Non renseigné'
                : `${account.interestRateAnnual}%`
            }
          />
          <PerformanceMetric
            label="Rendement réalisé annualisé"
            value={
              interestSummary?.realizedAnnualRate === null || !interestSummary
                ? 'Non calculable'
                : `${interestSummary.realizedAnnualRate.toFixed(2)}%`
            }
          />
        </section>
      ) : null}

      {/* Main Grid */}
      <section className="mt-8 grid gap-6 xl:grid-cols-[1fr_400px]">
        {/* Left Column */}
        <div className="space-y-6">
          {/* Chart */}
          <div className="rounded-lg border border-slate-200 bg-white p-5 lg:p-6">
            <h3 className="text-lg font-semibold text-slate-950 mb-4">
              Évolution mensuelle du solde (12 derniers mois)
            </h3>
            <ChartFrame className="h-80 w-full">
              <StableResponsiveContainer>
                <AreaChart data={chartData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                  <defs>
                    <linearGradient id="colorBalance" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#6366f1" stopOpacity={0.15} />
                      <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis
                    dataKey="month"
                    tickLine={false}
                    axisLine={false}
                    stroke="#64748b"
                    className="text-xs font-medium"
                  />
                  <YAxis
                    tickLine={false}
                    axisLine={false}
                    stroke="#64748b"
                    className="text-xs font-medium"
                    tickFormatter={(value) => `${value} €`}
                  />
                  <Tooltip
                    formatter={(value) => [`${Number(value).toLocaleString('fr-FR')} €`]}
                    contentStyle={{
                      backgroundColor: '#fff',
                      border: '1px solid #e2e8f0',
                      borderRadius: '8px',
                      boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.05)',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="Solde"
                    stroke="#6366f1"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#colorBalance)"
                  />
                </AreaChart>
              </StableResponsiveContainer>
            </ChartFrame>
          </div>

          {/* Transactions List */}
          <div className="rounded-lg border border-slate-200 bg-white">
            <div className="border-b border-slate-100 px-5 py-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-lg font-semibold text-slate-950">Mouvements de compte</h3>
                <p className="text-sm text-slate-500">Historique complet des opérations</p>
              </div>
              <div className="flex items-center gap-2">
                <ListFilter className="size-4 text-slate-400" />
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 outline-none hover:bg-slate-50 cursor-pointer"
                >
                  <option value="all">Toutes les catégories</option>
                  {uniqueCategories
                    .filter((c) => c !== 'all')
                    .map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                </select>
              </div>
            </div>

            <div className="divide-y divide-slate-100 max-h-[500px] overflow-y-auto px-5">
              {filteredTransactions.length === 0 ? (
                <div className="py-8 text-center text-sm text-slate-500">
                  Aucune opération ne correspond aux critères.
                </div>
              ) : (
                filteredTransactions.map((tx) => {
                  const Icon = tx.direction === 'inflow' ? ArrowUpRight : ArrowDownRight;
                  const signedAmount = tx.direction === 'inflow' ? tx.amountCents : -tx.amountCents;

                  return (
                    <div key={tx.id} className="flex items-center justify-between gap-4 py-3.5">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <Icon
                            aria-hidden="true"
                            className={`size-4 shrink-0 ${
                              tx.direction === 'inflow' ? 'text-emerald-600' : 'text-slate-400'
                            }`}
                          />
                          <p className="truncate text-sm font-semibold text-slate-900">
                            {tx.label}
                          </p>
                        </div>
                        <p className="mt-1 text-xs text-slate-500">
                          {dateFormatter.format(new Date(tx.bookedAt))} ·{' '}
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 font-medium text-slate-600 border border-slate-100">
                            {tx.category}
                          </span>
                          {tx.isExcludedFromCashflow ? ' · Hors revenus/dépenses' : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <p
                          className={`text-sm font-semibold ${
                            tx.direction === 'inflow' ? 'text-emerald-600' : 'text-slate-700'
                          }`}
                        >
                          {tx.currency === 'EUR'
                            ? formatSignedEuros(signedAmount)
                            : `${tx.direction === 'inflow' ? '+' : '-'}${formatCurrency(
                                tx.amountCents,
                                tx.currency
                              )}`}
                        </p>
                        <EditTransactionButton transaction={tx} accounts={accounts} />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Right Column */}
        <div className="space-y-6">
          {/* Quality Alerts */}
          <div className="rounded-lg border border-slate-200 bg-white p-5 lg:p-6">
            <div className="flex items-center justify-between mb-4 border-b border-slate-100 pb-3">
              <h3 className="text-base font-semibold text-slate-950 flex items-center gap-2">
                <AlertTriangle className="size-4.5 text-amber-500" />
                <span>Diagnostics qualité</span>
              </h3>
              <span
                className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
                  qualityIssues.length === 0
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-100'
                    : 'bg-amber-50 text-amber-700 border border-amber-100'
                }`}
              >
                {qualityIssues.length} signalement{qualityIssues.length > 1 ? 's' : ''}
              </span>
            </div>

            {qualityIssues.length === 0 ? (
              <div className="flex items-start gap-3 rounded-lg border border-emerald-100 bg-emerald-50/50 p-4 text-emerald-950">
                <CheckCircle2 className="size-5 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-semibold">Aucune anomalie détectée</p>
                  <p className="mt-1 text-xs text-emerald-700">
                    Les données de ce compte sont saines et cohérentes.
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {qualityIssues.map((issue) => {
                  const severityClass =
                    issue.severity === 'high'
                      ? 'border-red-100 bg-red-50/50 text-red-950'
                      : issue.severity === 'medium'
                        ? 'border-amber-100 bg-amber-50/50 text-amber-950'
                        : 'border-slate-100 bg-slate-50/50 text-slate-950';

                  const badgeClass =
                    issue.severity === 'high'
                      ? 'bg-red-100 text-red-700'
                      : issue.severity === 'medium'
                        ? 'bg-amber-100 text-amber-700'
                        : 'bg-slate-100 text-slate-600';

                  return (
                    <div
                      key={issue.id}
                      className={`flex flex-col gap-1.5 rounded-lg border p-4 text-sm ${severityClass}`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold">{issue.title}</span>
                        <span
                          className={`text-[10px] uppercase font-bold px-1.5 py-0.5 rounded ${badgeClass}`}
                        >
                          {issue.severity}
                        </span>
                      </div>
                      <p className="text-xs opacity-85 leading-relaxed">{issue.description}</p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Account Details Metadata */}
          <div className="rounded-lg border border-slate-200 bg-white p-5 lg:p-6">
            <h3 className="text-base font-semibold text-slate-950 mb-4 border-b border-slate-100 pb-3">
              Informations détaillées
            </h3>
            <dl className="space-y-3.5 text-sm">
              <div className="flex justify-between border-b border-slate-50 pb-2">
                <dt className="text-slate-400 font-medium">Type de compte</dt>
                <dd className="font-semibold text-slate-700">
                  {accountTypeLabels[account.type] ?? account.type}
                </dd>
              </div>
              <div className="flex justify-between border-b border-slate-50 pb-2">
                <dt className="text-slate-400 font-medium">Établissement</dt>
                <dd className="font-semibold text-slate-700">
                  {account.institution ?? 'Non renseigné'}
                </dd>
              </div>
              <div className="flex justify-between border-b border-slate-50 pb-2">
                <dt className="text-slate-400 font-medium">Devise</dt>
                <dd className="font-semibold text-slate-700">{account.currency}</dd>
              </div>
              <div className="flex justify-between border-b border-slate-50 pb-2">
                <dt className="text-slate-400 font-medium">Solde initial</dt>
                <dd className="font-semibold text-slate-700">
                  {formatCurrency(account.openingBalanceCents, account.currency)}
                </dd>
              </div>
              {account.cashBalanceCents !== null && (
                <>
                  <div className="flex justify-between border-b border-slate-50 pb-2">
                    <dt className="text-slate-400 font-medium">Poche espèces (liquidités)</dt>
                    <dd className="font-semibold text-slate-700">
                      {account.nativeCashBalanceCents === null
                        ? formatEuros(account.cashBalanceCents)
                        : formatCurrency(account.nativeCashBalanceCents, account.currency)}
                    </dd>
                  </div>
                  <div className="flex justify-between border-b border-slate-50 pb-2">
                    <dt className="text-slate-400 font-medium">Part investie (titres / actifs)</dt>
                    <dd className="font-semibold text-slate-700">
                      {formatEuros(account.balanceCents - account.cashBalanceCents)}
                    </dd>
                  </div>
                </>
              )}
              {account.interestRateAnnual !== null && (
                <div className="flex justify-between border-b border-slate-50 pb-2">
                  <dt className="text-slate-400 font-medium">Taux d&apos;intérêt annuel</dt>
                  <dd className="font-semibold text-slate-700">{account.interestRateAnnual}%</dd>
                </div>
              )}
              {account.currency !== 'EUR' && account.fxRate !== null && (
                <div className="flex justify-between border-b border-slate-50 pb-2">
                  <dt className="text-slate-400 font-medium">Dernier taux vers EUR</dt>
                  <dd className="font-semibold text-slate-700">
                    {account.fxRate.toFixed(4)} · {account.fxRateDate}
                  </dd>
                </div>
              )}
              <div className="flex justify-between">
                <dt className="text-slate-400 font-medium">Identifiant du compte</dt>
                <dd className="font-mono text-xs font-semibold text-slate-500">ID #{account.id}</dd>
              </div>
            </dl>
          </div>
        </div>
      </section>
    </div>
  );
}

function PerformanceMetric({
  label,
  value,
  tone = 'default',
}: {
  label: string;
  value: string;
  tone?: 'default' | 'positive' | 'negative';
}) {
  const valueClass =
    tone === 'positive'
      ? 'text-emerald-700'
      : tone === 'negative'
        ? 'text-rose-700'
        : 'text-slate-950';
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4">
      <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">{label}</p>
      <p className={`mt-2 text-xl font-bold ${valueClass}`}>{value}</p>
    </div>
  );
}

function formatNullablePercent(value: number | null): string {
  return value === null ? 'Non calculable' : formatPercent(value);
}
