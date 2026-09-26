'use client';

import { RefreshCw } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';

import { syncPortfolioExposuresAction } from '../transparency-actions';

export function TransparencySyncButton({ lastSync }: { lastSync: string | null }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const sync = () => {
    setError(null);
    startTransition(async () => {
      try {
        await syncPortfolioExposuresAction();
        router.refresh();
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : 'Synchronisation impossible.');
      }
    });
  };

  return (
    <div className="text-right">
      <button
        className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-50"
        disabled={isPending}
        onClick={sync}
        type="button"
      >
        <RefreshCw className={`h-4 w-4 ${isPending ? 'animate-spin' : ''}`} />
        {isPending ? 'Actualisation…' : 'Actualiser les sous-jacents'}
      </button>
      <p className="mt-1 text-xs text-slate-500">
        {lastSync ? `Dernière composition : ${lastSync}` : 'Aucune composition synchronisée'}
      </p>
      {error && <p className="mt-1 max-w-md text-xs text-rose-600">{error}</p>}
    </div>
  );
}
