'use client';

import { Trash2 } from 'lucide-react';
import { useState, useTransition } from 'react';

import { ConfirmDialog } from '@/components/dialog';
import { deletePersonAction, renamePersonAction } from './actions';
import type { PersonListItem } from './queries';

const dateFormatter = new Intl.DateTimeFormat('fr-FR', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
});

export function PersonRow({ person }: { person: PersonListItem }) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [personToDelete, setPersonToDelete] = useState<PersonListItem | null>(null);
  const hasOwnedData = person.accountCount > 0 || person.transactionCount > 0;

  function submitRename(formData: FormData) {
    setError(null);
    startTransition(async () => {
      try {
        await renamePersonAction(person.id, formData);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Renommage impossible.');
      }
    });
  }

  function confirmDelete() {
    setError(null);
    startTransition(async () => {
      try {
        await deletePersonAction(person.id);
        setPersonToDelete(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Suppression impossible.');
      }
    });
  }

  return (
    <div className="px-5 py-4">
      <form
        action={submitRename}
        className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center"
      >
        <div className="min-w-0">
          <label>
            <span className="mb-1 block text-sm font-medium text-slate-700">Nom</span>
            <input
              className="h-10 w-full rounded-md border border-slate-200 px-3 text-sm font-semibold text-slate-950 outline-none focus:border-slate-400"
              defaultValue={person.displayName}
              maxLength={80}
              name="displayName"
              required
              type="text"
            />
          </label>
          <p className="mt-2 text-sm text-slate-500">
            {person.accountCount} comptes · {person.transactionCount} transactions · Dernière:{' '}
            {person.latestTransactionDate
              ? dateFormatter.format(new Date(person.latestTransactionDate))
              : 'aucune'}
          </p>
          {error ? <p className="mt-2 text-sm font-medium text-red-700">{error}</p> : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            className="h-10 rounded-md border border-slate-200 px-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
            disabled={isPending}
            type="submit"
          >
            Enregistrer
          </button>
          <button
            className="inline-flex size-10 items-center justify-center rounded-md border border-red-200 text-red-700 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40"
            disabled={hasOwnedData || isPending}
            onClick={() => setPersonToDelete(person)}
            title={hasOwnedData ? 'Suppression bloquee par des donnees existantes' : 'Supprimer'}
            type="button"
          >
            <Trash2 aria-hidden="true" className="size-4" />
          </button>
        </div>
      </form>
      <ConfirmDialog
        confirmLabel="Supprimer"
        description={`Supprimer ${person.displayName} ? Cette action est definitive.`}
        isOpen={personToDelete !== null}
        onClose={() => setPersonToDelete(null)}
        onConfirm={confirmDelete}
        tone="danger"
        title="Supprimer la personne"
      />
    </div>
  );
}
