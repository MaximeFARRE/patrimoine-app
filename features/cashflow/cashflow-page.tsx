'use client';

import { AlertTriangle, ArrowDownRight, ArrowUpRight, Landmark, Percent } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import React from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import { ChartFrame, StableResponsiveContainer } from '@/components/chart-frame';
import { formatEuros, formatPercent, formatSignedEuros } from '../../lib/domain/format';
import type { CategoryBreakdown } from '../../lib/domain/cashflow';
import type { DataQualitySummary } from '../../lib/domain/data-quality';
import { getCashflowData } from './queries';

type PageProps = {
  initialData: ReturnType<typeof getCashflowData>;
  dataQuality: DataQualitySummary;
};

export function CashflowPage({ dataQuality, initialData }: PageProps) {
  const searchParams = useSearchParams();
  const data = initialData;
  const monthsCount = data.monthsCount;

  const { averages12m, expensesBreakdown, incomesBreakdown, uncategorizedCount } = data;
  const cashflowIssues = dataQuality.issues.filter(
    (issue) => issue.scope === 'cashflow' || issue.scope === 'transactions'
  );

  const chartData = data.monthlySeries.map((m) => ({
    month: m.month,
    Revenus: m.incomeCents / 100,
    Dépenses: m.expensesCents / 100,
    Épargne: m.savingsCents / 100,
    "Taux d'épargne": Math.round(m.savingsRate * 100),
  }));

  return (
    <div className="px-5 py-5 lg:px-8 lg:py-7">
      <header className="mb-7 flex flex-col gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-sm font-medium text-slate-500">Suivi budgétaire</p>
          <h2 className="mt-1 text-3xl font-semibold tracking-normal text-slate-950">
            Flux de trésorerie
          </h2>
        </div>
        <div className="flex items-center gap-3">
          <label className="text-sm text-slate-500 font-medium">Historique :</label>
          <div className="inline-flex rounded-md shadow-sm">
            <a
              href={periodHref(searchParams, 12)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-l-md border ${
                monthsCount === 12
                  ? 'bg-slate-950 text-white border-slate-950'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              12 mois
            </a>
            <a
              href={periodHref(searchParams, 24)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-r-md border-y border-r ${
                monthsCount === 24
                  ? 'bg-slate-950 text-white border-slate-950'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              24 mois
            </a>
          </div>
        </div>
      </header>

      {/* KPI Cards */}
      <section
        className="grid gap-4 md:grid-cols-2 xl:grid-cols-4"
        aria-label="Indicateurs de cashflow"
      >
        <KpiCard
          label="Revenu mensuel moyen"
          value={formatEuros(averages12m.incomeCents)}
          sub="Hors virements internes"
          icon={<ArrowUpRight className="size-5 text-emerald-600" />}
        />
        <KpiCard
          label="Dépense mensuelle moyenne"
          value={formatEuros(averages12m.expensesCents)}
          sub="Hors épargne & crédits"
          icon={<ArrowDownRight className="size-5 text-slate-600" />}
        />
        <KpiCard
          label="Épargne mensuelle moyenne"
          value={formatSignedEuros(averages12m.savingsCents)}
          sub="Revenus - Dépenses"
          icon={<Landmark className="size-5 text-indigo-600" />}
        />
        <KpiCard
          label="Taux d'épargne moyen"
          value={formatPercent(averages12m.savingsRate)}
          sub={`Sur les ${monthsCount} derniers mois`}
          icon={<Percent className="size-5 text-violet-600" />}
        />
      </section>

      {/* Sankey Flow Section */}
      <section className="mt-8">
        <div className="rounded-lg border border-slate-200 bg-white p-5 lg:p-6">
          <div className="mb-4">
            <h3 className="text-lg font-semibold text-slate-950">
              Visualisation des flux (Sankey)
            </h3>
            <p className="text-sm text-slate-500">
              Circuit des flux financiers de la famille (Moyenne mensuelle active).
            </p>
          </div>
          <div className="overflow-x-auto">
            <div className="min-w-[760px] p-2">
              <SankeyDiagram
                incomes={incomesBreakdown}
                expenses={expensesBreakdown}
                savingsCents={averages12m.savingsCents}
                totalIncomeCents={averages12m.incomeCents}
              />
            </div>
          </div>
        </div>
      </section>

      {/* Charts Section */}
      <section className="mt-8 grid gap-6 xl:grid-cols-2">
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <h3 className="text-base font-semibold text-slate-950 mb-4">
            Évolution Entrées / Sorties / Épargne
          </h3>
          <ChartFrame className="h-80 w-full">
            <StableResponsiveContainer>
              <BarChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis
                  dataKey="month"
                  tickLine={false}
                  axisLine={false}
                  stroke="#64748b"
                  className="text-xs"
                />
                <YAxis tickLine={false} axisLine={false} stroke="#64748b" className="text-xs" />
                <Tooltip
                  formatter={(value) => [`${value} €`]}
                  contentStyle={{
                    backgroundColor: '#fff',
                    border: '1px solid #e2e8f0',
                    borderRadius: '8px',
                  }}
                />
                <Legend className="text-xs" />
                <Bar dataKey="Revenus" fill="#10b981" radius={[4, 4, 0, 0]} maxBarSize={30} />
                <Bar dataKey="Dépenses" fill="#475569" radius={[4, 4, 0, 0]} maxBarSize={30} />
                <Bar dataKey="Épargne" fill="#6366f1" radius={[4, 4, 0, 0]} maxBarSize={30} />
              </BarChart>
            </StableResponsiveContainer>
          </ChartFrame>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <h3 className="text-base font-semibold text-slate-950 mb-4">
            {"Tendance du Taux d'Épargne (%)"}
          </h3>
          <ChartFrame className="h-80 w-full">
            <StableResponsiveContainer>
              <AreaChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorRate" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.2} />
                    <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis
                  dataKey="month"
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
                  unit="%"
                />
                <Tooltip
                  formatter={(value) => [`${value} %`]}
                  contentStyle={{
                    backgroundColor: '#fff',
                    border: '1px solid #e2e8f0',
                    borderRadius: '8px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="Taux d'épargne"
                  stroke="#8b5cf6"
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#colorRate)"
                />
              </AreaChart>
            </StableResponsiveContainer>
          </ChartFrame>
        </div>
      </section>

      {/* Breakdowns and Quality */}
      <section className="mt-8 grid gap-6 lg:grid-cols-[1fr_400px]">
        {/* Expenses List */}
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <h3 className="text-lg font-semibold text-slate-950 mb-4">Ventilation des dépenses</h3>
          <div className="space-y-4">
            {expensesBreakdown.length === 0 ? (
              <p className="text-sm text-slate-500 py-4 text-center">
                Aucune dépense enregistrée sur cette période.
              </p>
            ) : (
              expensesBreakdown.map((item) => (
                <div key={item.name} className="flex flex-col gap-1">
                  <div className="flex justify-between text-sm">
                    <span className="font-medium text-slate-700">{item.name}</span>
                    <span className="text-slate-500 font-semibold">
                      {formatEuros(item.amountCents)} ({Math.round(item.percentage * 100)}%)
                    </span>
                  </div>
                  <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-slate-700 rounded-full"
                      style={{ width: `${item.percentage * 100}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Quality Alerts */}
        <div className="rounded-lg border border-slate-200 bg-white p-5 h-fit">
          <div className="flex items-center gap-2 mb-4">
            <AlertTriangle className="size-5 text-amber-500" />
            <h3 className="text-lg font-semibold text-slate-950">Qualité des catégories</h3>
          </div>
          <div className="space-y-3">
            <div className="rounded-md bg-slate-50 border border-slate-100 p-4">
              <p className="text-sm font-medium text-slate-700">Mouvements non classés</p>
              <div className="mt-2 flex items-baseline justify-between">
                <span className="text-2xl font-bold text-slate-900">{uncategorizedCount}</span>
                <span className="text-xs text-slate-500">Opérations nécessitant un libellé</span>
              </div>
              {uncategorizedCount > 0 && (
                <p className="mt-3 text-xs text-amber-700">
                  {
                    "⚠️ Pensez à éditer la catégorie de vos opérations dans l'onglet Transactions pour affiner vos graphiques."
                  }
                </p>
              )}
            </div>
            <div className="rounded-md bg-slate-50 border border-slate-100 p-4">
              <p className="text-sm font-medium text-slate-700">Diagnostics flux</p>
              <div className="mt-2 flex items-baseline justify-between">
                <span className="text-2xl font-bold text-slate-900">{cashflowIssues.length}</span>
                <span className="text-xs text-slate-500">Signalement(s) actifs</span>
              </div>
              {cashflowIssues.length > 0 && (
                <div className="mt-3 space-y-2">
                  {cashflowIssues.map((issue) => (
                    <p className="text-xs text-amber-700" key={issue.id}>
                      {issue.title}: {issue.count}
                    </p>
                  ))}
                </div>
              )}
            </div>
            <div className="text-xs text-slate-400 leading-relaxed">
              * Les virements internes (catégories <strong>Epargne</strong> et{' '}
              <strong>Flux financiers</strong>) sont automatiquement exclus des moyennes de revenus
              et de dépenses pour éviter tout doublon.
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

function periodHref(searchParams: URLSearchParams, monthsCount: 12 | 24): string {
  const params = new URLSearchParams(searchParams.toString());
  params.set('months', String(monthsCount));
  return `?${params.toString()}`;
}

function KpiCard({
  label,
  value,
  sub,
  icon,
}: {
  label: string;
  value: string;
  sub: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-5 flex justify-between items-start">
      <div className="space-y-1">
        <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">{label}</p>
        <p className="text-2xl font-bold text-slate-900 tracking-tight">{value}</p>
        <p className="text-xs text-slate-500 font-medium">{sub}</p>
      </div>
      <div className="bg-slate-50 p-2 rounded-lg border border-slate-100">{icon}</div>
    </div>
  );
}

type SankeyProps = {
  incomes: CategoryBreakdown[];
  expenses: CategoryBreakdown[];
  savingsCents: number;
  totalIncomeCents: number;
};

function SankeyDiagram({ incomes, expenses, savingsCents, totalIncomeCents }: SankeyProps) {
  const totalInflow = totalIncomeCents || 1;

  const leftNodes = incomes.map((inc) => ({
    name: inc.name,
    amount: inc.amountCents,
    share: inc.amountCents / totalInflow,
  }));

  const rightNodes: Array<{
    name: string;
    amount: number;
    share: number;
    type: 'expense' | 'savings';
  }> = expenses.map((exp) => ({
    name: exp.name,
    amount: exp.amountCents,
    share: exp.amountCents / totalInflow,
    type: 'expense' as const,
  }));

  if (savingsCents > 0) {
    rightNodes.unshift({
      name: 'Épargne',
      amount: savingsCents,
      share: savingsCents / totalInflow,
      type: 'savings' as const,
    });
  }

  const containerHeight = 220;
  const spacing = 12;

  const totalInflowNodesCount = leftNodes.length || 1;
  const totalOutflowNodesCount = rightNodes.length || 1;

  const totalLeftSpacing = (totalInflowNodesCount - 1) * spacing;
  const totalRightSpacing = (totalOutflowNodesCount - 1) * spacing;

  const leftAvailableHeight = containerHeight - totalLeftSpacing;
  const rightAvailableHeight = containerHeight - totalRightSpacing;

  const leftRenderNodes: Array<{
    name: string;
    amount: number;
    share: number;
    y: number;
    h: number;
  }> = [];
  let currentLeftY = 0;
  for (const n of leftNodes) {
    const height = Math.max(n.share * leftAvailableHeight, 14);
    leftRenderNodes.push({ ...n, y: currentLeftY, h: height });
    currentLeftY += height + spacing;
  }

  const rightRenderNodes: Array<{
    name: string;
    amount: number;
    share: number;
    type: 'expense' | 'savings';
    y: number;
    h: number;
  }> = [];
  let currentRightY = 0;
  for (const n of rightNodes) {
    const height = Math.max(n.share * rightAvailableHeight, 14);
    rightRenderNodes.push({ ...n, y: currentRightY, h: height });
    currentRightY += height + spacing;
  }

  const middleNode = {
    name: 'Total Entrées',
    amount: totalIncomeCents,
    y: (containerHeight - 50) / 2,
    h: 50,
  };

  return (
    <div className="relative w-full h-[240px] flex justify-between items-center text-xs">
      <svg
        className="absolute inset-0 w-full h-full pointer-events-none"
        style={{ minWidth: '760px' }}
      >
        <defs>
          <linearGradient id="income-grad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#34d399" stopOpacity="0.25" />
            <stop offset="100%" stopColor="#10b981" stopOpacity="0.1" />
          </linearGradient>
          <linearGradient id="expense-grad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#64748b" stopOpacity="0.1" />
            <stop offset="100%" stopColor="#475569" stopOpacity="0.25" />
          </linearGradient>
          <linearGradient id="savings-grad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#6366f1" stopOpacity="0.15" />
            <stop offset="100%" stopColor="#4f46e5" stopOpacity="0.3" />
          </linearGradient>
        </defs>

        {/* Draw paths: Left Nodes to Middle Node */}
        {leftRenderNodes.map((node, i) => {
          const startX = 135;
          const endX = 330;

          const d = `M ${startX} ${node.y} 
                     C ${(startX + endX) / 2} ${node.y}, ${(startX + endX) / 2} ${middleNode.y}, ${endX} ${middleNode.y}
                     L ${endX} ${middleNode.y + middleNode.h}
                     C ${(startX + endX) / 2} ${middleNode.y + middleNode.h}, ${(startX + endX) / 2} ${node.y + node.h}, ${startX} ${node.y + node.h} 
                     Z`;

          return <path key={`left-link-${i}`} d={d} fill="url(#income-grad)" />;
        })}

        {/* Draw paths: Middle Node to Right Nodes */}
        {rightRenderNodes.map((node, i) => {
          const startX = 470;
          const endX = 635;

          const d = `M ${startX} ${middleNode.y} 
                     C ${(startX + endX) / 2} ${middleNode.y}, ${(startX + endX) / 2} ${node.y}, ${endX} ${node.y}
                     L ${endX} ${node.y + node.h}
                     C ${(startX + endX) / 2} ${node.y + node.h}, ${(startX + endX) / 2} ${middleNode.y + middleNode.h}, ${startX} ${middleNode.y + middleNode.h} 
                     Z`;

          const grad = node.type === 'savings' ? 'url(#savings-grad)' : 'url(#expense-grad)';
          return <path key={`right-link-${i}`} d={d} fill={grad} />;
        })}
      </svg>

      {/* Column 1: Income Sources */}
      <div className="flex flex-col justify-between h-[220px] w-[135px] z-10">
        {leftRenderNodes.map((node) => (
          <div
            key={node.name}
            style={{ height: `${node.h}px` }}
            className="flex flex-col justify-center bg-emerald-50 border border-emerald-200 text-emerald-950 font-semibold px-2.5 rounded-md shadow-sm overflow-hidden"
          >
            <div className="truncate font-semibold">{node.name}</div>
            <div className="text-[10px] text-emerald-700 truncate">{formatEuros(node.amount)}</div>
          </div>
        ))}
      </div>

      {/* Column 2: Total node */}
      <div className="flex flex-col justify-center h-[220px] w-[140px] z-10">
        <div
          style={{ height: `${middleNode.h}px` }}
          className="flex flex-col justify-center bg-slate-900 border border-slate-950 text-white font-bold px-3 rounded-md shadow-md align-middle text-center"
        >
          <div className="font-bold">{middleNode.name}</div>
          <div className="text-[11px] text-slate-300">{formatEuros(middleNode.amount)}</div>
        </div>
      </div>

      {/* Column 3: Destination nodes */}
      <div className="flex flex-col justify-between h-[220px] w-[140px] z-10">
        {rightRenderNodes.map((node) => {
          const bgClass =
            node.type === 'savings'
              ? 'bg-indigo-50 border-indigo-200 text-indigo-950 font-semibold'
              : 'bg-slate-50 border-slate-200 text-slate-900';
          const textClass =
            node.type === 'savings' ? 'text-indigo-700 font-semibold' : 'text-slate-500';

          return (
            <div
              key={node.name}
              style={{ height: `${node.h}px` }}
              className={`flex flex-col justify-center border px-2.5 rounded-md shadow-sm overflow-hidden ${bgClass}`}
            >
              <div className="truncate font-semibold">{node.name}</div>
              <div className={`text-[10px] truncate ${textClass}`}>{formatEuros(node.amount)}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
