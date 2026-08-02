import { ArrowDownRight, ArrowUpRight, Landmark, WalletCards } from 'lucide-react';
import Link from 'next/link';

import {
  getAccountsPageData,
  type AccountListItem,
  type TransactionListItem,
} from '@/features/accounts/queries';
import { formatCurrency, formatEuros, formatPercent, formatSignedEuros } from '@/lib/domain/format';
import type { DataScope } from '@/lib/domain/scope';
import { getSharingOverview } from '../sharing/queries';
import { SharingOverview } from '../sharing/sharing-overview';
import { AddAccountButton } from './add-account-button';
import { DeleteAccountButton } from './delete-account-button';

const dateFormatter = new Intl.DateTimeFormat('fr-FR', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
});

const accountTypeLabels: Record<string, string> = {
  checking: 'Compte courant',
  savings: 'Épargne',
  brokerage: 'Bourse',
  life_insurance: 'Assurance-vie',
  loan: 'Crédit',
  real_estate: 'Immobilier',
  private_equity: 'Private equity',
  business: 'Entreprise',
};

export function AccountsPage({ scope, scopeValue }: { scope: DataScope; scopeValue: string }) {
  const data = getAccountsPageData(scope);
  const sharing = getSharingOverview();
  const foreignExposures = data.currencyExposure.filter((exposure) => exposure.currency !== 'EUR');

  return (
    <div className="px-5 py-5 lg:px-8 lg:py-7">
      <header className="mb-7 flex flex-col gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-sm font-medium text-slate-500">Comptes et opérations</p>
          <h2 className="mt-1 text-3xl font-semibold tracking-normal text-slate-950">Comptes</h2>
        </div>
        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
          <div className="flex items-center gap-2 text-sm text-slate-500">
            <WalletCards aria-hidden="true" className="size-4" />
            <span>{data.accounts.length} comptes suivis</span>
          </div>
          <AddAccountButton personId={scope.type === 'person' ? scope.personId : null} />
        </div>
      </header>

      <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-4" aria-label="Synthese comptes">
        <Metric
          label="Solde net"
          value={formatEuros(data.totals.totalBalanceCents)}
          tone="strong"
        />
        <Metric label="Liquidités" value={formatEuros(data.totals.liquidBalanceCents)} />
        <Metric label="Investi" value={formatEuros(data.totals.investedBalanceCents)} />
        <Metric label="Dette" value={formatEuros(data.totals.debtCents)} tone="warning" />
      </section>

      <SharingOverview data={sharing} />

      {foreignExposures.length > 0 && (
        <section className="mt-6 rounded-lg border border-slate-200 bg-white p-5">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-sm font-medium text-slate-500">Exposition monétaire</p>
              <h3 className="mt-1 text-lg font-semibold text-slate-950">Devises des liquidités</h3>
            </div>
            <p className="text-sm text-slate-600">
              Baisse simultanée de 10 % hors EUR :{' '}
              <span className="font-semibold text-amber-700">
                -{formatEuros(data.fxDownTenPercentImpactCents)}
              </span>
              <Link
                className="ml-3 font-medium text-slate-900 underline underline-offset-2"
                href={{ pathname: '/portefeuille', query: { scope: scopeValue, tab: 'devises' } }}
              >
                Gérer les taux
              </Link>
            </p>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {foreignExposures.map((exposure) => (
              <div
                className="rounded-md border border-slate-100 bg-slate-50 p-3"
                key={exposure.currency}
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="font-semibold text-slate-900">{exposure.currency}</span>
                  <span className="text-xs font-medium text-slate-500">
                    {formatPercent(exposure.share)}
                  </span>
                </div>
                <p className="mt-2 text-base font-semibold text-slate-900">
                  {formatCurrency(exposure.nativeBalanceCents, exposure.currency)}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {exposure.isFxMissing
                    ? 'Valorisation EUR indisponible : ajoute un taux'
                    : `Contre-valeur ${formatEuros(exposure.eurValueCents)}`}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="mt-6 grid gap-6 xl:grid-cols-[1fr_420px]">
        <div className="rounded-lg border border-slate-200 bg-white">
          <div className="border-b border-slate-100 px-5 py-4">
            <h3 className="text-lg font-semibold">Liste des comptes</h3>
          </div>
          <div className="divide-y divide-slate-100">
            {data.accounts.map((account) => (
              <AccountRow account={account} key={account.id} scopeValue={scopeValue} />
            ))}
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white">
          <div className="border-b border-slate-100 px-5 py-4">
            <h3 className="text-lg font-semibold">Transactions récentes</h3>
          </div>
          <div className="divide-y divide-slate-100 px-5">
            {data.recentTransactions.map((transaction) => (
              <TransactionRow key={transaction.id} transaction={transaction} />
            ))}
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

function AccountRow({ account, scopeValue }: { account: AccountListItem; scopeValue: string }) {
  const latestDate = account.latestTransactionDate
    ? dateFormatter.format(new Date(account.latestTransactionDate))
    : 'Aucune opération';

  let description = `${account.institution} · ${account.transactionCount} opérations · Dernière : ${latestDate}`;
  if (account.interestRateAnnual !== null && account.interestRateAnnual > 0) {
    description += ` · Taux : ${account.interestRateAnnual}%`;
  }

  return (
    <div className="grid gap-3 px-5 py-4 md:grid-cols-[1fr_auto_auto] md:items-center">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <Landmark aria-hidden="true" className="size-4 text-slate-400" />
          <Link
            className="font-semibold text-slate-950 hover:underline transition"
            href={{ pathname: `/comptes/${account.id}`, query: { scope: scopeValue } }}
          >
            {account.name}
          </Link>
          <span className="rounded bg-slate-100 px-2 py-1 text-xs font-medium text-slate-600">
            {accountTypeLabels[account.type] ?? account.type}
          </span>
        </div>
        <p className="mt-2 text-sm text-slate-500">{description}</p>
      </div>
      <div className="text-right">
        <p
          className={`text-lg font-semibold ${account.balanceCents < 0 ? 'text-amber-700' : 'text-slate-950'}`}
        >
          {account.isFxMissing
            ? formatCurrency(account.nativeBalanceCents, account.currency)
            : formatEuros(account.balanceCents)}
        </p>
        {account.currency !== 'EUR' && (
          <p className="mt-0.5 text-xs font-medium text-slate-500">
            {account.isFxMissing
              ? `Taux ${account.currency}/EUR manquant`
              : `${formatCurrency(account.nativeBalanceCents, account.currency)} · 1 ${account.currency} = ${account.fxRate?.toFixed(4)} EUR`}
          </p>
        )}
        {account.cashBalanceCents !== null && (
          <p className="text-xs text-slate-400 font-medium mt-0.5">
            dont liquidités : {formatEuros(account.cashBalanceCents)}
          </p>
        )}
      </div>
      <DeleteAccountButton accountId={account.id} accountName={account.name} />
    </div>
  );
}

function TransactionRow({ transaction }: { transaction: TransactionListItem }) {
  const Icon = transaction.direction === 'inflow' ? ArrowUpRight : ArrowDownRight;
  const signedAmount =
    transaction.direction === 'inflow' ? transaction.amountCents : -transaction.amountCents;

  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <Icon
            aria-hidden="true"
            className={`size-4 ${transaction.direction === 'inflow' ? 'text-emerald-700' : 'text-slate-400'}`}
          />
          <p className="truncate text-sm font-medium text-slate-950">{transaction.label}</p>
        </div>
        <p className="mt-1 text-xs text-slate-500">
          {dateFormatter.format(new Date(transaction.bookedAt))} · {transaction.accountName} ·{' '}
          {transaction.category}
        </p>
      </div>
      <p
        className={`shrink-0 text-sm font-semibold ${transaction.direction === 'inflow' ? 'text-emerald-700' : 'text-slate-700'}`}
      >
        {transaction.currency === 'EUR'
          ? formatSignedEuros(signedAmount)
          : `${transaction.direction === 'inflow' ? '+' : '-'}${formatCurrency(
              transaction.amountCents,
              transaction.currency
            )}`}
      </p>
    </div>
  );
}
