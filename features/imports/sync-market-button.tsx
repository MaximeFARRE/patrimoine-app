'use client';

import React, { useState, useTransition } from 'react';
import { RefreshCw, CheckCircle, XCircle } from 'lucide-react';
import { syncMarketDataAction } from './actions';

export function SyncMarketButton() {
  const [isPending, startTransition] = useTransition();
  const [status, setStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSync = () => {
    setStatus('idle');
    setErrorMsg(null);

    startTransition(async () => {
      try {
        await syncMarketDataAction();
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
            Mettre à jour les derniers cours des actifs financiers et parités de devises (USD, etc.)
            via Yahoo Finance.
          </p>
        </div>
        <button
          onClick={handleSync}
          disabled={isPending}
          className="shrink-0 flex items-center justify-center gap-2 rounded-md bg-slate-950 px-4 h-9 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
        >
          {isPending ? (
            <>
              <RefreshCw className="size-4 animate-spin" />
              Synchronisation...
            </>
          ) : (
            'Synchroniser les cours'
          )}
        </button>
      </div>

      {status === 'success' && (
        <div className="mt-3 flex items-center gap-2 rounded-lg bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-800 font-medium">
          <CheckCircle className="size-4 text-emerald-600 shrink-0" />
          <span>Les cours de bourse et taux de change ont été mis à jour avec succès.</span>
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
