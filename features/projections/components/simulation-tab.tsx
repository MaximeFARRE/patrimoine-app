import React from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from 'recharts';
import { Sparkles, CheckCircle2, ShieldAlert, ChevronRight } from 'lucide-react';
import { ChartFrame, StableResponsiveContainer } from '@/components/chart-frame';
import { formatEuros, formatPercent } from '../../../lib/domain/format';
import { KpiCard } from './kpi-card';
import type { MonteCarloResult } from '../../../lib/domain/projections';

export interface SimulationTabProps {
  monteCarlo: MonteCarloResult;
  overrideGoal: string;
  targetGoal: number;
  isMounted: boolean;
}

export function SimulationTab({
  monteCarlo,
  overrideGoal,
  targetGoal,
  isMounted,
}: SimulationTabProps) {
  return (
    <div className="space-y-6">
      {/* Monte Carlo Stats */}
      <section className="grid gap-4 md:grid-cols-4">
        <KpiCard
          label="Patrimoine médian final"
          value={formatEuros(monteCarlo.finalNetWorthMedian * 100)}
          sub="Scénario réaliste médian (P50)"
          icon={<Sparkles className="size-5 text-indigo-600" />}
        />
        <KpiCard
          label="Probabilité d'objectif"
          value={
            overrideGoal !== ''
              ? formatPercent(monteCarlo.successProbability)
              : 'Sélectionner cible'
          }
          sub={
            overrideGoal !== ''
              ? `Cible de ${formatEuros(targetGoal * 100)}`
              : 'Pour calculer le taux de succès'
          }
          icon={<CheckCircle2 className="size-5 text-emerald-600" />}
        />
        <KpiCard
          label="Value at Risk (95%)"
          value={formatEuros(monteCarlo.var95 * 100)}
          sub="Pire perte cumulée sous 20 ans"
          icon={<ShieldAlert className="size-5 text-rose-600" />}
        />
        <KpiCard
          label="Baisse maximale attendue"
          value={formatPercent(-monteCarlo.maxDrawdown)}
          sub="Drawdown max sur le percentile P10"
          icon={<ShieldAlert className="size-5 text-amber-600" />}
        />
      </section>

      {/* MC Chart */}
      <div className="rounded-lg border border-slate-200 bg-white p-5 lg:p-6 shadow-sm">
        <div className="mb-4">
          <h3 className="text-base font-semibold text-slate-950">
            Simulation stochastique Monte Carlo (500 chemins)
          </h3>
          <p className="text-sm text-slate-500">
            Visualisation des risques de volatilité. P90 (Optimiste 90%), Médiane (Réaliste 50%),
            P10 (Pessimiste 10%). Montants exprimés en euros constants d’aujourd’hui.
          </p>
        </div>
        <ChartFrame className="h-[400px] w-full">
          {isMounted ? (
            <StableResponsiveContainer>
              <LineChart
                data={monteCarlo.series}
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
                  name="Percentile supérieur (P90)"
                  dataKey="p90"
                  stroke="#8b5cf6"
                  strokeWidth={1}
                  strokeDasharray="4 4"
                  dot={false}
                />
                <Line
                  type="monotone"
                  name="Patrimoine médian (P50)"
                  dataKey="median"
                  stroke="#4f46e5"
                  strokeWidth={3}
                  dot={false}
                />
                <Line
                  type="monotone"
                  name="Percentile inférieur (P10)"
                  dataKey="p10"
                  stroke="#f43f5e"
                  strokeWidth={1.5}
                  strokeDasharray="3 3"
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

      {/* Diagnostics alerts */}
      <div className="rounded-lg border border-slate-200 bg-white p-5">
        <h3 className="font-semibold text-slate-900 mb-3">Diagnostics & analyses du moteur</h3>
        <div className="space-y-2">
          {monteCarlo.diagnostics.map((diag, idx) => (
            <div
              key={idx}
              className="flex items-center gap-2 rounded-md bg-slate-50 border border-slate-100 px-3 py-2 text-sm text-slate-700"
            >
              <ChevronRight className="size-4 text-slate-400 shrink-0" />
              <span>{diag}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
