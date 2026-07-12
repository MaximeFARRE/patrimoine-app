'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';

import { ConfirmDialog } from '@/components/dialog';
import { rollbackImportBatchAction } from '@/features/imports/actions';
import type { ImportBatchItem } from '@/features/imports/queries';

const dateFormatter = new Intl.DateTimeFormat('fr-FR', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

export function ImportHistory({ batches }: { batches: ImportBatchItem[] }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [batchToRollback, setBatchToRollback] = useState<ImportBatchItem | null>(null);
  const [error, setError] = useState<string | null>(null);

  function confirmRollback() {
    if (!batchToRollback) {
      return;
    }

    const formData = new FormData();
    formData.append('batchId', String(batchToRollback.id));
    setError(null);

    startTransition(async () => {
      try {
        await rollbackImportBatchAction(formData);
        setBatchToRollback(null);
        router.refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Annulation de l'import impossible.");
      }
    });
  }

  return (
    <section className="mt-6 rounded-lg border border-slate-200 bg-white">
      <div className="border-b border-slate-100 px-5 py-4">
        <h3 className="text-lg font-semibold">Historique des imports</h3>
      </div>
      {error ? <p className="px-5 pt-4 text-sm font-medium text-red-700">{error}</p> : null}
      <div className="divide-y divide-slate-100">
        {batches.length === 0 ? (
          <p className="px-5 py-4 text-sm text-slate-500">Aucun import pour le moment.</p>
        ) : (
          batches.map((batch) => (
            <div
              className="grid gap-2 px-5 py-4 text-sm md:grid-cols-[120px_1fr_120px_110px_100px_auto] md:items-center"
              key={batch.id}
            >
              <span className="font-medium uppercase text-slate-500">{batch.source}</span>
              <span className="text-slate-950">{batch.filename}</span>
              <span className="text-slate-500">{batch.rowCount} lignes</span>
              <span className="text-slate-500">{formatBatchStatus(batch.status)}</span>
              <span className="text-slate-500">
                {dateFormatter.format(new Date(batch.importedAt))}
              </span>
              {batch.status === 'committed' && batch.rowCount > 0 ? (
                <button
                  className="rounded-md border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-700 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
                  disabled={isPending}
                  onClick={() => {
                    setError(null);
                    setBatchToRollback(batch);
                  }}
                  type="button"
                >
                  Annuler
                </button>
              ) : (
                <span className="text-xs text-slate-400">--</span>
              )}
            </div>
          ))
        )}
      </div>

      <ConfirmDialog
        confirmLabel="Annuler l'import"
        description={rollbackDescription(batchToRollback)}
        isOpen={batchToRollback !== null}
        isPending={isPending}
        onClose={() => setBatchToRollback(null)}
        onConfirm={confirmRollback}
        title="Annuler cet import"
        tone="danger"
      />
    </section>
  );
}

function rollbackDescription(batch: ImportBatchItem | null): string {
  if (!batch) {
    return '';
  }

  return `Annuler l'import "${batch.filename}" supprimera ${batch.rowCount} transaction(s) importée(s). Cette action ne touchera pas aux transactions créées manuellement.`;
}

function formatBatchStatus(status: string): string {
  if (status === 'rolled_back') {
    return 'Annulé';
  }

  if (status === 'committed') {
    return 'Importé';
  }

  return status;
}
