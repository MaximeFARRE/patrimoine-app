'use client';

import { Plus } from 'lucide-react';
import { useState } from 'react';

import { Dialog } from '@/components/dialog';
import { addInterPersonAdjustmentAction } from './actions';
import { PersonSelect, type SharingPerson } from './sharing-form-fields';

export function AdjustmentButton({ people }: { people: SharingPerson[] }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const creditor = people[0]?.id ?? 0;
  const debtor = people.find((person) => person.id !== creditor)?.id ?? 0;

  async function submit(formData: FormData) {
    setError(null);
    try {
      await addInterPersonAdjustmentAction({
        entryDate: String(formData.get('entryDate')),
        creditorPersonId: Number(formData.get('creditorPersonId')),
        debtorPersonId: Number(formData.get('debtorPersonId')),
        amountCents: Math.round(Number(formData.get('amount')) * 100),
        note: String(formData.get('note') || ''),
      });
      setOpen(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Impossible d’ajouter l’ajustement.');
    }
  }

  return (
    <>
      <button
        className="inline-flex items-center gap-1 rounded-md border px-3 py-2 text-sm font-medium"
        onClick={() => setOpen(true)}
        type="button"
      >
        <Plus className="size-4" /> Ajustement
      </button>
      <Dialog isOpen={open} onClose={() => setOpen(false)} title="Ajuster le compteur">
        <form action={submit} className="space-y-4">
          {error && <p className="rounded-md bg-red-50 p-3 text-sm text-red-800">{error}</p>}
          <PersonSelect
            defaultValue={debtor}
            label="Qui doit"
            name="debtorPersonId"
            people={people}
          />
          <PersonSelect
            defaultValue={creditor}
            label="À qui"
            name="creditorPersonId"
            people={people}
          />
          <label className="block text-sm font-medium text-slate-700">
            Montant (€)
            <input
              className="mt-1 h-10 w-full rounded-md border px-3"
              min="0.01"
              name="amount"
              required
              step="0.01"
              type="number"
            />
          </label>
          <label className="block text-sm font-medium text-slate-700">
            Date
            <input
              className="mt-1 h-10 w-full rounded-md border px-3"
              defaultValue={new Date().toISOString().slice(0, 10)}
              name="entryDate"
              required
              type="date"
            />
          </label>
          <label className="block text-sm font-medium text-slate-700">
            Note
            <input className="mt-1 h-10 w-full rounded-md border px-3" name="note" type="text" />
          </label>
          <div className="flex justify-end border-t pt-4">
            <button
              className="rounded-md bg-slate-950 px-4 py-2 text-sm font-medium text-white"
              type="submit"
            >
              Ajouter
            </button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
