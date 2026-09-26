'use client';

import { useMemo } from 'react';
import { Area, AreaChart, CartesianGrid, Legend, Tooltip, XAxis, YAxis } from 'recharts';

import { ChartFrame, StableResponsiveContainer } from '@/components/chart-frame';
import { POCKET_BENCHMARKS, type PocketKey } from '@/lib/domain/portfolio-transparency';

import { UNCLASSIFIED_POCKET_KEY } from '../pocket-weight-history';
import type { PocketWeightHistoryPoint } from '../transparency-types';

const COLORS = [
  '#0f172a',
  '#2563eb',
  '#7c3aed',
  '#0f766e',
  '#ca8a04',
  '#db2777',
  '#ea580c',
  '#64748b',
];

function formatAxisDate(value: string): string {
  return new Intl.DateTimeFormat('fr-FR', { month: 'short', year: '2-digit' }).format(
    new Date(`${value}T00:00:00`)
  );
}

function pocketLabel(key: string): string {
  if (key === UNCLASSIFIED_POCKET_KEY) return 'Non classé';
  return POCKET_BENCHMARKS[key as PocketKey]?.label ?? key;
}

export function PocketWeightHistoryChart({ history }: { history: PocketWeightHistoryPoint[] }) {
  const pocketKeys = useMemo(
    () => [...new Set(history.flatMap((point) => Object.keys(point.weights)))],
    [history]
  );
  const chartData = useMemo(
    () =>
      history.map((point) => ({
        date: point.date,
        ...Object.fromEntries(pocketKeys.map((key) => [key, point.weights[key] ?? 0])),
      })),
    [history, pocketKeys]
  );

  if (chartData.length < 2 || pocketKeys.length === 0) return null;

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div>
        <h2 className="font-semibold text-slate-950">Évolution de l’allocation par poche</h2>
        <p className="mt-1 text-xs text-slate-500">
          Répartition valorisée chaque mois, pour le périmètre sélectionné. Les classifications
          actuelles sont appliquées à l’historique.
        </p>
      </div>
      <ChartFrame className="mt-4 h-[340px] w-full">
        <StableResponsiveContainer>
          <AreaChart data={chartData} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
            <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" vertical={false} />
            <XAxis
              dataKey="date"
              minTickGap={32}
              stroke="#64748b"
              tickFormatter={formatAxisDate}
              tickLine={false}
            />
            <YAxis
              domain={[0, 100]}
              stroke="#64748b"
              tickFormatter={(value) => `${value}%`}
              tickLine={false}
              width={44}
            />
            <Tooltip
              formatter={(value, name) => [
                `${Number(value).toFixed(1)} %`,
                pocketLabel(String(name)),
              ]}
              labelFormatter={(value) =>
                new Intl.DateTimeFormat('fr-FR', {
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
                }).format(new Date(`${String(value)}T00:00:00`))
              }
            />
            <Legend formatter={(value) => pocketLabel(String(value))} />
            {pocketKeys.map((key, index) => (
              <Area
                dataKey={key}
                fill={COLORS[index % COLORS.length]}
                fillOpacity={0.82}
                isAnimationActive={false}
                key={key}
                stackId="pockets"
                stroke={COLORS[index % COLORS.length]}
                type="monotone"
              />
            ))}
          </AreaChart>
        </StableResponsiveContainer>
      </ChartFrame>
    </section>
  );
}
