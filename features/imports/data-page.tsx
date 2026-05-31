import { BankinImportClient } from '@/features/imports/bankin-import-client';
import { getRecentImportBatches } from '@/features/imports/queries';

const dateFormatter = new Intl.DateTimeFormat('fr-FR', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

export function DataPage() {
  const batches = getRecentImportBatches();

  return (
    <div className="px-5 py-5 lg:px-8 lg:py-7">
      <header className="mb-7 border-b border-slate-200 pb-5">
        <p className="text-sm font-medium text-slate-500">Imports et qualite</p>
        <h2 className="mt-1 text-3xl font-semibold tracking-normal text-slate-950">Donnees</h2>
      </header>

      <BankinImportClient />

      <section className="mt-6 rounded-lg border border-slate-200 bg-white">
        <div className="border-b border-slate-100 px-5 py-4">
          <h3 className="text-lg font-semibold">Historique des imports</h3>
        </div>
        <div className="divide-y divide-slate-100">
          {batches.length === 0 ? (
            <p className="px-5 py-4 text-sm text-slate-500">Aucun import pour le moment.</p>
          ) : (
            batches.map((batch) => (
              <div
                className="grid gap-2 px-5 py-4 text-sm md:grid-cols-[120px_1fr_140px_120px]"
                key={batch.id}
              >
                <span className="font-medium uppercase text-slate-500">{batch.source}</span>
                <span className="text-slate-950">{batch.filename}</span>
                <span className="text-slate-500">{batch.rowCount} lignes</span>
                <span className="text-slate-500">
                  {dateFormatter.format(new Date(batch.importedAt))}
                </span>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
