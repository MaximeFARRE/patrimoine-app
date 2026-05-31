import React from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from 'recharts';
import { ChartFrame, StableResponsiveContainer } from '@/components/chart-frame';
import { formatEuros, formatPercent, formatSignedEuros } from '../../../lib/domain/format';
import type { StressResult } from '../../../lib/domain/projections';

export interface StressTabProps {
  stressResults: StressResult[];
  selectedStressIndex: number;
  setSelectedStressIndex: (idx: number) => void;
  isMounted: boolean;
}

export function StressTab({
  stressResults,
  selectedStressIndex,
  setSelectedStressIndex,
  isMounted,
}: StressTabProps) {
  const activeStressResult = stressResults[selectedStressIndex];

  return (
    <div className="space-y-6">
      {/* Stress Scenario Selector */}
      <div className="flex flex-col gap-4 md:flex-row md:items-start">
        <div className="w-full md:w-80 rounded-lg border border-slate-200 bg-white divide-y divide-slate-100 shadow-sm shrink-0">
          <div className="px-4 py-3 bg-slate-50 rounded-t-lg">
            <h4 className="text-xs font-semibold uppercase text-slate-500 tracking-wider">
              Scénarios de stress
            </h4>
          </div>
          {stressResults.map((scRes, idx) => (
            <button
              key={scRes.scenarioName}
              onClick={() => setSelectedStressIndex(idx)}
              className={`w-full text-left px-4 py-3 text-xs transition block hover:bg-slate-50 ${
                selectedStressIndex === idx
                  ? 'bg-indigo-50/50 border-l-4 border-indigo-600 font-semibold text-indigo-950'
                  : 'text-slate-700'
              }`}
            >
              <div className="font-semibold text-slate-900">{scRes.scenarioName}</div>
              <div className="mt-1 text-slate-400 line-clamp-1">{scRes.scenarioDescription}</div>
            </button>
          ))}
        </div>

        {/* Stress Results View */}
        <div className="flex-1 space-y-6">
          {/* Stress Comparison Cards */}
          <section className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                Perte finale cumulée
              </p>
              <p className="mt-2 text-2xl font-bold text-rose-600">
                {formatSignedEuros(activeStressResult.deltaFinalNetWorth * 100)}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Soit {formatPercent(activeStressResult.deltaFinalPct / 100.0)} de patrimoine final
              </p>
            </div>

            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                Point bas en crise
              </p>
              <p className="mt-2 text-2xl font-bold text-slate-900">
                {formatEuros(activeStressResult.lowestNetWorth * 100)}
              </p>
              <p className="text-xs text-rose-600 mt-1">
                Baisse maximale : -{formatPercent(activeStressResult.maxDrawdownPct / 100.0)}
              </p>
            </div>

            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                Temps de récupération
              </p>
              <p className="mt-2 text-2xl font-bold text-indigo-700">
                {activeStressResult.monthsToRecoverPreShock
                  ? `${activeStressResult.monthsToRecoverPreShock} mois`
                  : 'Jamais'}
              </p>
              <p className="text-xs text-slate-500 mt-1">Pour retrouver le patrimoine initial</p>
            </div>
          </section>

          {/* Stress Chart */}
          <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-4">
              <h3 className="text-base font-semibold text-slate-950">
                Impact du scénario : {activeStressResult.scenarioName}
              </h3>
              <p className="text-sm text-slate-500">{activeStressResult.scenarioDescription}</p>
            </div>
            <ChartFrame className="h-[320px] w-full">
              {isMounted ? (
                <StableResponsiveContainer>
                  <LineChart
                    data={activeStressResult.series}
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
                      name="Trajectoire normale"
                      dataKey="baselineNetWorth"
                      stroke="#475569"
                      strokeWidth={2}
                      dot={false}
                    />
                    <Line
                      type="monotone"
                      name="Trajectoire avec crise"
                      dataKey="stressedNetWorth"
                      stroke="#dc2626"
                      strokeWidth={2.5}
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
      </div>
    </div>
  );
}
