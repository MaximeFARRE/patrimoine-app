import { Search } from 'lucide-react';
import Link from 'next/link';

import type { SearchPageData, SearchResultType } from './search-types';

const typeLabels: Record<SearchResultType, string> = {
  account: 'Compte',
  transaction: 'Transaction',
  asset: 'Actif',
  category: 'Categorie',
  import: 'Import',
};

export function SearchPage({ data, scopeValue }: { data: SearchPageData; scopeValue: string }) {
  return (
    <div className="px-5 py-5 lg:px-8 lg:py-7">
      <header className="mb-7 border-b border-slate-200 pb-5">
        <p className="text-sm font-medium text-slate-500">Recherche globale</p>
        <h2 className="mt-1 text-3xl font-semibold tracking-normal text-slate-950">Recherche</h2>
      </header>

      <form
        action="/recherche"
        className="rounded-lg border border-slate-200 bg-white p-5"
        method="get"
      >
        <input name="scope" type="hidden" value={scopeValue} />
        <label className="block text-sm font-medium text-slate-700" htmlFor="search-page-q">
          Rechercher
        </label>
        <div className="mt-2 flex gap-2">
          <div className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-md border border-slate-200 px-3 focus-within:border-slate-400">
            <Search aria-hidden="true" className="size-4 shrink-0 text-slate-400" />
            <input
              className="min-w-0 flex-1 text-sm outline-none"
              defaultValue={data.q}
              id="search-page-q"
              name="q"
              type="search"
            />
          </div>
          <button
            className="h-10 rounded-md bg-slate-950 px-4 text-sm font-semibold text-white transition hover:bg-slate-800"
            type="submit"
          >
            Rechercher
          </button>
        </div>
      </form>

      <section className="mt-6 rounded-lg border border-slate-200 bg-white">
        <div className="border-b border-slate-100 px-5 py-4">
          <h3 className="text-lg font-semibold">
            {data.q ? `${data.results.length} resultats` : 'Resultats'}
          </h3>
        </div>
        <div className="divide-y divide-slate-100">
          {data.results.map((result) => (
            <Link
              className="grid gap-1 px-5 py-4 transition hover:bg-slate-50"
              href={result.href}
              key={result.id}
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded bg-slate-100 px-2 py-1 text-xs font-semibold text-slate-600">
                  {typeLabels[result.type]}
                </span>
                <span className="font-semibold text-slate-950">{result.label}</span>
              </div>
              <p className="text-sm text-slate-500">{result.description}</p>
            </Link>
          ))}
          {data.q && data.results.length === 0 ? (
            <p className="px-5 py-4 text-sm text-slate-500">Aucun resultat.</p>
          ) : null}
          {!data.q ? (
            <p className="px-5 py-4 text-sm text-slate-500">Saisis une recherche pour commencer.</p>
          ) : null}
        </div>
      </section>
    </div>
  );
}
