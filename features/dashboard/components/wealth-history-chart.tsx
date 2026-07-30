'use client';

import { useState } from 'react';
import { Line, LineChart, CartesianGrid, Legend, Tooltip, XAxis, YAxis } from 'recharts';

import { ChartFrame, StableResponsiveContainer } from '../../../components/chart-frame';
import type { WealthHistory } from '../snapshot-service';

type ChartPoint = {
  month: string;
  label: string;
  patrimoine: number | null;
  epargne: number | null;
  dette: number | null;
};

export function WealthHistoryChart({ history }: { history: WealthHistory }) {
  const [period, setPeriod] = useState<12 | 24>(12);
  const selectedPoints = history.points.slice(-period);
  const chartData = addMissingMonths(
    selectedPoints.map((point) => ({
      month: point.month,
      label: formatMonth(point.month),
      patrimoine: point.netWorthCents / 100,
      epargne: point.cumulativeSavingsCents / 100,
      dette: point.debtCents / 100,
    }))
  );

  return (
    <section className="mt-6 rounded-lg border border-slate-200 bg-white p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h3 className="text-lg font-semibold">Progression patrimoniale</h3>
          <p className="mt-1 text-sm text-slate-500">
            Historique enregistré automatiquement à chaque période observée.
          </p>
        </div>
        <div className="inline-flex self-start rounded-md border border-slate-200 bg-white p-0.5">
          {[12, 24].map((value) => (
            <button
              className={`h-8 px-3 text-xs font-semibold ${
                period === value ? 'rounded bg-slate-950 text-white' : 'text-slate-600'
              }`}
              key={value}
              onClick={() => setPeriod(value as 12 | 24)}
              type="button"
            >
              {value} mois
            </button>
          ))}
        </div>
      </div>

      {selectedPoints.length < 2 ? (
        <div className="mt-5 flex h-48 items-center justify-center border-t border-slate-100 text-center">
          <p className="max-w-md text-sm text-slate-500">
            L’historique démarre avec ce premier snapshot. La courbe apparaîtra après une seconde
            période observée.
          </p>
        </div>
      ) : (
        <>
          {history.hasMissingMonths && (
            <p className="mt-4 text-xs text-slate-500">
              Certaines périodes sont absentes ; les lignes sont interrompues à ces endroits.
            </p>
          )}
          <ChartFrame className="mt-4 h-80 w-full">
            <StableResponsiveContainer>
              <LineChart data={chartData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="label" stroke="#64748b" tickLine={false} />
                <YAxis
                  stroke="#64748b"
                  tickFormatter={(value) => `${Math.round(Number(value) / 1000)} k€`}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(value) => [`${Math.round(Number(value)).toLocaleString('fr-FR')} €`]}
                />
                <Legend />
                <Line
                  connectNulls={false}
                  dataKey="patrimoine"
                  dot={false}
                  name="Patrimoine net"
                  stroke="#0f172a"
                  strokeWidth={3}
                />
                <Line
                  connectNulls={false}
                  dataKey="epargne"
                  dot={false}
                  name="Épargne cumulée"
                  stroke="#059669"
                  strokeWidth={2}
                />
                <Line
                  connectNulls={false}
                  dataKey="dette"
                  dot={false}
                  name="Dette restante"
                  stroke="#d97706"
                  strokeWidth={2}
                />
              </LineChart>
            </StableResponsiveContainer>
          </ChartFrame>
        </>
      )}
    </section>
  );
}

function addMissingMonths(points: ChartPoint[]): ChartPoint[] {
  const result: ChartPoint[] = [];
  for (const point of points) {
    const previous = result.at(-1);
    if (previous) {
      let month = nextMonth(previous.month);
      while (month < point.month) {
        result.push({
          month,
          label: formatMonth(month),
          patrimoine: null,
          epargne: null,
          dette: null,
        });
        month = nextMonth(month);
      }
    }
    result.push(point);
  }
  return result;
}

function nextMonth(monthKey: string): string {
  const [year, month] = monthKey.split('-').map(Number);
  return new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 7);
}

function formatMonth(monthKey: string): string {
  const [year, month] = monthKey.split('-');
  return `${month}/${year.slice(-2)}`;
}
