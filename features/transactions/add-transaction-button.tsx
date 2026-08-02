'use client';

import { useState } from 'react';
import { Plus } from 'lucide-react';
import { Dialog } from '@/components/dialog';
import { createTransactionAction } from './actions';

type AccountOption = {
  id: number;
  name: string;
};

export function AddTransactionButton({ accounts }: { accounts: AccountOption[] }) {
  const [isOpen, setIsOpen] = useState(false);
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsPending(true);
    setError(null);

    const formData = new FormData(e.currentTarget);
    try {
      await createTransactionAction(formData);
      setIsOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de création');
    } finally {
      setIsPending(false);
    }
  };

  const todayStr = new Date().toISOString().slice(0, 10);

  return (
    <>
      <button
        onClick={() => setIsOpen(true)}
        className="flex h-10 items-center gap-2 rounded-md bg-slate-950 px-4 text-sm font-medium text-white transition hover:bg-slate-800 cursor-pointer"
        type="button"
      >
        <Plus className="size-4" />
        <span>Saisir une opération</span>
      </button>

      <Dialog isOpen={isOpen} onClose={() => setIsOpen(false)} title="Saisir une transaction">
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="rounded-md bg-red-50 p-3 text-sm font-medium text-red-800">{error}</div>
          )}

          <div>
            <label htmlFor="bookedAt" className="block text-sm font-medium text-slate-700">
              Date *
            </label>
            <input
              type="date"
              id="bookedAt"
              name="bookedAt"
              defaultValue={todayStr}
              required
              className="mt-1 block w-full h-10 rounded-md border border-slate-200 px-3 text-sm outline-none transition focus:border-slate-950"
            />
          </div>

          <div>
            <label htmlFor="accountId" className="block text-sm font-medium text-slate-700">
              Compte *
            </label>
            <select
              id="accountId"
              name="accountId"
              required
              className="mt-1 block w-full h-10 rounded-md border border-slate-200 px-3 text-sm outline-none transition focus:border-slate-950 bg-white"
            >
              <option value="">Sélectionner un compte</option>
              {accounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="label" className="block text-sm font-medium text-slate-700">
              Libellé *
            </label>
            <input
              type="text"
              id="label"
              name="label"
              required
              className="mt-1 block w-full h-10 rounded-md border border-slate-200 px-3 text-sm outline-none transition focus:border-slate-950"
              placeholder="Ex: Courses Carrefour, Salaire, Virement"
            />
          </div>

          <div>
            <label htmlFor="category" className="block text-sm font-medium text-slate-700">
              Catégorie
            </label>
            <input
              type="text"
              id="category"
              name="category"
              className="mt-1 block w-full h-10 rounded-md border border-slate-200 px-3 text-sm outline-none transition focus:border-slate-950"
              placeholder="Ex: Vie courante, Logement, Revenus"
            />
          </div>

          <label className="flex items-start gap-3 rounded-md border border-slate-200 p-3">
            <input className="mt-0.5 accent-slate-950" name="excludeFromCashflow" type="checkbox" />
            <span>
              <span className="block text-sm font-medium text-slate-700">
                Exclure des revenus et dépenses
              </span>
              <span className="mt-1 block text-xs text-slate-500">
                Pour un virement interne, un versement d’épargne ou un autre mouvement patrimonial.
              </span>
            </span>
          </label>

          <div>
            <label className="block text-sm font-medium text-slate-700">Sens *</label>
            <div className="mt-1 flex gap-4">
              <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="radio"
                  name="direction"
                  value="outflow"
                  defaultChecked
                  className="accent-slate-950"
                />
                Dépense / Sortie
              </label>
              <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                <input type="radio" name="direction" value="inflow" className="accent-slate-950" />
                Revenu / Entrée
              </label>
            </div>
          </div>

          <div>
            <label htmlFor="amount" className="block text-sm font-medium text-slate-700">
              Montant (€) *
            </label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              id="amount"
              name="amount"
              required
              className="mt-1 block w-full h-10 rounded-md border border-slate-200 px-3 text-sm outline-none transition focus:border-slate-950"
              placeholder="0.00"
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
              {isPending ? 'Saisie...' : 'Enregistrer'}
            </button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
