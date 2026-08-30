import type { AssetPerformanceSeries } from '../asset-performance-comparison';

type AssetPerformanceSelectorProps = {
  colors: Map<number, string>;
  onChange: (assetIds: number[]) => void;
  selectedAssetIds: number[];
  series: AssetPerformanceSeries[];
};

export function AssetPerformanceSelector({
  colors,
  onChange,
  selectedAssetIds,
  series,
}: AssetPerformanceSelectorProps) {
  const selectedIds = new Set(selectedAssetIds);
  const selectType = (assetType: string) =>
    onChange(series.filter((item) => item.assetType === assetType).map((item) => item.assetId));

  const toggleAsset = (assetId: number) => {
    onChange(
      selectedIds.has(assetId)
        ? selectedAssetIds.filter((id) => id !== assetId)
        : [...selectedAssetIds, assetId]
    );
  };

  return (
    <div className="mt-5 border-t border-slate-100 pt-5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
          Sélection rapide
        </span>
        <QuickButton label="Toutes les actions" onClick={() => selectType('action')} />
        <QuickButton label="Tous les ETF" onClick={() => selectType('etf')} />
        <QuickButton
          label="Tout afficher"
          onClick={() => onChange(series.map((item) => item.assetId))}
        />
        <QuickButton label="Effacer" onClick={() => onChange([])} />
      </div>

      <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Actifs comparés">
        {series.map((item) => {
          const isSelected = selectedIds.has(item.assetId);
          const latestPerformance = item.points.at(-1)?.performance ?? 0;

          return (
            <button
              aria-pressed={isSelected}
              className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-left text-sm transition ${
                isSelected
                  ? 'border-slate-300 bg-slate-50 text-slate-950 shadow-sm'
                  : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50'
              }`}
              key={item.assetId}
              onClick={() => toggleAsset(item.assetId)}
              type="button"
            >
              <span
                className="size-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: isSelected ? colors.get(item.assetId) : '#cbd5e1' }}
              />
              <span className="font-semibold">{item.label}</span>
              <span
                className={`text-xs font-semibold ${
                  latestPerformance >= 0 ? 'text-emerald-600' : 'text-rose-600'
                }`}
              >
                {formatPerformance(latestPerformance)}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function QuickButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition hover:border-slate-300 hover:bg-slate-50"
      onClick={onClick}
      type="button"
    >
      {label}
    </button>
  );
}

function formatPerformance(value: number): string {
  return new Intl.NumberFormat('fr-FR', {
    style: 'percent',
    maximumFractionDigits: 1,
    signDisplay: 'always',
  }).format(value);
}
