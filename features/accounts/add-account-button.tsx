'use client';

import { useState } from 'react';
import { Plus } from 'lucide-react';
import { Dialog } from '@/components/dialog';
import { createAccountAction } from './actions';

export function AddAccountButton({ personId }: { personId: number | null }) {
  const [isOpen, setIsOpen] = useState(false);
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [accountType, setAccountType] = useState('checking');

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsPending(true);
    setError(null);

    const formData = new FormData(e.currentTarget);
    try {
      await createAccountAction(formData);
      setIsOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de création');
    } finally {
      setIsPending(false);
    }
  };

  return (
    <>
      <button
        onClick={() => setIsOpen(true)}
        className="flex h-10 items-center gap-2 rounded-md bg-slate-950 px-4 text-sm font-medium text-white transition hover:bg-slate-800 cursor-pointer"
        type="button"
      >
        <Plus className="size-4" />
        <span>Ajouter un compte</span>
      </button>

      <Dialog isOpen={isOpen} onClose={() => setIsOpen(false)} title="Créer un nouveau compte">
        <form onSubmit={handleSubmit} className="space-y-4">
          {personId ? <input name="personId" type="hidden" value={personId} /> : null}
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
              required
              className="mt-1 block w-full h-10 rounded-md border border-slate-200 px-3 text-sm outline-none transition focus:border-slate-950"
              placeholder="Ex: Livret A, Compte courant, Bourse TR"
            />
          </div>

          <div>
            <label htmlFor="accountType" className="block text-sm font-medium text-slate-700">
              Type de compte *
            </label>
            <select
              id="accountType"
              name="accountType"
              required
              value={accountType}
              onChange={(e) => setAccountType(e.target.value)}
              className="mt-1 block w-full h-10 rounded-md border border-slate-200 px-3 text-sm outline-none transition focus:border-slate-950 bg-white"
            >
              <option value="checking">Compte courant</option>
              <option value="savings">Épargne</option>
              <option value="brokerage">Bourse</option>
              <option value="life_insurance">Assurance-vie</option>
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
              defaultValue="0"
              className="mt-1 block w-full h-10 rounded-md border border-slate-200 px-3 text-sm outline-none transition focus:border-slate-950"
            />
          </div>

          {['brokerage', 'life_insurance', 'real_estate', 'private_equity', 'business'].includes(
            accountType
          ) && (
            <div>
              <label htmlFor="cashBalance" className="block text-sm font-medium text-slate-700">
                Poche espèces / Liquidités (en €)
              </label>
              <input
                type="number"
                step="0.01"
                id="cashBalance"
                name="cashBalance"
                className="mt-1 block w-full h-10 rounded-md border border-slate-200 px-3 text-sm outline-none transition focus:border-slate-950"
                placeholder="Ex: 1500.00 (optionnel)"
              />
              <p className="mt-1 text-xs text-slate-500">
                Partie liquide de ce compte d&apos;investissement, comptabilisée dans vos liquidités
                globales.
              </p>
            </div>
          )}

          {accountType !== 'loan' && (
            <div>
              <label
                htmlFor="interestRateAnnual"
                className="block text-sm font-medium text-slate-700"
              >
                Taux d&apos;intérêt annuel (%)
              </label>
              <input
                type="number"
                step="0.01"
                id="interestRateAnnual"
                name="interestRateAnnual"
                className="mt-1 block w-full h-10 rounded-md border border-slate-200 px-3 text-sm outline-none transition focus:border-slate-950"
                placeholder="Ex: 3.0 pour 3 % (optionnel)"
              />
              <p className="mt-1 text-xs text-slate-500">
                Taux courant indicatif. Les intérêts versés, saisis ou importés via Bankin, servent
                au calcul du rendement réellement reçu.
              </p>
            </div>
          )}

          <div>
            <label htmlFor="currency" className="block text-sm font-medium text-slate-700">
              Devise
            </label>
            <input
              type="text"
              id="currency"
              name="currency"
              defaultValue="EUR"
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
              {isPending ? 'Création...' : 'Créer le compte'}
            </button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
