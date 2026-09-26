'use client';

import { CartesianGrid, Legend, Line, LineChart, Tooltip, XAxis, YAxis } from 'recharts';

import { ChartFrame, StableResponsiveContainer } from '@/components/chart-frame';

import type { PocketPerformance } from '../transparency-types';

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

export function PocketPerformanceChart({ pocket }: { pocket: PocketPerformance }) {
  if (pocket.chartPoints.length < 2) {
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
          Le portefeuille et {pocket.benchmarkLabel} démarrent à 100 à la première date de la poche.
        </p>
      </div>
      <ChartFrame className="mt-4 h-[320px] w-full">
        <StableResponsiveContainer>
          <LineChart data={pocket.chartPoints} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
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
              formatter={(value, name) => [Number(value).toFixed(1), name]}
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
    </div>
  );
}
