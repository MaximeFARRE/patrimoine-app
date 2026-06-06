'use client';

import { Upload, AlertTriangle, HelpCircle } from 'lucide-react';
import { useState } from 'react';

import { formatEuros } from '@/lib/domain/format';

type PreviewResponse = {
  parsed: number;
  skipped: number;
  unknownAssets: Array<{ rawIdentifier: string; name: string }>;
  sample: Array<{
    date: string;
    type: 'ACHAT' | 'VENTE' | 'DIVIDENDE';
    rawIdentifier: string;
    name: string;
    quantity: number;
    unitPriceCents: number;
    amountCents: number;
    resolvedAssetSymbol: string | null;
  }>;
  error?: string;
};

type ImportResponse = PreviewResponse & {
  batchId: number;
  inserted: number;
  duplicates: number;
};

type AssetOption = {
  id: number;
  symbol: string;
  name: string;
};

export function TrImportClient({ assets }: { assets: AssetOption[] }) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [result, setResult] = useState<ImportResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [mappings, setMappings] = useState<Record<string, number>>({});

  async function previewFile() {
    setError(null);
    setResult(null);
    setPreview(null);
    setMappings({});

    if (!file) {
      setError('Choisis un fichier CSV Trade Republic.');
      return;
    }

    setIsBusy(true);
    const formData = new FormData();
    formData.append('file', file);

    try {
      const response = await fetch('/api/imports/tr/preview', {
        method: 'POST',
        body: formData,
      });
      const payload = (await response.json()) as PreviewResponse;

      if (!response.ok || payload.error) {
        setError(payload.error ?? 'Impossible de lire le fichier.');
        return;
      }

      setPreview(payload);
      // Initialize mappings for unknown assets
      const initialMappings: Record<string, number> = {};
      payload.unknownAssets.forEach((asset) => {
        initialMappings[asset.rawIdentifier] = 0;
      });
      setMappings(initialMappings);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Une erreur est survenue.');
    } finally {
      setIsBusy(false);
    }
  }

  async function importFile() {
    if (!file) return;

    // Check if there are unmapped assets
    const unmappedList =
      preview?.unknownAssets.filter((asset) => !mappings[asset.rawIdentifier]) || [];

    if (unmappedList.length > 0) {
      setError('Veuillez associer tous les actifs inconnus avant d’importer.');
      return;
    }

    setError(null);
    setIsBusy(true);

    const formData = new FormData();
    formData.append('file', file);
    formData.append('mappings', JSON.stringify(mappings));

    try {
      const response = await fetch('/api/imports/tr/commit', {
        method: 'POST',
        body: formData,
      });
      const payload = (await response.json()) as ImportResponse;

      if (!response.ok || payload.error) {
        setError(payload.error ?? "L'importation a échoué.");
        return;
      }

      setResult(payload);
      window.location.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Une erreur est survenue.');
    } finally {
      setIsBusy(false);
    }
  }

  const handleMappingChange = (rawIdentifier: string, assetId: number) => {
    setMappings((prev) => ({
      ...prev,
      [rawIdentifier]: assetId,
    }));
  };

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-5">
      <div className="mb-5 flex items-center gap-2">
        <Upload aria-hidden="true" className="size-5 text-slate-500" />
        <h3 className="text-lg font-semibold">Import Trade Republic</h3>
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
            setMappings({});
          }}
          type="file"
        />
        <button
          className="rounded-md border border-slate-200 px-4 py-2 text-sm font-medium transition hover:bg-slate-50 disabled:opacity-50"
          disabled={isBusy}
          onClick={previewFile}
          type="button"
        >
          Aperçu
        </button>
        <button
          className="rounded-md bg-slate-950 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-900 disabled:opacity-50"
          disabled={isBusy || !preview}
          onClick={importFile}
          type="button"
        >
          Importer
        </button>
      </div>

      {error ? <p className="mt-3 text-sm font-medium text-red-700">{error}</p> : null}
      {result ? (
        <p className="mt-3 text-sm font-medium text-emerald-700">
          {result.inserted} transactions importées avec succès ({result.duplicates} doublons
          ignorés).
        </p>
      ) : null}

      {preview ? (
        <div className="mt-5 border-t border-slate-100 pt-5">
          {/* Metrics summary */}
          <div className="grid gap-3 sm:grid-cols-4">
            <PreviewMetric label="Lignes lues" value={String(preview.parsed)} />
            <PreviewMetric label="Ignorées" value={String(preview.skipped)} />
            <PreviewMetric label="Actifs inconnus" value={String(preview.unknownAssets.length)} />
            <PreviewMetric
              label="Statut"
              value={preview.unknownAssets.length > 0 ? 'Mapping requis' : 'Prêt'}
            />
          </div>

          {/* Mapping Section if there are unknown assets */}
          {preview.unknownAssets.length > 0 && (
            <div className="mt-5 rounded-lg border border-amber-200 bg-amber-50/50 p-4">
              <h4 className="flex items-center gap-2 text-sm font-semibold text-amber-900">
                <AlertTriangle className="size-4 text-amber-600" />
                Mapping des actifs requis
              </h4>
              <p className="mt-1 text-xs text-amber-700">
                Certains ISIN ou tickers de votre fichier CSV ne sont pas configurés. Veuillez les
                associer à un actif local existant.
              </p>

              <div className="mt-4 space-y-3">
                {preview.unknownAssets.map((asset) => (
                  <div
                    key={asset.rawIdentifier}
                    className="flex flex-col gap-2 rounded border border-amber-200 bg-white p-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <span className="font-semibold text-slate-900 text-xs sm:text-sm">
                        {asset.rawIdentifier}
                      </span>
                      <span className="text-slate-500 text-xs ml-2">({asset.name})</span>
                    </div>

                    <div className="flex items-center gap-2">
                      <select
                        aria-label={`Associer ${asset.rawIdentifier}`}
                        className="rounded border border-slate-200 bg-white px-2 py-1 text-xs text-slate-900 outline-none focus:border-slate-400"
                        value={mappings[asset.rawIdentifier] || 0}
                        onChange={(e) =>
                          handleMappingChange(asset.rawIdentifier, Number(e.target.value))
                        }
                      >
                        <option value={0}>-- Choisir un actif --</option>
                        {assets.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.symbol} - {a.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-3 flex items-start gap-1.5 text-[11px] text-amber-700">
                <HelpCircle className="size-3.5 shrink-0 mt-0.5" />
                <span>
                  Si l&apos;actif de destination n&apos;existe pas encore dans la liste, veuillez
                  d&apos;abord le créer dans l&apos;onglet <strong>Opérations &amp; Actifs</strong>{' '}
                  de la page Portefeuille, puis relancez l&apos;aperçu.
                </span>
              </div>
            </div>
          )}

          {/* Sample preview list */}
          <div className="mt-5">
            <h4 className="mb-2 text-xs font-semibold uppercase text-slate-500">
              Aperçu des premières opérations
            </h4>
            <div className="divide-y divide-slate-100">
              {preview.sample.map((row, idx) => (
                <div
                  className="grid gap-2 py-3 text-sm md:grid-cols-[100px_100px_1fr_160px_120px]"
                  key={idx}
                >
                  <span className="text-slate-500">{row.date}</span>
                  <span className="font-semibold uppercase text-slate-600 text-xs">{row.type}</span>
                  <span className="font-medium text-slate-950">
                    {row.name}{' '}
                    <span className="text-xs text-slate-400 font-normal">
                      ({row.rawIdentifier})
                    </span>
                  </span>
                  <span className="text-slate-500 text-xs">
                    {row.resolvedAssetSymbol ? (
                      <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-emerald-700 border border-emerald-100">
                        Lié : {row.resolvedAssetSymbol}
                      </span>
                    ) : (
                      <span className="rounded bg-amber-50 px-1.5 py-0.5 text-amber-700 border border-amber-100">
                        Mapping requis
                      </span>
                    )}
                  </span>
                  <span className={row.type === 'ACHAT' ? 'text-slate-700' : 'text-emerald-700'}>
                    {row.type === 'ACHAT' ? '-' : '+'}
                    {formatEuros(row.amountCents)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : null}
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
