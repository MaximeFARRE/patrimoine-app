'use client';

import { HandCoins } from 'lucide-react';

import { formatEuros } from '@/lib/domain/format';
import { setSharingRuleActiveAction } from './actions';
import { AdjustmentButton } from './adjustment-button';
import type { SharingOverview as SharingOverviewData } from './queries';
import { SharingPairForm } from './sharing-pair-form';

export function SharingOverview({ data }: { data: SharingOverviewData }) {
  if (data.people.length < 2) return null;
  if (data.sharingPeople.length !== 2) return <SharingPairForm people={data.people} />;
  const sharingPeople = data.sharingPeople;
  const pairIds = new Set(sharingPeople.map((person) => person.id));
  const names = new Map(data.people.map((person) => [person.id, person.displayName]));
  const creditor = data.balances.find(
    (balance) => pairIds.has(balance.personId) && balance.netReceivableCents > 0
  );
  const debtor = data.balances.find(
    (balance) => pairIds.has(balance.personId) && balance.netReceivableCents < 0
  );

  return (
    <section className="mt-6 rounded-lg border border-indigo-200 bg-white">
      <div className="flex flex-col gap-3 border-b border-indigo-100 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-medium text-indigo-700">Entre nous</p>
          <h3 className="mt-1 text-xl font-semibold text-slate-950">
            {creditor && debtor && creditor.netReceivableCents !== 0
              ? `${debtor.displayName} doit ${formatEuros(creditor.netReceivableCents)} à ${creditor.displayName}`
              : 'Le compteur est à l’équilibre'}
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            Les avances et remboursements s’annulent automatiquement dans la vue familiale.
          </p>
        </div>
        <AdjustmentButton people={sharingPeople} />
      </div>
      <div className="grid gap-0 lg:grid-cols-2">
        <div className="border-b p-5 lg:border-b-0 lg:border-r">
          <h4 className="flex items-center gap-2 font-semibold text-slate-900">
            <HandCoins className="size-4" /> Règles automatiques
          </h4>
          <div className="mt-3 space-y-2">
            {data.rules.length === 0 && (
              <p className="text-sm text-slate-500">
                Crée une règle depuis une mensualité dans Transactions.
              </p>
            )}
            {data.rules.map((rule) => (
              <div
                className="flex items-center justify-between gap-3 rounded-md bg-slate-50 p-3"
                key={rule.id}
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-900">{rule.name}</p>
                  <p className="text-xs text-slate-500">
                    {rule.accountName} · {rule.counterpartyPct}%
                  </p>
                </div>
                <button
                  className={`rounded-full px-2 py-1 text-xs font-semibold ${rule.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'}`}
                  onClick={() => setSharingRuleActiveAction(rule.id, !rule.isActive)}
                  type="button"
                >
                  {rule.isActive ? 'Active' : 'Inactive'}
                </button>
              </div>
            ))}
          </div>
        </div>
        <div className="p-5">
          <h4 className="font-semibold text-slate-900">Derniers mouvements du compteur</h4>
          <div className="mt-3 divide-y divide-slate-100">
            {data.history.length === 0 && (
              <p className="text-sm text-slate-500">Aucun mouvement.</p>
            )}
            {data.history.slice(0, 8).map((entry) => (
              <div className="flex items-center justify-between gap-3 py-2" key={entry.id}>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-800">{entry.label}</p>
                  <p className="text-xs text-slate-500">
                    {entry.kind === 'settlement'
                      ? `${names.get(entry.debtorPersonId)} rembourse ${names.get(entry.creditorPersonId)}`
                      : `${names.get(entry.debtorPersonId)} doit à ${names.get(entry.creditorPersonId)}`}
                    {entry.automatic ? ' · Automatique' : ''}
                  </p>
                </div>
                <span className="shrink-0 text-sm font-semibold">
                  {formatEuros(entry.amountCents)}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
