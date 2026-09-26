'use client';

import { useMemo, useState } from 'react';
import { CartesianGrid, Legend, Line, LineChart, Tooltip, XAxis, YAxis } from 'recharts';

import { ChartFrame, StableResponsiveContainer } from '@/components/chart-frame';
import { formatEuros, formatPercent } from '@/lib/domain/format';

import {
  buildPeriodChartData,
  CHART_PERIODS,
  type ChartPeriod,
} from '../pocket-performance-periods';
import type { PocketPerformance } from '../transparency-types';

const PERIOD_LABELS: Record<ChartPeriod, string> = {
  YTD: 'YTD',
  '6M': '6 mois',
  '1Y': '1 an',
  '3Y': '3 ans',
  '5Y': '5 ans',
  MAX: 'Max',
};

function formatAxisDate(value: string): string {
  return new Intl.DateTimeFormat('fr-FR', { month: 'short', year: '2-digit' }).format(
    new Date(`${value}T00:00:00`)
  );
}

function formatFullDate(value: string): string {
  return new Intl.DateTimeFormat('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(`${value}T00:00:00`));
}

function formatTableDate(value: string): string {
  return new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(`${value}T00:00:00`));
}

export function PocketPerformanceChart({ pocket }: { pocket: PocketPerformance }) {
  const [period, setPeriod] = useState<ChartPeriod>('MAX');
  const chartData = useMemo(
    () => buildPeriodChartData(pocket.chartPoints, period),
    [pocket.chartPoints, period]
  );
  const contributingAssets = useMemo(() => {
    const periodStart = chartData[0]?.date;
    const periodEnd = chartData.at(-1)?.date;
    if (!periodStart || !periodEnd) return [];
    return pocket.contributingAssets.filter(
      (asset) =>
        asset.entryDate <= periodEnd && (asset.exitDate === null || asset.exitDate >= periodStart)
    );
  }, [chartData, pocket.contributingAssets]);

  if (chartData.length < 2) {
    return (
      <div className="mt-5 flex h-52 items-center justify-center rounded-lg bg-slate-50 text-sm text-slate-500">
        Historique insuffisant pour tracer cette poche.
      </div>
    );
  }

  return (
    <div className="mt-6 border-t border-slate-100 pt-5">
      <div>
        <h3 className="text-sm font-semibold text-slate-900">Évolution comparée · base 100</h3>
        <p className="mt-1 text-xs text-slate-500">
          Le portefeuille et {pocket.benchmarkLabel} démarrent à 100 au début de la période.
        </p>
      </div>
      <div className="mt-4 flex flex-wrap gap-1.5">
        {CHART_PERIODS.map((value) => (
          <button
            aria-pressed={period === value}
            className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition ${
              period === value
                ? 'bg-slate-900 text-white'
                : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
            key={value}
            onClick={() => setPeriod(value)}
            type="button"
          >
            {PERIOD_LABELS[value]}
          </button>
        ))}
      </div>
      <ChartFrame className="mt-4 h-[320px] w-full">
        <StableResponsiveContainer>
          <LineChart data={chartData} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
            <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" vertical={false} />
            <XAxis
              dataKey="date"
              minTickGap={32}
              stroke="#64748b"
              tickFormatter={formatAxisDate}
              tickLine={false}
            />
            <YAxis
              domain={['auto', 'auto']}
              stroke="#64748b"
              tickFormatter={(value) => Number(value).toFixed(0)}
              tickLine={false}
              width={48}
            />
            <Tooltip
              formatter={(value, name) => [`${Number(value).toFixed(1)} (base 100)`, name]}
              labelFormatter={(value) => formatFullDate(String(value))}
            />
            <Legend />
            <Line
              connectNulls
              dataKey="portfolioIndex"
              dot={false}
              isAnimationActive={false}
              name={pocket.label}
              stroke="#0f172a"
              strokeWidth={2.5}
              type="monotone"
            />
            <Line
              connectNulls
              dataKey="benchmarkIndex"
              dot={false}
              isAnimationActive={false}
              name={pocket.benchmarkLabel}
              stroke="#6366f1"
              strokeDasharray="5 4"
              strokeWidth={2.5}
              type="monotone"
            />
          </LineChart>
        </StableResponsiveContainer>
      </ChartFrame>
      <div className="mt-5 border-t border-slate-100 pt-5">
        <div className="flex flex-col justify-between gap-1 sm:flex-row sm:items-end">
          <div>
            <h4 className="text-sm font-semibold text-slate-900">
              Actifs pris en compte · {contributingAssets.length}
            </h4>
            <p className="mt-1 text-xs text-slate-500">
              Inclut les lignes sorties pendant la période. Le poids correspond à la répartition
              actuelle de la poche ; une ligne vendue affiche donc 0 %.
            </p>
          </div>
        </div>
        {contributingAssets.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">
            Aucun actif avec une période de détention documentée sur cette plage.
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto rounded-lg border border-slate-200">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-medium uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-3 py-2.5">Actif</th>
                  <th className="px-3 py-2.5">Statut</th>
                  <th className="px-3 py-2.5">Entrée</th>
                  <th className="px-3 py-2.5">Sortie</th>
                  <th className="px-3 py-2.5 text-right">Valeur actuelle</th>
                  <th className="px-3 py-2.5 text-right">Poids</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white text-slate-700">
                {contributingAssets.map((asset) => (
                  <tr key={`${asset.assetId}-${asset.entryDate}-${asset.exitDate ?? 'active'}`}>
                    <td className="px-3 py-3">
                      <p className="font-medium text-slate-900">{asset.name}</p>
                      <p className="text-xs text-slate-500">{asset.symbol}</p>
                    </td>
                    <td className="px-3 py-3">
                      <span
                        className={`rounded-full px-2 py-1 text-xs font-medium ${
                          asset.isActive
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {asset.isActive ? 'En portefeuille' : 'Sorti'}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3">
                      {formatTableDate(asset.entryDate)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3">
                      {asset.exitDate ? formatTableDate(asset.exitDate) : '—'}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-right font-medium text-slate-900">
                      {asset.isActive ? formatEuros(asset.currentValueCents) : '—'}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-right font-medium text-slate-900">
                      {formatPercent(asset.currentWeightPercent / 100)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
