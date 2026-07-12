import type { FormEvent } from 'react';

import { Plus } from 'lucide-react';

interface PortfolioAssetFormProps {
  isPending: boolean;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}

export function PortfolioAssetForm({ isPending, onSubmit }: PortfolioAssetFormProps) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <h3 className="mb-4 text-base font-semibold text-slate-950 flex items-center gap-2">
        <Plus className="size-4" />
        Créer un nouvel Actif
      </h3>
      <form className="space-y-3" onSubmit={onSubmit}>
        <div>
          <label className="block text-xs font-semibold text-slate-500 uppercase">
            Symbole (ex: AAPL, CW8)
          </label>
          <input
            className="mt-1 h-9 w-full rounded-md border border-slate-200 px-3 text-sm focus:border-slate-950 focus:outline-none"
            name="symbol"
            placeholder="CW8"
            required
            type="text"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-500 uppercase">
            Nom complet
          </label>
          <input
            className="mt-1 h-9 w-full rounded-md border border-slate-200 px-3 text-sm focus:border-slate-950 focus:outline-none"
            name="name"
            placeholder="Amundi MSCI World UCITS ETF"
            required
            type="text"
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase">
              Type d&apos;Actif
            </label>
            <select
              className="mt-1 h-9 w-full rounded-md border border-slate-200 px-3 text-sm focus:border-slate-950 focus:outline-none"
              name="assetType"
              required
            >
              <option value="etf">ETF</option>
              <option value="action">Action</option>
              <option value="crypto">Crypto</option>
              <option value="private_equity">Private Equity</option>
              <option value="cash_equivalent">Monétaire / Cash Equivalent</option>
              <option value="autre">Autre</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase">
              Devise native
            </label>
            <select
              className="mt-1 h-9 w-full rounded-md border border-slate-200 px-3 text-sm focus:border-slate-950 focus:outline-none"
              name="currency"
              required
            >
              <option value="EUR">EUR (€)</option>
              <option value="USD">USD ($)</option>
              <option value="GBP">GBP (£)</option>
              <option value="CHF">CHF</option>
            </select>
          </div>
        </div>
        <button
          className="w-full h-9 mt-2 rounded-md bg-slate-950 text-white font-medium text-sm transition hover:bg-slate-800 disabled:opacity-50"
          disabled={isPending}
          type="submit"
        >
          {isPending ? 'Création...' : "Ajouter l'actif"}
        </button>
      </form>
    </div>
  );
}
