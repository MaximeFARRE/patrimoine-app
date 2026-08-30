'use client';

import React, { useState, useTransition } from 'react';
import { RefreshCw, CheckCircle, XCircle } from 'lucide-react';
import { syncHistoricalMarketDataAction, syncMarketDataAction } from './actions';

type SyncMode = 'latest' | 'history';

export function SyncMarketButton() {
  const [isPending, startTransition] = useTransition();
  const [status, setStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [syncMode, setSyncMode] = useState<SyncMode>('latest');

  const handleSync = (mode: SyncMode) => {
    setStatus('idle');
    setErrorMsg(null);
    setSyncMode(mode);

    startTransition(async () => {
      try {
        await (mode === 'history' ? syncHistoricalMarketDataAction() : syncMarketDataAction());
        setStatus('success');
      } catch (err: unknown) {
        setStatus('error');
        const message =
          err instanceof Error
            ? err.message
            : 'Une erreur est survenue lors de la synchronisation.';
        setErrorMsg(message);
      }
    });
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-base font-semibold text-slate-950 flex items-center gap-2">
            <RefreshCw
              className={`size-4 ${isPending ? 'animate-spin text-indigo-600' : 'text-slate-500'}`}
            />
            Cours de Bourse & Devises
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            Mettez à jour les cours récents ou récupérez l&apos;historique de chaque actif depuis sa
            première date d&apos;achat via Yahoo Finance.
          </p>
        </div>
        <div className="flex shrink-0 flex-col gap-2 sm:flex-row">
          <button
            onClick={() => handleSync('latest')}
            disabled={isPending}
            className="flex h-9 items-center justify-center gap-2 rounded-md border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
          >
            {isPending && syncMode === 'latest' && <RefreshCw className="size-4 animate-spin" />}
            {isPending && syncMode === 'latest' ? 'Synchronisation...' : 'Mettre à jour'}
          </button>
          <button
            onClick={() => handleSync('history')}
            disabled={isPending}
            className="flex h-9 items-center justify-center gap-2 rounded-md bg-slate-950 px-4 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50"
          >
            {isPending && syncMode === 'history' && <RefreshCw className="size-4 animate-spin" />}
            {isPending && syncMode === 'history'
              ? 'Récupération en cours...'
              : "Récupérer tout l'historique"}
          </button>
        </div>
      </div>

      <p className="mt-3 text-xs text-slate-400">
        Le rattrapage complet peut durer plusieurs minutes selon le nombre d&apos;actifs.
      </p>

      {status === 'success' && (
        <div className="mt-3 flex items-center gap-2 rounded-lg bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-800 font-medium">
          <CheckCircle className="size-4 text-emerald-600 shrink-0" />
          <span>
            {syncMode === 'history'
              ? "L'historique des cours a été récupéré depuis les premières dates d'achat."
              : 'Les cours de bourse et taux de change ont été mis à jour avec succès.'}
          </span>
        </div>
      )}

      {status === 'error' && (
        <div className="mt-3 flex items-start gap-2 rounded-lg bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800 font-medium font-mono whitespace-pre-wrap">
          <XCircle className="size-4 text-rose-600 shrink-0 mt-0.5" />
          <div className="min-w-0 flex-1">
            <p className="font-semibold font-sans">La synchronisation a échoué :</p>
            <p className="mt-1 text-rose-700">{errorMsg}</p>
          </div>
        </div>
      )}
    </div>
  );
}
