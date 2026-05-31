'use client';

import { useState } from 'react';
import { Pencil } from 'lucide-react';
import { Dialog } from '@/components/dialog';
import { updateAccountAction } from './actions';

type EditAccountProps = {
  account: {
    id: number;
    name: string;
    type: string;
    currency: string;
    institution: string | null;
    openingBalanceCents: number;
  };
};

export function EditAccountButton({ account }: EditAccountProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsPending(true);
    setError(null);

    const formData = new FormData(e.currentTarget);
    try {
      await updateAccountAction(account.id, formData);
      setIsOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de modification');
    } finally {
      setIsPending(false);
    }
  };

  const initialBalance = (account.openingBalanceCents / 100).toFixed(2);

  return (
    <>
      <button
        onClick={() => setIsOpen(true)}
        className="flex h-10 items-center gap-2 rounded-md border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 transition hover:bg-slate-50 hover:text-slate-900 cursor-pointer"
        type="button"
      >
        <Pencil className="size-4" />
        <span>Modifier le compte</span>
      </button>

      <Dialog isOpen={isOpen} onClose={() => setIsOpen(false)} title="Modifier le compte">
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="rounded-md bg-red-50 p-3 text-sm font-medium text-red-800">{error}</div>
          )}

          <div>
            <label htmlFor="name" className="block text-sm font-medium text-slate-700">
              Nom du compte *
            </label>
            <input
              type="text"
              id="name"
              name="name"
              defaultValue={account.name}
              required
              className="mt-1 block w-full h-10 rounded-md border border-slate-200 px-3 text-sm outline-none transition focus:border-slate-950"
            />
          </div>

          <div>
            <label htmlFor="accountType" className="block text-sm font-medium text-slate-700">
              Type de compte *
            </label>
            <select
              id="accountType"
              name="accountType"
              defaultValue={account.type}
              required
              className="mt-1 block w-full h-10 rounded-md border border-slate-200 px-3 text-sm outline-none transition focus:border-slate-950 bg-white"
            >
              <option value="checking">Compte courant</option>
              <option value="savings">Épargne</option>
              <option value="brokerage">Bourse / Titres</option>
              <option value="loan">Crédit / Prêt</option>
              <option value="real_estate">Immobilier</option>
              <option value="private_equity">Private Equity</option>
              <option value="business">Entreprise</option>
            </select>
          </div>

          <div>
            <label htmlFor="institution" className="block text-sm font-medium text-slate-700">
              Établissement / Institution
            </label>
            <input
              type="text"
              id="institution"
              name="institution"
              defaultValue={account.institution ?? ''}
              className="mt-1 block w-full h-10 rounded-md border border-slate-200 px-3 text-sm outline-none transition focus:border-slate-950"
              placeholder="Ex: Boursorama, BoursoBank, Trade Republic"
            />
          </div>

          <div>
            <label htmlFor="openingBalance" className="block text-sm font-medium text-slate-700">
              Solde initial (en €)
            </label>
            <input
              type="number"
              step="0.01"
              id="openingBalance"
              name="openingBalance"
              defaultValue={initialBalance}
              className="mt-1 block w-full h-10 rounded-md border border-slate-200 px-3 text-sm outline-none transition focus:border-slate-950"
            />
          </div>

          <div>
            <label htmlFor="currency" className="block text-sm font-medium text-slate-700">
              Devise
            </label>
            <input
              type="text"
              id="currency"
              name="currency"
              defaultValue={account.currency}
              required
              className="mt-1 block w-full h-10 rounded-md border border-slate-200 px-3 text-sm outline-none transition focus:border-slate-950"
            />
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="h-10 rounded-md border border-slate-200 px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 transition cursor-pointer"
              disabled={isPending}
            >
              Annuler
            </button>
            <button
              type="submit"
              className="h-10 rounded-md bg-slate-950 px-4 text-sm font-medium text-white hover:bg-slate-800 transition cursor-pointer"
              disabled={isPending}
            >
              {isPending ? 'Enregistrement...' : 'Enregistrer'}
            </button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
