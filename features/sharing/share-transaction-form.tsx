'use client';

import { useState } from 'react';

import type { TransactionPageItem } from '../transactions/queries';
import {
  createSharingRuleAction,
  previewSharingRuleAction,
  removeTransactionSharingAction,
  shareTransactionAction,
} from './actions';
import {
  PersonSelect,
  RuleFields,
  type SharingCredit,
  type SharingPerson,
} from './sharing-form-fields';

export function ShareTransactionForm({
  close,
  creditAccounts,
  people,
  transaction,
}: {
  close: () => void;
  creditAccounts: SharingCredit[];
  people: SharingPerson[];
  transaction: TransactionPageItem;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createRule, setCreateRule] = useState(false);
  const [matchCount, setMatchCount] = useState<number | null>(null);
  const payer = transaction.sharing?.payerPersonId ?? transaction.personId;
  const counterparty =
    transaction.sharing?.counterpartyPersonId ??
    people.find((person) => person.id !== payer)?.id ??
    0;

  async function submit(formData: FormData) {
    const input = {
      transactionId: transaction.id,
      payerPersonId: Number(formData.get('payerPersonId')),
      counterpartyPersonId: Number(formData.get('counterpartyPersonId')),
      counterpartyPct: Number(formData.get('counterpartyPct')),
    };
    setPending(true);
    setError(null);
    try {
      if (createRule && matchCount === null) {
        const preview = await previewSharingRuleAction(transaction.id);
        setMatchCount(preview.matchedHistoryCount);
        return;
      }
      if (createRule) {
        await createSharingRuleAction({
          ...input,
          name: String(formData.get('ruleName') || transaction.label),
          linkedCreditAccountId: Number(formData.get('creditAccountId')) || null,
          backfill: formData.get('backfill') === 'on',
        });
      } else {
        await shareTransactionAction(input);
      }
      close();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Impossible d’enregistrer le partage.');
    } finally {
      setPending(false);
    }
  }

  return (
    <form action={submit} className="space-y-4">
      {error && <p className="rounded-md bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      <p className="text-sm text-slate-600">{transaction.label}</p>
      <PersonSelect defaultValue={payer} label="Payé par" name="payerPersonId" people={people} />
      <PersonSelect
        defaultValue={counterparty}
        label="Part de"
        name="counterpartyPersonId"
        people={people}
      />
      <label className="block text-sm font-medium text-slate-700">
        Quote-part de l’autre personne (%)
        <input
          className="mt-1 h-10 w-full rounded-md border px-3"
          defaultValue={transaction.sharing?.counterpartyPct ?? 50}
          max="99.99"
          min="0.01"
          name="counterpartyPct"
          required
          step="0.01"
          type="number"
        />
      </label>
      <label className="flex gap-2 text-sm text-slate-700">
        <input
          checked={createRule}
          onChange={(event) => {
            setCreateRule(event.target.checked);
            setMatchCount(null);
          }}
          type="checkbox"
        />
        Toujours partager les opérations similaires
      </label>
      {createRule && (
        <RuleFields
          creditAccounts={creditAccounts}
          matchCount={matchCount}
          transaction={transaction}
        />
      )}
      <div className="flex justify-between border-t pt-4">
        {transaction.sharing ? (
          <button
            className="text-sm text-red-700"
            onClick={() => removeTransactionSharingAction(transaction.id).then(close)}
            type="button"
          >
            Retirer le partage
          </button>
        ) : (
          <span />
        )}
        <button
          className="rounded-md bg-slate-950 px-4 py-2 text-sm font-medium text-white"
          disabled={pending}
          type="submit"
        >
          {pending
            ? 'Enregistrement…'
            : createRule && matchCount === null
              ? 'Vérifier l’historique'
              : 'Enregistrer'}
        </button>
      </div>
    </form>
  );
}
