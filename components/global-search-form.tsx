import { Search } from 'lucide-react';

export function GlobalSearchForm({ scopeValue }: { scopeValue: string }) {
  return (
    <form action="/recherche" className="mt-5" method="get" role="search">
      <input name="scope" type="hidden" value={scopeValue} />
      <label className="sr-only" htmlFor="global-search">
        Recherche globale
      </label>
      <div className="flex h-10 items-center gap-2 rounded-md border border-slate-200 bg-white px-3 text-slate-500 focus-within:border-slate-400">
        <Search aria-hidden="true" className="size-4 shrink-0" />
        <input
          className="min-w-0 flex-1 bg-transparent text-sm text-slate-950 outline-none placeholder:text-slate-400"
          id="global-search"
          name="q"
          placeholder="Rechercher"
          type="search"
        />
      </div>
    </form>
  );
}
