'use client';

import { useState } from 'react';
import { Pencil } from 'lucide-react';
import { Dialog } from '@/components/dialog';
import { updateTransactionAction } from './actions';

type AccountOption = {
  id: number;
  name: string;
};

type TransactionData = {
  id: number;
  bookedAt: string;
  label: string;
  category: string;
  direction: 'inflow' | 'outflow';
  amountCents: number;
  accountId: number;
  isExcludedFromCashflow?: boolean;
};

type EditTransactionProps = {
  transaction: TransactionData;
  accounts: AccountOption[];
};

export function EditTransactionButton({ transaction, accounts }: EditTransactionProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsPending(true);
    setError(null);

    const formData = new FormData(e.currentTarget);
    try {
      await updateTransactionAction(transaction.id, formData);
      setIsOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de modification');
    } finally {
      setIsPending(false);
    }
  };

  const initialAmount = (transaction.amountCents / 100).toFixed(2);
  const initialCategory = transaction.category === 'Non classe' ? '' : transaction.category;

  return (
    <>
      <button
        onClick={() => setIsOpen(true)}
        className="p-1 text-slate-400 hover:bg-slate-50 hover:text-slate-900 rounded transition shrink-0 cursor-pointer"
        title="Modifier la transaction"
        type="button"
      >
        <Pencil className="size-4" />
      </button>

      <Dialog isOpen={isOpen} onClose={() => setIsOpen(false)} title="Modifier la transaction">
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
              defaultValue={transaction.bookedAt}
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
              defaultValue={transaction.accountId}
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
              defaultValue={transaction.label}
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
              defaultValue={initialCategory}
              className="mt-1 block w-full h-10 rounded-md border border-slate-200 px-3 text-sm outline-none transition focus:border-slate-950"
              placeholder="Ex: Vie courante, Logement, Revenus"
            />
          </div>

          <label className="flex items-start gap-3 rounded-md border border-slate-200 p-3">
            <input
              className="mt-0.5 accent-slate-950"
              defaultChecked={Boolean(transaction.isExcludedFromCashflow)}
              name="excludeFromCashflow"
              type="checkbox"
            />
            <span>
              <span className="block text-sm font-medium text-slate-700">
                Exclure des revenus et dépenses
              </span>
              <span className="mt-1 block text-xs text-slate-500">
                À utiliser pour les virements internes, l’épargne et les autres mouvements entre vos
                comptes.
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
                  defaultChecked={transaction.direction === 'outflow'}
                  className="accent-slate-950"
                />
                Dépense / Sortie
              </label>
              <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="radio"
                  name="direction"
                  value="inflow"
                  defaultChecked={transaction.direction === 'inflow'}
                  className="accent-slate-950"
                />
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
              defaultValue={initialAmount}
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
              {isPending ? 'Modification...' : 'Enregistrer'}
            </button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
