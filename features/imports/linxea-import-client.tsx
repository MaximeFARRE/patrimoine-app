'use client';

import { FileText, ShieldCheck } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { InlineError } from '@/components/inline-error';
import type { DataScope } from '@/lib/domain/scope';
import { LinxeaAccountDecisionPanel } from './components/linxea-account-decision';
import { LinxeaImportPreview } from './components/linxea-import-preview';
import type {
  LinxeaImportDecision,
  LinxeaImportResult,
  LinxeaPreview,
} from './linxea-import-types';

type LinxeaApiResponse = (LinxeaPreview | LinxeaImportResult) & { error?: string };

export function LinxeaImportClient({ scope }: { scope: DataScope }) {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<LinxeaPreview | null>(null);
  const [decision, setDecision] = useState<LinxeaImportDecision>({ action: 'create' });
  const [result, setResult] = useState<LinxeaImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const scopedPersonId = scope.type === 'person' ? scope.personId : null;

  async function send(endpoint: 'preview' | 'commit') {
    if (!file) {
      setError('Choisis un relevé de situation Linxea au format PDF.');
      return;
    }
    if (endpoint === 'commit' && decision.action === 'map' && !decision.accountId) {
      setError('Choisis le compte auquel associer ce contrat.');
      return;
    }

    setError(null);
    setIsBusy(true);
    const formData = new FormData();
    formData.append('file', file);
    if (scopedPersonId) formData.append('personId', String(scopedPersonId));
    if (endpoint === 'commit') formData.append('decision', JSON.stringify(decision));

    try {
      const response = await fetch(`/api/imports/linxea/${endpoint}`, {
        method: 'POST',
        body: formData,
      });
      const payload = (await response.json()) as LinxeaApiResponse;
      if (!response.ok || payload.error) {
        setError(payload.error ?? 'Import Linxea impossible.');
        return;
      }

      if (endpoint === 'preview') {
        const nextPreview = payload as LinxeaPreview;
        setPreview(nextPreview);
        setResult(null);
        setDecision(
          nextPreview.mappedAccountId
            ? { action: 'map', accountId: nextPreview.mappedAccountId }
            : { action: 'create', accountName: nextPreview.contractName }
        );
      } else {
        setResult(payload as LinxeaImportResult);
        router.refresh();
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Import Linxea impossible.');
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <section className="rounded-lg border border-slate-200 bg-white">
      <div className="flex flex-col gap-2 border-b border-slate-100 px-5 py-4 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-2">
          <FileText aria-hidden="true" className="size-5 text-slate-500" />
          <div>
            <h3 className="text-lg font-semibold">Assurance-vie Linxea</h3>
            <p className="mt-1 text-sm text-slate-500">
              Importe un relevé de situation Linxea Spirit généré par Spirica.
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
          <ShieldCheck className="size-4" /> Traitement local
        </span>
      </div>

      <div className="p-5">
        <div className="grid gap-3 md:grid-cols-[1fr_auto_auto]">
          <input
            accept=".pdf,application/pdf"
            className="rounded-md border border-slate-200 px-3 py-2 text-sm"
            onChange={(event) => {
              setFile(event.target.files?.[0] ?? null);
              setPreview(null);
              setResult(null);
              setError(null);
            }}
            type="file"
          />
          <button
            className="rounded-md border border-slate-200 px-4 py-2 text-sm font-medium disabled:opacity-50"
            disabled={isBusy || !file}
            onClick={() => send('preview')}
            type="button"
          >
            {isBusy ? 'Lecture...' : 'Aperçu'}
          </button>
          <button
            className="rounded-md bg-slate-950 px-4 py-2 text-sm font-medium text-white disabled:bg-slate-400"
            disabled={isBusy || !preview}
            onClick={() => send('commit')}
            type="button"
          >
            Importer
          </button>
        </div>

        <InlineError message={error} />
        {result ? (
          <p className="mt-3 text-sm font-medium text-emerald-700">
            {result.inserted} mouvement(s) importé(s), {result.duplicates} déjà présent(s).
          </p>
        ) : null}
        {preview ? (
          <>
            <LinxeaAccountDecisionPanel
              decision={decision}
              onChange={setDecision}
              preview={preview}
            />
            <LinxeaImportPreview preview={preview} />
          </>
        ) : null}
      </div>
    </section>
  );
}
