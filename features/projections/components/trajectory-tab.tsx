import React from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from 'recharts';
import { TrendingUp, Sparkles, Flame } from 'lucide-react';
import { ChartFrame, StableResponsiveContainer } from '@/components/chart-frame';
import { formatEuros } from '../../../lib/domain/format';
import { KpiCard } from './kpi-card';
import type { ProjectionBase, DeterministicResult } from '../../../lib/domain/projections';

export interface TrajectoryTabProps {
  base: ProjectionBase;
  deterministic: DeterministicResult;
  monthlyContribution: number;
  fireMultiple: number;
  isMounted: boolean;
}

export function TrajectoryTab({
  base,
  deterministic,
  monthlyContribution,
  fireMultiple,
  isMounted,
}: TrajectoryTabProps) {
  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <section className="grid gap-4 md:grid-cols-3">
        <KpiCard
          label="Patrimoine initial"
          value={formatEuros(base.currentNetWorth * 100)}
          sub={`Actifs bruts : ${formatEuros((base.currentNetWorth + base.currentCredits) * 100)}`}
          icon={<TrendingUp className="size-5 text-slate-500" />}
        />
        <KpiCard
          label="Patrimoine final estimé"
          value={formatEuros(deterministic.finalNetWorth * 100)}
          sub={`Épargne mensuelle effective : ${formatEuros(monthlyContribution * 100)}`}
          icon={<Sparkles className="size-5 text-violet-500" />}
        />
        <KpiCard
          label="Cible FIRE"
          value={
            deterministic.fireDate?.fireReached
              ? `Atteint dans ${deterministic.fireDate.fireYears} ans (${deterministic.fireDate.fireYearCalendar})`
              : 'Non atteinte sur 20 ans'
          }
          sub={`Cible de capital requise : ${formatEuros(base.fireAnnualExpenses * fireMultiple * 100)}`}
          icon={
            <Flame
              className={`size-5 ${
                deterministic.fireDate?.fireReached
                  ? 'text-amber-600 animate-pulse'
                  : 'text-slate-400'
              }`}
            />
          }
        />
      </section>

      {/* Line Chart */}
      <div className="rounded-lg border border-slate-200 bg-white p-5 lg:p-6 shadow-sm">
        <div className="mb-4">
          <h3 className="text-base font-semibold text-slate-950">
            Trajectoire patrimoniale déterministe
          </h3>
          <p className="text-sm text-slate-500">
            Calcul basé sur l’évolution géométrique des classes d’actifs hors aléas de marché.
          </p>
        </div>
        <ChartFrame className="h-[400px] w-full">
          {isMounted ? (
            <StableResponsiveContainer>
              <LineChart
                data={deterministic.series}
                margin={{ top: 10, right: 10, left: -10, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                <XAxis
                  dataKey="date"
                  tickLine={false}
                  axisLine={false}
                  stroke="#64748b"
                  className="text-xs"
                />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  stroke="#64748b"
                  className="text-xs"
                  tickFormatter={(val) => `${Math.round(val / 1000)}k€`}
                />
                <Tooltip
                  formatter={(value) => [`${Math.round(Number(value)).toLocaleString()} €`]}
                  contentStyle={{
                    backgroundColor: '#fff',
                    border: '1px solid #e2e8f0',
                    borderRadius: '8px',
                  }}
                />
                <Legend className="text-xs" />
                <Line
                  type="monotone"
                  name="Patrimoine net (actifs - dettes)"
                  dataKey="netWorth"
                  stroke="#0f172a"
                  strokeWidth={3}
                  dot={false}
                />
                <Line
                  type="monotone"
                  name="Actifs bruts"
                  dataKey="assets"
                  stroke="#10b981"
                  strokeWidth={1.5}
                  strokeDasharray="5 5"
                  dot={false}
                />
                <Line
                  type="monotone"
                  name="Crédit immobilier restant"
                  dataKey="debt"
                  stroke="#f43f5e"
                  strokeWidth={1.5}
                  dot={false}
                />
              </LineChart>
            </StableResponsiveContainer>
          ) : (
            <div className="flex h-full items-center justify-center text-sm text-slate-400">
              Graphique en chargement...
            </div>
          )}
        </ChartFrame>
      </div>
    </div>
  );
}
