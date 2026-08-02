'use client';

import { CircleDollarSign } from 'lucide-react';
import { useState } from 'react';

import { Dialog } from '@/components/dialog';
import { markTransactionAsSettlementAction } from './actions';
import { PersonSelect, type SharingPerson } from './sharing-form-fields';

export function SettlementButton({
  transactionId,
  people,
}: {
  transactionId: number;
  people: SharingPerson[];
}) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(formData: FormData) {
    setPending(true);
    setError(null);
    try {
      await markTransactionAsSettlementAction({
        transactionId,
        creditorPersonId: Number(formData.get('creditorPersonId')),
        debtorPersonId: Number(formData.get('debtorPersonId')),
      });
      setOpen(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Impossible d’enregistrer le règlement.');
    } finally {
      setPending(false);
    }
  }

  const creditor = people[0]?.id ?? 0;
  const debtor = people.find((person) => person.id !== creditor)?.id ?? 0;
  return (
    <>
      <button
        className="rounded-md p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
        onClick={() => setOpen(true)}
        title="Marquer comme règlement entre nous"
        type="button"
      >
        <CircleDollarSign className="size-4" />
      </button>
      <Dialog isOpen={open} onClose={() => setOpen(false)} title="Règlement entre nous">
        <form action={submit} className="space-y-4">
          {error && <p className="rounded-md bg-red-50 p-3 text-sm text-red-800">{error}</p>}
          <p className="text-sm text-slate-600">
            Cette opération réduira le compteur et sera exclue des revenus et dépenses.
          </p>
          <PersonSelect
            defaultValue={debtor}
            label="Remboursement envoyé par"
            name="debtorPersonId"
            people={people}
          />
          <PersonSelect
            defaultValue={creditor}
            label="Remboursement reçu par"
            name="creditorPersonId"
            people={people}
          />
          <div className="flex justify-end border-t pt-4">
            <button
              className="rounded-md bg-slate-950 px-4 py-2 text-sm font-medium text-white"
              disabled={pending}
              type="submit"
            >
              {pending ? 'Enregistrement…' : 'Enregistrer le règlement'}
            </button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
