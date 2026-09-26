import { POCKET_BENCHMARKS } from '@/lib/domain/portfolio-transparency';

import { updateExposureProfileAction } from '../transparency-actions';
import type { EditableExposureAsset } from '../transparency-types';

const ASSET_CLASSES = [
  'Action',
  'ETF',
  'Fonds actif',
  'Liquidités',
  'Immobilier',
  'Matières premières',
  'Crypto',
  'Autre',
];
const GEOGRAPHIES = [
  'États-Unis',
  'Europe',
  'Zone euro',
  'Monde développé',
  'Marchés émergents',
  'International',
];

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="space-y-1 text-xs font-medium text-slate-600">
      <span>{label}</span>
      {children}
    </label>
  );
}

const controlClass =
  'w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-800';

function formatPriceSources(sources: string[]): string {
  const labels = sources.map((source) => {
    if (source.startsWith('yfinance')) return 'Yahoo Finance';
    if (source === 'trade_republic') return 'Trade Republic';
    if (source === 'linxea') return 'Linxea';
    if (source === 'manual') return 'saisie manuelle';
    return source;
  });
  return [...new Set(labels)].join(' + ') || 'aucun cours enregistré';
}

export function ExposureProfileEditor({ assets }: { assets: EditableExposureAsset[] }) {
  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-200 px-5 py-4">
        <h2 className="font-semibold text-slate-950">Classification des actifs</h2>
        <p className="mt-1 text-xs text-slate-500">
          Les valeurs déduites localement restent modifiables. La poche détermine le benchmark de
          comparaison.
        </p>
      </div>
      <div className="divide-y divide-slate-100">
        {assets.map((asset) => (
          <details className="group" key={asset.id}>
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 hover:bg-slate-50">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-slate-900">{asset.name}</p>
                <p className="mt-0.5 text-xs text-slate-500">
                  {asset.profile.assetClass} · {asset.profile.geography ?? 'Zone non renseignée'}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2 text-xs text-slate-500">
                {asset.holdingCount > 0 && (
                  <span className="rounded-full bg-blue-100 px-2 py-1 text-blue-800">
                    Yahoo via {asset.profile.proxyTicker} · {asset.holdingCount} lignes
                  </span>
                )}
                <span className="rounded-full bg-amber-100 px-2 py-1 text-amber-900">
                  {asset.profile.source === 'manual' ? 'Classé manuellement' : 'Déduit localement'}
                </span>
              </div>
            </summary>
            <form
              action={updateExposureProfileAction}
              className="border-t border-slate-100 bg-slate-50 px-5 py-4"
            >
              <input name="assetId" type="hidden" value={asset.id} />
              <input name="transparencyMode" type="hidden" value={asset.profile.transparencyMode} />
              <input
                name="referenceIndex"
                type="hidden"
                value={asset.profile.referenceIndex ?? ''}
              />
              <input name="proxyTicker" type="hidden" value={asset.profile.proxyTicker ?? ''} />
              <p className="mb-3 text-xs text-slate-500">
                Classification :{' '}
                {asset.profile.source === 'manual'
                  ? 'saisie manuelle'
                  : 'règles locales fondées sur le type, l’ISIN et le nom — pas Yahoo Finance'}
                {' · '}Cours/valorisation : {formatPriceSources(asset.priceSources)}
              </p>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <Field label="Classe d’actifs">
                  <select
                    className={controlClass}
                    defaultValue={asset.profile.assetClass}
                    name="assetClass"
                  >
                    {[...new Set([...ASSET_CLASSES, asset.profile.assetClass])].map((value) => (
                      <option key={value}>{value}</option>
                    ))}
                  </select>
                </Field>
                <Field label="Zone géographique">
                  <select
                    className={controlClass}
                    defaultValue={asset.profile.geography ?? ''}
                    name="geography"
                  >
                    <option value="">Non renseignée</option>
                    {[...new Set([...GEOGRAPHIES, asset.profile.geography].filter(Boolean))].map(
                      (value) => (
                        <option key={value!}>{value}</option>
                      )
                    )}
                  </select>
                </Field>
                <Field label="Style">
                  <input
                    className={controlClass}
                    defaultValue={asset.profile.style ?? ''}
                    name="style"
                    placeholder="Small & Mid Cap"
                  />
                </Field>
                <Field label="Thème">
                  <input
                    className={controlClass}
                    defaultValue={asset.profile.theme ?? ''}
                    name="theme"
                    placeholder="Technologie"
                  />
                </Field>
                <Field label="Poche / benchmark">
                  <select
                    className={controlClass}
                    defaultValue={asset.profile.pocketKey ?? ''}
                    name="pocketKey"
                  >
                    <option value="">Aucun benchmark</option>
                    {Object.entries(POCKET_BENCHMARKS).map(([key, value]) => (
                      <option key={key} value={key}>
                        {value.label} · {value.benchmarkLabel}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
              <div className="mt-3 flex justify-end">
                <button
                  className="rounded-md bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-700"
                  type="submit"
                >
                  Enregistrer
                </button>
              </div>
            </form>
          </details>
        ))}
      </div>
    </section>
  );
}
