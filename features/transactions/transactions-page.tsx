import { ArrowDownRight, ArrowUpRight, Search } from 'lucide-react';

import { getTransactionsPageData, type TransactionPageItem } from '@/features/transactions/queries';
import { formatCurrency, formatEuros, formatSignedEuros } from '@/lib/domain/format';
import type { DataScope } from '@/lib/domain/scope';
import { AddTransactionButton } from './add-transaction-button';
import { DeleteTransactionButton } from './delete-transaction-button';
import { EditTransactionButton } from './edit-transaction-button';
import { SettlementButton } from '../sharing/settlement-button';
import { ShareTransactionButton } from '../sharing/share-transaction-button';

const dateFormatter = new Intl.DateTimeFormat('fr-FR', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
});

type PageProps = {
  scope: DataScope;
  scopeValue: string;
  searchParams: {
    accountId?: string;
    direction?: string;
    q?: string;
  };
};

export function TransactionsPage({ scope, scopeValue, searchParams }: PageProps) {
  const data = getTransactionsPageData(searchParams, scope);

  return (
    <div className="px-5 py-5 lg:px-8 lg:py-7">
      <header className="mb-7 flex flex-col gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-sm font-medium text-slate-500">Contrôle des données</p>
          <h2 className="mt-1 text-3xl font-semibold tracking-normal text-slate-950">
            Transactions
          </h2>
        </div>
        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
          <div className="flex items-center gap-2 text-sm text-slate-500">
            <Search aria-hidden="true" className="size-4" />
            <span>{data.totals.count} opérations affichées</span>
          </div>
          <AddTransactionButton accounts={data.accounts} />
        </div>
      </header>

      <section
        className="grid gap-3 md:grid-cols-2 xl:grid-cols-4"
        aria-label="Synthèse transactions"
      >
        <Metric label="Entrées" value={formatEuros(data.totals.inflowCents)} />
        <Metric label="Sorties" value={formatEuros(data.totals.outflowCents)} />
        <Metric label="Net" value={formatSignedEuros(data.totals.netCents)} tone="strong" />
        <Metric label="Opérations" value={String(data.totals.count)} />
      </section>

      <form className="mt-6 grid gap-3 rounded-lg border border-slate-200 bg-white p-4 md:grid-cols-[1fr_180px_180px_auto]">
        <input name="scope" type="hidden" value={scopeValue} />
        <input
          className="h-10 rounded-md border border-slate-200 px-3 text-sm outline-none transition focus:border-slate-950"
          defaultValue={data.filters.q}
          name="q"
          placeholder="Rechercher libellé, catégorie, compte"
        />
        <select
          className="h-10 rounded-md border border-slate-200 px-3 text-sm outline-none transition focus:border-slate-950"
          defaultValue={data.filters.accountId ?? ''}
          name="accountId"
        >
          <option value="">Tous les comptes</option>
          {data.accounts.map((account) => (
            <option key={account.id} value={account.id}>
              {account.name}
            </option>
          ))}
        </select>
        <select
          className="h-10 rounded-md border border-slate-200 px-3 text-sm outline-none transition focus:border-slate-950"
          defaultValue={data.filters.direction}
          name="direction"
        >
          <option value="all">Tous les flux</option>
          <option value="inflow">Entrées</option>
          <option value="outflow">Sorties</option>
        </select>
        <button
          className="h-10 rounded-md bg-slate-950 px-4 text-sm font-medium text-white transition hover:bg-slate-800"
          type="submit"
        >
          Filtrer
        </button>
      </form>

      <section className="mt-6 rounded-lg border border-slate-200 bg-white">
        <div className="grid grid-cols-[120px_1fr_180px_130px_auto] gap-4 border-b border-slate-100 px-5 py-3 text-xs font-semibold uppercase text-slate-500">
          <span>Date</span>
          <span>Opération</span>
          <span>Compte</span>
          <span className="text-right">Montant</span>
          <span></span>
        </div>
        <div className="divide-y divide-slate-100">
          {data.transactions.map((transaction) => (
            <TransactionRow
              key={transaction.id}
              transaction={transaction}
              accounts={data.accounts}
              creditAccounts={data.creditAccounts}
              people={data.people}
            />
          ))}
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
  tone?: 'default' | 'strong';
}) {
  return (
    <div
      className={`rounded-lg border bg-white p-4 ${tone === 'strong' ? 'border-slate-950' : 'border-slate-200'}`}
    >
      <p className="text-sm font-medium text-slate-500">{label}</p>
      <p className="mt-3 text-2xl font-semibold text-slate-950">{value}</p>
    </div>
  );
}

function TransactionRow({
  transaction,
  accounts,
  creditAccounts,
  people,
}: {
  transaction: TransactionPageItem;
  accounts: Array<{ id: number; name: string }>;
  creditAccounts: Array<{ id: number; name: string }>;
  people: Array<{ id: number; displayName: string }>;
}) {
  const Icon = transaction.direction === 'inflow' ? ArrowUpRight : ArrowDownRight;
  const signedAmount =
    transaction.direction === 'inflow'
      ? transaction.displayAmountCents
      : -transaction.displayAmountCents;

  return (
    <div className="grid gap-3 px-5 py-4 text-sm md:grid-cols-[120px_1fr_180px_130px_auto] md:items-center">
      <span className="text-slate-500">{dateFormatter.format(new Date(transaction.bookedAt))}</span>
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <Icon
            aria-hidden="true"
            className={`size-4 ${transaction.direction === 'inflow' ? 'text-emerald-700' : 'text-slate-400'}`}
          />
          <p className="truncate font-medium text-slate-950">{transaction.label}</p>
        </div>
        <p className="mt-1 text-xs text-slate-500">
          {transaction.category} · {transaction.source}
          {transaction.isExcludedFromCashflow ? ' · Hors revenus/dépenses' : ''}
          {transaction.isInKindFee ? ' · Prélevé en parts · Espèces 0 €' : ''}
          {transaction.sharing
            ? ` · Partagée ${transaction.sharing.counterpartyPct}%${transaction.sharing.automatic ? ' · Automatique' : ''}`
            : ''}
          {transaction.isSettlement ? ' · Règlement entre nous' : ''}
        </p>
      </div>
      <span className="text-slate-600">{transaction.accountName}</span>
      <span
        className={`text-right font-semibold ${transaction.direction === 'inflow' ? 'text-emerald-700' : 'text-slate-700'}`}
      >
        {transaction.isFxMissing ? 'Taux manquant' : formatSignedEuros(signedAmount)}
        {transaction.currency !== 'EUR' && (
          <span className="mt-0.5 block text-xs font-medium text-slate-400">
            {transaction.direction === 'inflow' ? '+' : '-'}
            {formatCurrency(transaction.displayAmountNativeCents, transaction.currency)}
          </span>
        )}
      </span>
      <div className="flex items-center gap-1 justify-end">
        {people.length === 2 && !transaction.isSettlement && (
          <>
            <ShareTransactionButton
              creditAccounts={creditAccounts}
              people={people}
              transaction={transaction}
            />
            <SettlementButton people={people} transactionId={transaction.id} />
          </>
        )}
        <EditTransactionButton transaction={transaction} accounts={accounts} />
        <DeleteTransactionButton transactionId={transaction.id} label={transaction.label} />
      </div>
    </div>
  );
}
