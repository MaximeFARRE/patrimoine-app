'use client';

import { Upload } from 'lucide-react';
import { useState } from 'react';

import { formatEuros } from '@/lib/domain/format';

type PreviewResponse = {
  parsed: number;
  skipped: number;
  accounts: string[];
  categories: string[];
  sample: Array<{
    date: string;
    amountCents: number;
    direction: 'inflow' | 'outflow';
    description: string;
    accountName: string;
    finalCategory: string;
  }>;
  error?: string;
};

type ImportResponse = PreviewResponse & {
  batchId: number;
  inserted: number;
  duplicates: number;
};

export function BankinImportClient() {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [result, setResult] = useState<ImportResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  async function previewFile() {
    await sendFile('/api/imports/bankin/preview', setPreview);
  }

  async function importFile() {
    await sendFile('/api/imports/bankin/commit', (response) => {
      setResult(response as ImportResponse);
      window.location.reload();
    });
  }

  async function sendFile(
    endpoint: string,
    onSuccess: (response: PreviewResponse | ImportResponse) => void
  ) {
    if (!file) {
      setError('Choisis un fichier CSV Bankin.');
      return;
    }

    setError(null);
    setIsBusy(true);
    const formData = new FormData();
    formData.append('file', file);

    try {
      const response = await fetch(endpoint, { method: 'POST', body: formData });
      const payload = (await response.json()) as PreviewResponse | ImportResponse;

      if (!response.ok || payload.error) {
        setError(payload.error ?? 'Import impossible');
        return;
      }

      onSuccess(payload);
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-5">
      <div className="mb-5 flex items-center gap-2">
        <Upload aria-hidden="true" className="size-5 text-slate-500" />
        <h3 className="text-lg font-semibold">Import Bankin</h3>
      </div>

      <div className="grid gap-3 md:grid-cols-[1fr_auto_auto]">
        <input
          accept=".csv,text/csv"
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
          className="rounded-md border border-slate-200 px-4 py-2 text-sm font-medium"
          disabled={isBusy}
          onClick={previewFile}
          type="button"
        >
          Aperçu
        </button>
        <button
          className="rounded-md bg-slate-950 px-4 py-2 text-sm font-medium text-white"
          disabled={isBusy}
          onClick={importFile}
          type="button"
        >
          Importer
        </button>
      </div>

      {error ? <p className="mt-3 text-sm font-medium text-red-700">{error}</p> : null}
      {result ? (
        <p className="mt-3 text-sm font-medium text-emerald-700">
          {result.inserted} transactions importées, {result.duplicates} doublons ignorés.
        </p>
      ) : null}
      {preview ? <PreviewPanel preview={preview} /> : null}
    </div>
  );
}

function PreviewPanel({ preview }: { preview: PreviewResponse }) {
  return (
    <div className="mt-5 border-t border-slate-100 pt-5">
      <div className="grid gap-3 md:grid-cols-4">
        <PreviewMetric label="Lignes valides" value={String(preview.parsed)} />
        <PreviewMetric label="Ignorées" value={String(preview.skipped)} />
        <PreviewMetric label="Comptes" value={String(preview.accounts.length)} />
        <PreviewMetric label="Catégories" value={String(preview.categories.length)} />
      </div>
      <div className="mt-5 divide-y divide-slate-100">
        {preview.sample.map((row) => (
          <div
            className="grid gap-2 py-3 text-sm md:grid-cols-[100px_1fr_160px_120px]"
            key={row.date + row.description + row.amountCents}
          >
            <span className="text-slate-500">{row.date}</span>
            <span className="font-medium text-slate-950">
              {row.description || row.finalCategory}
            </span>
            <span className="text-slate-500">{row.accountName}</span>
            <span className={row.direction === 'inflow' ? 'text-emerald-700' : 'text-slate-700'}>
              {row.direction === 'inflow' ? '+' : '-'}
              {formatEuros(row.amountCents)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function PreviewMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md bg-slate-50 p-3">
      <p className="text-xs font-medium uppercase text-slate-500">{label}</p>
      <p className="mt-1 text-lg font-semibold text-slate-950">{value}</p>
    </div>
  );
}
