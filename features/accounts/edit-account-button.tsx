'use client';

import { useState } from 'react';
import { Pencil } from 'lucide-react';
import { Dialog } from '@/components/dialog';
import { saveAccountOwnershipsAction } from '../sharing/actions';
import { updateAccountAction } from './actions';

type EditAccountProps = {
  account: {
    id: number;
    name: string;
    type: string;
    currency: string;
    institution: string | null;
    openingBalanceCents: number;
    cashBalanceCents: number | null;
    nativeCashBalanceCents: number | null;
    interestRateAnnual: number | null;
    ownerships: Array<{ personId: number; displayName: string; ownershipPct: number }>;
  };
};

export function EditAccountButton({ account }: EditAccountProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [accountType, setAccountType] = useState(account.type);
  const [ownerships, setOwnerships] = useState<Record<number, string>>(() =>
    Object.fromEntries(
      account.ownerships.map((owner) => [owner.personId, owner.ownershipPct.toString()])
    )
  );

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsPending(true);
    setError(null);

    const formData = new FormData(e.currentTarget);
    try {
      const parsedOwnerships = account.ownerships.map((owner) => ({
        personId: owner.personId,
        ownershipPct: Number(ownerships[owner.personId] || 0),
      }));
      const total = parsedOwnerships.reduce((sum, owner) => sum + owner.ownershipPct, 0);
      if (Math.abs(total - 100) > 0.0001) {
        throw new Error('La somme des quote-parts doit être égale à 100 %.');
      }
      await updateAccountAction(account.id, formData);
      await saveAccountOwnershipsAction(account.id, parsedOwnerships);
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
              value={accountType}
              onChange={(e) => setAccountType(e.target.value)}
              required
              className="mt-1 block w-full h-10 rounded-md border border-slate-200 px-3 text-sm outline-none transition focus:border-slate-950 bg-white"
            >
              <option value="checking">Compte courant</option>
              <option value="savings">Épargne</option>
              <option value="brokerage">Bourse / Titres</option>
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
                defaultValue={
                  account.nativeCashBalanceCents !== null
                    ? (account.nativeCashBalanceCents / 100).toString()
                    : ''
                }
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
                defaultValue={
                  account.interestRateAnnual !== null ? account.interestRateAnnual.toString() : ''
                }
                className="mt-1 block w-full h-10 rounded-md border border-slate-200 px-3 text-sm outline-none transition focus:border-slate-950"
                placeholder="Ex: 3.0 pour 3 % (optionnel)"
              />
              <p className="mt-1 text-xs text-slate-500">
                Taux courant indicatif. Les intérêts versés, saisis ou importés via Bankin, servent
                au calcul du rendement réellement reçu.
              </p>
            </div>
          )}

          {account.ownerships.length > 1 && (
            <fieldset className="rounded-md border border-slate-200 p-4">
              <legend className="px-1 text-sm font-semibold text-slate-800">Quote-parts</legend>
              <p className="mb-3 text-xs text-slate-500">
                Répartition utilisée pour le patrimoine, les positions et la dette.
              </p>
              <div className="space-y-3">
                {account.ownerships.map((owner) => (
                  <label
                    className="grid grid-cols-[1fr_110px] items-center gap-3 text-sm"
                    key={owner.personId}
                  >
                    <span className="font-medium text-slate-700">{owner.displayName}</span>
                    <span className="relative">
                      <input
                        className="h-10 w-full rounded-md border border-slate-200 px-3 pr-8 text-right outline-none focus:border-slate-950"
                        max="100"
                        min="0"
                        onChange={(event) =>
                          setOwnerships((current) => ({
                            ...current,
                            [owner.personId]: event.target.value,
                          }))
                        }
                        step="0.01"
                        type="number"
                        value={ownerships[owner.personId] ?? '0'}
                      />
                      <span className="absolute right-3 top-2.5 text-slate-400">%</span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          )}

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
