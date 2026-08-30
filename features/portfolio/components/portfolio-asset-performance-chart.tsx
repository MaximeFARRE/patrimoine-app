'use client';

import { useMemo, useState } from 'react';
import { Activity } from 'lucide-react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import { ChartFrame, StableResponsiveContainer } from '../../../components/chart-frame';
import { formatPercent } from '../../../lib/domain/format';
import type { AssetPerformanceSeries } from '../asset-performance-comparison';
import { buildChartData, formatAxisDate, formatFullDate } from './asset-performance-chart-data';
import { AssetPerformanceSelector } from './asset-performance-selector';

const CHART_COLORS = [
  '#4f46e5',
  '#059669',
  '#d97706',
  '#db2777',
  '#0891b2',
  '#7c3aed',
  '#dc2626',
  '#475569',
];

export function PortfolioAssetPerformanceChart({ series }: { series: AssetPerformanceSeries[] }) {
  const [selectedAssetIds, setSelectedAssetIds] = useState(() => {
    const etfSeries = series.filter((item) => item.assetType === 'etf');
    return (etfSeries.length > 0 ? etfSeries : series.slice(0, 5)).map((item) => item.assetId);
  });
  const colors = useMemo(
    () =>
      new Map(
        series.map((item, index) => [item.assetId, CHART_COLORS[index % CHART_COLORS.length]])
      ),
    [series]
  );
  const selectedSeries = series.filter((item) => selectedAssetIds.includes(item.assetId));
  const chartData = useMemo(() => buildChartData(selectedSeries), [selectedSeries]);

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-col gap-1">
        <h3 className="flex items-center gap-2 text-base font-semibold text-slate-950">
          <Activity className="size-4" />
          Performance comparée des actifs
        </h3>
        <p className="text-sm text-slate-500">
          Chaque actif démarre à 0 % à sa première date d’achat, sur la base de son prix de revient
          moyen actuel.
        </p>
      </div>

      {series.length === 0 ? (
        <div className="mt-5 flex h-56 items-center justify-center border-t border-slate-100 text-center">
          <p className="max-w-lg text-sm text-slate-500">
            Aucun actif actuellement détenu ne dispose d’un prix d’achat exploitable.
          </p>
        </div>
      ) : (
        <>
          <AssetPerformanceSelector
            colors={colors}
            onChange={setSelectedAssetIds}
            selectedAssetIds={selectedAssetIds}
            series={series}
          />

          {selectedSeries.length === 0 ? (
            <div className="mt-5 flex h-64 items-center justify-center rounded-lg bg-slate-50 text-sm text-slate-500">
              Sélectionnez au moins un actif pour afficher sa courbe.
            </div>
          ) : (
            <ChartFrame className="mt-5 h-[360px] w-full">
              <StableResponsiveContainer>
                <LineChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="timestamp"
                    domain={['dataMin', 'dataMax']}
                    scale="time"
                    stroke="#64748b"
                    tickFormatter={formatAxisDate}
                    tickLine={false}
                    type="number"
                  />
                  <YAxis
                    stroke="#64748b"
                    tickFormatter={(value) => formatPercent(Number(value))}
                    tickLine={false}
                    width={64}
                  />
                  <Tooltip
                    formatter={(value, name) => [formatPercent(Number(value)), name]}
                    labelFormatter={(value) => formatFullDate(Number(value))}
                  />
                  <Legend />
                  <ReferenceLine stroke="#94a3b8" strokeDasharray="4 4" y={0} />
                  {selectedSeries.map((item) => (
                    <Line
                      connectNulls
                      dataKey={`asset-${item.assetId}`}
                      dot={false}
                      isAnimationActive={false}
                      key={item.assetId}
                      name={item.label}
                      stroke={colors.get(item.assetId)}
                      strokeWidth={2.5}
                      type="monotone"
                    />
                  ))}
                </LineChart>
              </StableResponsiveContainer>
            </ChartFrame>
          )}

          <p className="mt-3 text-xs text-slate-400">
            Comparaison du cours dans la devise de l’actif, hors dividendes, frais et effet de
            change.
          </p>
        </>
      )}
    </section>
  );
}
