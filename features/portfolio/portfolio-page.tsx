'use client';

import React, { useState, useEffect, useTransition } from 'react';
import {
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import {
  TrendingUp,
  TrendingDown,
  Landmark,
  Plus,
  Pencil,
  Trash2,
  DollarSign,
  Wallet,
  ArrowRightLeft,
  ShieldAlert,
  Sparkles,
  PieChartIcon,
  Percent,
  Activity,
  Calendar,
} from 'lucide-react';
import { ChartFrame, StableResponsiveContainer } from '@/components/chart-frame';
import { ConfirmDialog } from '@/components/dialog';
import { formatEuros, formatPercent, formatSignedEuros } from '../../lib/domain/format';
import type { DataQualitySummary } from '../../lib/domain/data-quality';
import { getAssetDisplayLabel } from '../../lib/domain/portfolio';
import {
  createAssetAction,
  createPortfolioTransactionAction,
  updatePortfolioTransactionAction,
  deletePortfolioTransactionAction,
  createPriceAction,
  createFxRateAction,
  updateAssetMarketDataAction,
} from './actions';
import { type PortfolioPageData } from './queries';

// Helper to format arbitrary currencies
function formatCurrency(cents: number, currency: string): string {
  return new Intl.NumberFormat('fr-FR', {
    style: 'currency',
    currency: currency,
    maximumFractionDigits: 2,
  }).format(cents / 100);
}

// Helper to format quantities of assets with reasonable decimals
function formatQuantity(qty: number, assetType: string): string {
  const isStockOrEtf = assetType === 'action' || assetType === 'etf';
  const maxDecimals = isStockOrEtf ? 4 : 6;
  return new Intl.NumberFormat('fr-FR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxDecimals,
  }).format(qty);
}

// Chart Colors
const COLORS = [
  '#0f172a',
  '#6366f1',
  '#10b981',
  '#f59e0b',
  '#ec4899',
  '#06b6d4',
  '#8b5cf6',
  '#ef4444',
];

export function PortfolioPage({
  dataQuality,
  initialData,
}: {
  dataQuality: DataQualitySummary;
  initialData: PortfolioPageData;
}) {
  const [activeTab, setActiveTab] = useState<'synthese' | 'positions' | 'operations' | 'devises'>(
    'synthese'
  );
  const [isMounted, setIsMounted] = useState(false);
  const [isPending, startTransition] = useTransition();

  // Alert state
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [transactionToDelete, setTransactionToDelete] = useState<{
    id: number;
    label: string;
  } | null>(null);
  const [transactionToEdit, setTransactionToEdit] = useState<
    PortfolioPageData['transactions'][number] | null
  >(null);

  // Sorting state for Positions
  const [sortField, setSortField] = useState<'valuation' | 'account' | 'asset' | 'quantity'>(
    'valuation'
  );
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');

  useEffect(() => {
    const handle = setTimeout(() => setIsMounted(true), 0);
    return () => clearTimeout(handle);
  }, []);

  const { summary, incomeSummary, assets, accounts, transactions, prices, fxRates, analytics } =
    initialData;

  const portfolioQualityIssues = dataQuality.issues.filter((issue) => issue.scope === 'portfolio');

  const handleSort = (field: 'valuation' | 'account' | 'asset' | 'quantity') => {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection(field === 'valuation' || field === 'quantity' ? 'desc' : 'asc');
    }
  };

  const sortedPositions = React.useMemo(() => {
    const activePos = summary.positions.filter((p) => p.quantity > 0);
    return [...activePos].sort((a, b) => {
      let valA: string | number = 0;
      let valB: string | number = 0;

      if (sortField === 'valuation') {
        valA = a.totalValuationTargetCents ?? 0;
        valB = b.totalValuationTargetCents ?? 0;
      } else if (sortField === 'account') {
        valA = a.accountName ?? '';
        valB = b.accountName ?? '';
      } else if (sortField === 'asset') {
        valA = a.symbol ?? '';
        valB = b.symbol ?? '';
      } else if (sortField === 'quantity') {
        valA = a.quantity ?? 0;
        valB = b.quantity ?? 0;
      }

      if (typeof valA === 'string' && typeof valB === 'string') {
        return sortDirection === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA);
      } else {
        return sortDirection === 'asc' ? (valA > valB ? 1 : -1) : valB > valA ? 1 : -1;
      }
    });
  }, [summary.positions, sortField, sortDirection]);

  // Handle server actions with transitions
  const handleFormSubmit = (action: (formData: FormData) => Promise<void>, successText: string) => {
    return async (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      setErrorMessage(null);
      setSuccessMessage(null);

      const formData = new FormData(e.currentTarget);
      const form = e.currentTarget;

      startTransition(async () => {
        try {
          await action(formData);
          setSuccessMessage(successText);
          form.reset();
        } catch (err) {
          setErrorMessage(err instanceof Error ? err.message : 'Une erreur est survenue.');
        }
      });
    };
  };

  const handleDeleteTransaction = async () => {
    if (!transactionToDelete) return;
    setErrorMessage(null);
    setSuccessMessage(null);

    startTransition(async () => {
      try {
        await deletePortfolioTransactionAction(transactionToDelete.id);
        setTransactionToDelete(null);
        setSuccessMessage('Opération supprimée avec succès.');
      } catch (err) {
        setErrorMessage(
          err instanceof Error ? err.message : "Impossible de supprimer l'opération."
        );
      }
    });
  };

  const handleEditTransactionSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    const formData = new FormData(e.currentTarget);

    startTransition(async () => {
      try {
        await updatePortfolioTransactionAction(formData);
        setTransactionToEdit(null);
        setSuccessMessage('Opération corrigée avec succès.');
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : "Impossible de corriger l'opération.");
      }
    });
  };

  // Convert chart data
  const chartDataByType = summary.allocationByType.map((item) => ({
    name: item.type.toUpperCase(),
    value: item.valueCents / 100,
    percentage: item.percentage,
  }));

  const chartDataByAsset = summary.allocationByAsset.map((item) => ({
    name: item.label,
    value: item.valueCents / 100,
    percentage: item.percentage,
  }));

  const formatAssetOptionLabel = (asset: { symbol: string; name: string; currency: string }) => {
    const label = getAssetDisplayLabel(asset);
    return `${label} (${asset.currency})`;
  };

  const formatPortfolioTransactionLabel = (tx: {
    label: string;
    assetSymbol: string;
    assetName: string;
  }) => {
    const displayLabel = getAssetDisplayLabel({
      symbol: tx.assetSymbol,
      name: tx.assetName,
    });

    return tx.assetSymbol === displayLabel
      ? tx.label
      : tx.label.split(tx.assetSymbol).join(displayLabel);
  };

  return (
    <div className="px-5 py-5 lg:px-8 lg:py-7">
      {/* Header */}
      <header className="mb-7 flex flex-col gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-sm font-medium text-slate-500">Valorisation &amp; Allocation</p>
          <h2 className="mt-1 text-3xl font-semibold tracking-normal text-slate-950">
            Portefeuille Bourse
          </h2>
        </div>

        {portfolioQualityIssues.length > 0 && (
          <div className="flex items-center gap-2 rounded-lg bg-amber-50 border border-amber-200 px-3 py-1.5 text-xs text-amber-800">
            <ShieldAlert className="size-4 shrink-0" />
            <span>{portfolioQualityIssues.length} alerte(s) de qualité des données</span>
          </div>
        )}
      </header>

      {/* Success/Error Alerts */}
      {successMessage && (
        <div className="mb-4 rounded-lg bg-emerald-50 border border-emerald-200 p-3 text-sm text-emerald-800">
          {successMessage}
        </div>
      )}
      {errorMessage && (
        <div className="mb-4 rounded-lg bg-rose-50 border border-rose-200 p-3 text-sm text-rose-800">
          {errorMessage}
        </div>
      )}
      {portfolioQualityIssues.length > 0 && (
        <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
          <p className="font-semibold">Données marché à vérifier</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {portfolioQualityIssues.map((issue) => (
              <span className="rounded-md bg-white/70 px-2 py-1 text-xs font-medium" key={issue.id}>
                {issue.title}: {issue.count}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="mb-6 border-b border-slate-200">
        <nav className="flex space-x-6 text-sm font-medium">
          <button
            onClick={() => setActiveTab('synthese')}
            className={`border-b-2 pb-3 px-1 transition ${
              activeTab === 'synthese'
                ? 'border-slate-900 text-slate-950 font-bold'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            Synthèse
          </button>
          <button
            onClick={() => setActiveTab('positions')}
            className={`border-b-2 pb-3 px-1 transition ${
              activeTab === 'positions'
                ? 'border-slate-900 text-slate-950 font-bold'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            Positions ({summary.positions.filter((p) => p.quantity > 0).length})
          </button>
          <button
            onClick={() => setActiveTab('operations')}
            className={`border-b-2 pb-3 px-1 transition ${
              activeTab === 'operations'
                ? 'border-slate-900 text-slate-950 font-bold'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            Opérations &amp; Actifs
          </button>
          <button
            onClick={() => setActiveTab('devises')}
            className={`border-b-2 pb-3 px-1 transition ${
              activeTab === 'devises'
                ? 'border-slate-900 text-slate-950 font-bold'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            Cours &amp; Devises
          </button>
        </nav>
      </div>

      {/* Tab 1: SYNTHESE */}
      {activeTab === 'synthese' && (
        <div className="space-y-6">
          {/* KPI Cards */}
          <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:shadow-md">
              <div className="flex items-center justify-between text-slate-500">
                <span className="text-sm font-medium">Valeur actuelle</span>
                <Landmark className="size-4" />
              </div>
              <div className="mt-2 text-2xl font-bold text-slate-950">
                {formatEuros(summary.totalValuationCents)}
              </div>
              <div className="mt-1 text-xs text-slate-500">
                Performance globale :{' '}
                <span
                  className={
                    summary.totalGainCents >= 0
                      ? 'text-emerald-600 font-semibold'
                      : 'text-rose-600 font-semibold'
                  }
                >
                  {summary.totalGainPercent >= 0 ? '+' : ''}
                  {formatPercent(summary.totalGainPercent)}
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:shadow-md">
              <div className="flex items-center justify-between text-slate-500">
                <span className="text-sm font-medium">Capital Investi</span>
                <Wallet className="size-4" />
              </div>
              <div className="mt-2 text-2xl font-bold text-slate-950">
                {formatEuros(summary.totalCostCents)}
              </div>
              <div className="mt-1 text-xs text-slate-500">
                Total des versements nets d&apos;achats
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:shadow-md">
              <div className="flex items-center justify-between text-slate-500">
                <span className="text-sm font-medium">Plus-value Latente</span>
                {summary.totalGainCents >= 0 ? (
                  <TrendingUp className="size-4 text-emerald-600" />
                ) : (
                  <TrendingDown className="size-4 text-rose-600" />
                )}
              </div>
              <div
                className={`mt-2 text-2xl font-bold ${
                  summary.totalGainCents >= 0 ? 'text-emerald-600' : 'text-rose-600'
                }`}
              >
                {formatSignedEuros(summary.totalGainCents)}
              </div>
              <div className="mt-1 flex flex-col text-[10px] text-slate-500">
                <span>
                  Effet Marché :{' '}
                  <span
                    className={summary.marketGainCents >= 0 ? 'text-emerald-600' : 'text-rose-600'}
                  >
                    {formatSignedEuros(summary.marketGainCents)}
                  </span>
                </span>
                <span>
                  Effet Change :{' '}
                  <span className={summary.fxGainCents >= 0 ? 'text-emerald-600' : 'text-rose-600'}>
                    {formatSignedEuros(summary.fxGainCents)}
                  </span>
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:shadow-md">
              <div className="flex items-center justify-between text-slate-500">
                <span className="text-sm font-medium">Dividendes reçus</span>
                <Sparkles className="size-4 text-amber-500" />
              </div>
              <div className="mt-2 text-2xl font-bold text-slate-950">
                {formatEuros(incomeSummary.dividendsCents)}
              </div>
              <div className="mt-1 text-xs text-slate-500">Revenus des actions, ETF et titres</div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:shadow-md">
              <div className="flex items-center justify-between text-slate-500">
                <span className="text-sm font-medium">Intérêts espèces</span>
                <DollarSign className="size-4 text-emerald-600" />
              </div>
              <div className="mt-2 text-2xl font-bold text-slate-950">
                {formatEuros(incomeSummary.interestCents)}
              </div>
              <div className="mt-1 text-xs text-slate-500">Revenus des liquidités rémunérées</div>
            </div>
          </section>

          {/* Allocation Charts */}
          <div className="grid gap-6 md:grid-cols-2">
            {/* Allocation par Type */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h3 className="mb-4 text-base font-semibold text-slate-950 flex items-center gap-2">
                <PieChartIcon className="size-4" />
                Allocation par Classe d&apos;Actifs
              </h3>
              <ChartFrame className="h-[250px] w-full">
                {isMounted && chartDataByType.length > 0 ? (
                  <StableResponsiveContainer>
                    <PieChart>
                      <Pie
                        data={chartDataByType}
                        cx="50%"
                        cy="50%"
                        innerRadius={60}
                        outerRadius={80}
                        paddingAngle={5}
                        dataKey="value"
                      >
                        {chartDataByType.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(value) =>
                          typeof value === 'number' ? formatEuros(value * 100) : String(value)
                        }
                      />
                      <Legend />
                    </PieChart>
                  </StableResponsiveContainer>
                ) : (
                  <div className="flex h-full items-center justify-center text-sm text-slate-400">
                    Aucun actif disponible ou graphique en chargement
                  </div>
                )}
              </ChartFrame>
            </div>

            {/* Allocation par Position */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h3 className="mb-4 text-base font-semibold text-slate-950 flex items-center gap-2">
                <Percent className="size-4" />
                Allocation par Position (Top Lignes)
              </h3>
              <ChartFrame className="h-[250px] w-full">
                {isMounted && chartDataByAsset.length > 0 ? (
                  <StableResponsiveContainer>
                    <BarChart data={chartDataByAsset} layout="vertical">
                      <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                      <XAxis type="number" tickFormatter={(v) => `${v} €`} />
                      <YAxis dataKey="name" type="category" width={60} />
                      <Tooltip
                        formatter={(value) =>
                          typeof value === 'number' ? formatEuros(value * 100) : String(value)
                        }
                      />
                      <Bar dataKey="value" fill="#6366f1" radius={[0, 4, 4, 0]}>
                        {chartDataByAsset.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={COLORS[(index + 1) % COLORS.length]} />
                        ))}
                      </Bar>
                    </BarChart>
                  </StableResponsiveContainer>
                ) : (
                  <div className="flex h-full items-center justify-center text-sm text-slate-400">
                    Aucune position ouverte
                  </div>
                )}
              </ChartFrame>
            </div>
          </div>

          {/* Section: Analyses de Performance */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="mb-4 text-base font-semibold text-slate-950 flex items-center gap-2">
              <Activity className="size-4" />
              Analyses de Performance
            </h3>

            {!analytics.hasHistory ? (
              <div className="flex flex-col items-center justify-center py-8 text-center text-sm text-slate-400">
                <Calendar className="mb-2 size-8 text-slate-300" />
                <p>Historique insuffisant pour calculer les analyses de performance.</p>
                <p className="text-xs text-slate-400 mt-1">
                  Enregistrez des transactions d&apos;achat et des prix d&apos;actifs pour alimenter
                  l&apos;historique.
                </p>
              </div>
            ) : (
              <div className="space-y-6">
                {/* Analytics Metrics Grid */}
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                  {/* Metric 1: Rendement Origine */}
                  <div className="rounded-lg border border-slate-100 bg-slate-50/50 p-4">
                    <span className="text-xs font-medium text-slate-400">
                      Performance Inception
                    </span>
                    <div className="mt-1 flex items-baseline gap-2">
                      <span
                        className={`text-lg font-bold ${
                          analytics.perfFromOrigin !== null
                            ? analytics.perfFromOrigin >= 0
                              ? 'text-emerald-600'
                              : 'text-rose-600'
                            : 'text-slate-400'
                        }`}
                      >
                        {analytics.perfFromOrigin !== null
                          ? `${analytics.perfFromOrigin >= 0 ? '+' : ''}${formatPercent(analytics.perfFromOrigin)}`
                          : '—'}
                      </span>
                    </div>
                    {analytics.benchmarkSymbol && (
                      <span className="text-[10px] text-slate-500 block mt-0.5">
                        Benchmark ({analytics.benchmarkSymbol}) :{' '}
                        <span
                          className={
                            analytics.benchmarkPerfFromOrigin !== null &&
                            analytics.benchmarkPerfFromOrigin >= 0
                              ? 'text-emerald-600 font-medium'
                              : 'text-rose-600 font-medium'
                          }
                        >
                          {analytics.benchmarkPerfFromOrigin !== null
                            ? `${analytics.benchmarkPerfFromOrigin >= 0 ? '+' : ''}${formatPercent(analytics.benchmarkPerfFromOrigin)}`
                            : '—'}
                        </span>
                      </span>
                    )}
                  </div>

                  {/* Metric 2: Rendement 12m */}
                  <div className="rounded-lg border border-slate-100 bg-slate-50/50 p-4">
                    <span className="text-xs font-medium text-slate-400">Performance 12 mois</span>
                    <div className="mt-1 flex items-baseline gap-2">
                      <span
                        className={`text-lg font-bold ${
                          analytics.perf12Months !== null
                            ? analytics.perf12Months >= 0
                              ? 'text-emerald-600'
                              : 'text-rose-600'
                            : 'text-slate-400'
                        }`}
                      >
                        {analytics.perf12Months !== null
                          ? `${analytics.perf12Months >= 0 ? '+' : ''}${formatPercent(analytics.perf12Months)}`
                          : '—'}
                      </span>
                    </div>
                    {analytics.benchmarkSymbol && (
                      <span className="text-[10px] text-slate-500 block mt-0.5">
                        Benchmark :{' '}
                        <span
                          className={
                            analytics.benchmarkPerf12Months !== null &&
                            analytics.benchmarkPerf12Months >= 0
                              ? 'text-emerald-600 font-medium'
                              : 'text-rose-600 font-medium'
                          }
                        >
                          {analytics.benchmarkPerf12Months !== null
                            ? `${analytics.benchmarkPerf12Months >= 0 ? '+' : ''}${formatPercent(analytics.benchmarkPerf12Months)}`
                            : '—'}
                        </span>
                      </span>
                    )}
                  </div>

                  {/* Metric 3: Volatilité */}
                  <div className="rounded-lg border border-slate-100 bg-slate-50/50 p-4">
                    <span className="text-xs font-medium text-slate-400">
                      Volatilité Annualisée
                    </span>
                    <div className="mt-1 flex items-baseline gap-2">
                      <span className="text-lg font-bold text-slate-900">
                        {analytics.annualizedVolatility !== null
                          ? formatPercent(analytics.annualizedVolatility)
                          : '—'}
                      </span>
                    </div>
                    <span className="text-[10px] text-slate-500 block mt-0.5">
                      Fluctuation des rendements
                    </span>
                  </div>

                  {/* Metric 4: Max Drawdown */}
                  <div className="rounded-lg border border-slate-100 bg-slate-50/50 p-4">
                    <span className="text-xs font-medium text-slate-400">
                      Baisse Max (Drawdown)
                    </span>
                    <div className="mt-1 flex items-baseline gap-2">
                      <span className="text-lg font-bold text-rose-600">
                        {analytics.maxDrawdown !== null
                          ? `-${formatPercent(analytics.maxDrawdown)}`
                          : '—'}
                      </span>
                    </div>
                    <span className="text-[10px] text-slate-500 block mt-0.5">
                      Perte crête-à-creux maximale
                    </span>
                  </div>

                  {/* Metric 5: Sharpe Ratio */}
                  <div className="rounded-lg border border-slate-100 bg-slate-50/50 p-4">
                    <span className="text-xs font-medium text-slate-400">Ratio de Sharpe</span>
                    <div className="mt-1 flex items-baseline gap-2">
                      <span className="text-lg font-bold text-slate-900">
                        {analytics.sharpeRatio !== null ? analytics.sharpeRatio.toFixed(2) : '—'}
                      </span>
                    </div>
                    <span className="text-[10px] text-slate-500 block mt-0.5">
                      Rendement/Risque (Rf: 2%)
                    </span>
                  </div>
                </div>

                {/* Performance index chart */}
                <div className="mt-6 border-t border-slate-100 pt-6">
                  <h4 className="mb-4 text-sm font-semibold text-slate-900">
                    Évolution de l&apos;indice de performance (Base 100)
                  </h4>
                  <ChartFrame className="h-[300px] w-full">
                    {isMounted && analytics.monthlyValuations.length > 0 ? (
                      <StableResponsiveContainer>
                        <LineChart
                          data={analytics.monthlyValuations
                            .filter((v) => v.portfolioIndex !== null)
                            .map((v) => {
                              // Helper to format date
                              const parts = v.date.split('-');
                              let formattedDate = v.date;
                              if (parts.length >= 2) {
                                const year = parts[0].slice(-2);
                                const monthIdx = parseInt(parts[1], 10) - 1;
                                const months = [
                                  'Jan',
                                  'Fév',
                                  'Mar',
                                  'Avr',
                                  'Mai',
                                  'Juin',
                                  'Juil',
                                  'Aoû',
                                  'Sep',
                                  'Oct',
                                  'Nov',
                                  'Déc',
                                ];
                                formattedDate = `${months[monthIdx]} ${year}`;
                              }
                              return {
                                date: formattedDate,
                                Portefeuille: v.portfolioIndex
                                  ? Math.round(v.portfolioIndex * 100) / 100
                                  : 100,
                                Benchmark: v.benchmarkIndex
                                  ? Math.round(v.benchmarkIndex * 100) / 100
                                  : 100,
                              };
                            })}
                        >
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                          <XAxis dataKey="date" stroke="#94a3b8" fontSize={11} />
                          <YAxis stroke="#94a3b8" fontSize={11} domain={['auto', 'auto']} />
                          <Tooltip
                            contentStyle={{
                              backgroundColor: '#ffffff',
                              borderRadius: '8px',
                              border: '1px solid #e2e8f0',
                            }}
                            labelStyle={{ fontWeight: '600', color: '#0f172a' }}
                          />
                          <Legend />
                          <Line
                            type="monotone"
                            dataKey="Portefeuille"
                            stroke="#6366f1"
                            strokeWidth={2}
                            dot={{ r: 4, strokeWidth: 1 }}
                            activeDot={{ r: 6 }}
                          />
                          {analytics.benchmarkSymbol && (
                            <Line
                              type="monotone"
                              dataKey="Benchmark"
                              stroke="#94a3b8"
                              strokeWidth={2}
                              strokeDasharray="4 4"
                              dot={{ r: 3 }}
                            />
                          )}
                        </LineChart>
                      </StableResponsiveContainer>
                    ) : (
                      <div className="flex h-full items-center justify-center text-sm text-slate-400">
                        Chargement du graphique...
                      </div>
                    )}
                  </ChartFrame>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 2: POSITIONS */}
      {activeTab === 'positions' && (
        <div className="space-y-6">
          {/* Data Quality Warning Box */}
          {portfolioQualityIssues.length > 0 && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-4">
              <h4 className="flex items-center gap-2 text-sm font-semibold text-amber-900">
                <ShieldAlert className="size-5 text-amber-700" />
                Attention : Données marché à vérifier
              </h4>
              <ul className="mt-2 list-inside list-disc text-xs text-amber-800 space-y-1">
                {portfolioQualityIssues.map((issue) => (
                  <li key={issue.id}>{issue.description}</li>
                ))}
              </ul>
              <p className="mt-2 text-xs text-amber-700">
                Rendez-vous dans l&apos;onglet <strong>Cours &amp; Devises</strong> pour renseigner
                manuellement le dernier prix de ces actifs.
              </p>
            </div>
          )}

          {/* Positions Table */}
          <section className="rounded-lg border border-slate-200 bg-white overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                    <th
                      className="px-5 py-3 cursor-pointer select-none hover:bg-slate-100/80 transition"
                      onClick={() => handleSort('asset')}
                    >
                      <div className="flex items-center gap-1">
                        Actif {sortField === 'asset' && (sortDirection === 'asc' ? '▲' : '▼')}
                      </div>
                    </th>
                    <th
                      className="px-5 py-3 cursor-pointer select-none hover:bg-slate-100/80 transition"
                      onClick={() => handleSort('account')}
                    >
                      <div className="flex items-center gap-1">
                        Compte {sortField === 'account' && (sortDirection === 'asc' ? '▲' : '▼')}
                      </div>
                    </th>
                    <th className="px-5 py-3">Type</th>
                    <th
                      className="px-5 py-3 text-right cursor-pointer select-none hover:bg-slate-100/80 transition"
                      onClick={() => handleSort('quantity')}
                    >
                      <div className="flex items-center justify-end gap-1">
                        Quantité {sortField === 'quantity' && (sortDirection === 'asc' ? '▲' : '▼')}
                      </div>
                    </th>
                    <th className="px-5 py-3 text-right">PRU (Devise / EUR)</th>
                    <th className="px-5 py-3 text-right">Dernier cours</th>
                    <th
                      className="px-5 py-3 text-right cursor-pointer select-none hover:bg-slate-100/80 transition"
                      onClick={() => handleSort('valuation')}
                    >
                      <div className="flex items-center justify-end gap-1">
                        Valeur actuelle (EUR){' '}
                        {sortField === 'valuation' && (sortDirection === 'asc' ? '▲' : '▼')}
                      </div>
                    </th>
                    <th className="px-5 py-3 text-right">Plus-value latente (EUR)</th>
                    <th className="px-5 py-3 text-right">Effet change</th>
                    <th className="px-5 py-3 text-right">Dividendes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {sortedPositions.map((pos) => {
                    const isProfit =
                      pos.totalGainTargetCents !== null && pos.totalGainTargetCents >= 0;
                    return (
                      <tr
                        key={`${pos.assetId}-${pos.accountId}`}
                        className="hover:bg-slate-50 transition"
                      >
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-slate-900">
                              {getAssetDisplayLabel(pos)}
                            </span>
                            {!pos.isValuationCalculable && (
                              <span className="rounded bg-rose-50 border border-rose-200 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700 whitespace-nowrap">
                                Non calculable
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-slate-500">{pos.name}</div>
                        </td>
                        <td className="px-5 py-3.5 text-xs text-slate-600 font-medium whitespace-nowrap">
                          {pos.accountName || '—'}
                        </td>
                        <td className="px-5 py-3.5 text-xs font-medium text-slate-600 capitalize">
                          {pos.assetType.replace('_', ' ')}
                        </td>
                        <td className="px-5 py-3.5 text-right font-medium text-slate-700">
                          {formatQuantity(pos.quantity, pos.assetType)}
                        </td>
                        <td className="px-5 py-3.5 text-right text-slate-700">
                          <div>{formatCurrency(pos.pruNativeCents, pos.currency)}</div>
                          <div className="text-xs text-slate-400">
                            ({formatEuros(pos.pruTargetCents)})
                          </div>
                        </td>
                        <td className="px-5 py-3.5 text-right text-slate-700 font-medium">
                          {pos.isPriceMissing ? (
                            <span className="text-rose-600 text-xs font-semibold whitespace-nowrap">
                              Prix manquant
                            </span>
                          ) : (
                            <div className="inline-flex flex-col items-end">
                              <span>{formatCurrency(pos.latestPriceCents, pos.currency)}</span>
                              {pos.isPriceStale && (
                                <span className="text-[10px] font-semibold text-amber-700 bg-amber-50 border border-amber-100 rounded px-1 mt-0.5 whitespace-nowrap">
                                  ⚠️ Ancien
                                </span>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="px-5 py-3.5 text-right font-semibold text-slate-900">
                          {pos.totalValuationTargetCents !== null
                            ? formatEuros(pos.totalValuationTargetCents)
                            : '--'}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          {pos.totalGainTargetCents !== null && pos.totalGainPercent !== null ? (
                            <>
                              <span
                                className={`font-semibold ${
                                  isProfit ? 'text-emerald-600' : 'text-rose-600'
                                }`}
                              >
                                {formatSignedEuros(pos.totalGainTargetCents)}
                              </span>
                              <div
                                className={`text-xs ${
                                  isProfit ? 'text-emerald-600' : 'text-rose-600'
                                }`}
                              >
                                ({isProfit ? '+' : ''}
                                {formatPercent(pos.totalGainPercent)})
                              </div>
                            </>
                          ) : (
                            <span className="text-slate-400">--</span>
                          )}
                        </td>
                        <td
                          className={`px-5 py-3.5 text-right text-xs font-medium ${
                            pos.fxGainTargetCents !== null
                              ? pos.fxGainTargetCents >= 0
                                ? 'text-emerald-600'
                                : 'text-rose-600'
                              : 'text-slate-400'
                          }`}
                        >
                          {pos.fxGainTargetCents !== null
                            ? formatSignedEuros(pos.fxGainTargetCents)
                            : '--'}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          {pos.totalDividendsTargetCents > 0 ? (
                            <span className="font-semibold text-emerald-600">
                              {formatEuros(pos.totalDividendsTargetCents)}
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {sortedPositions.length === 0 && (
                    <tr>
                      <td colSpan={10} className="px-5 py-8 text-center text-slate-400 text-sm">
                        Aucune position ouverte actuellement. Enregistrez des achats dans
                        l&apos;onglet Opérations.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* Tab 3: OPERATIONS & ACTIFS */}
      {activeTab === 'operations' && (
        <div className="space-y-6">
          <div className="grid gap-6 md:grid-cols-2">
            {/* Formulaire Actif */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h3 className="mb-4 text-base font-semibold text-slate-950 flex items-center gap-2">
                <Plus className="size-4" />
                Créer un nouvel Actif
              </h3>
              <form
                onSubmit={handleFormSubmit(createAssetAction, 'Actif créé avec succès.')}
                className="space-y-3"
              >
                <div>
                  <label className="block text-xs font-semibold text-slate-500 uppercase">
                    Symbole (ex: AAPL, CW8)
                  </label>
                  <input
                    type="text"
                    name="symbol"
                    required
                    placeholder="CW8"
                    className="mt-1 h-9 w-full rounded-md border border-slate-200 px-3 text-sm focus:border-slate-950 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 uppercase">
                    Nom complet
                  </label>
                  <input
                    type="text"
                    name="name"
                    required
                    placeholder="Amundi MSCI World UCITS ETF"
                    className="mt-1 h-9 w-full rounded-md border border-slate-200 px-3 text-sm focus:border-slate-950 focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 uppercase">
                      Type d&apos;Actif
                    </label>
                    <select
                      name="assetType"
                      required
                      className="mt-1 h-9 w-full rounded-md border border-slate-200 px-3 text-sm focus:border-slate-950 focus:outline-none"
                    >
                      <option value="etf">ETF</option>
                      <option value="action">Action</option>
                      <option value="crypto">Crypto</option>
                      <option value="private_equity">Private Equity</option>
                      <option value="cash_equivalent">Monétaire / Cash Equivalent</option>
                      <option value="autre">Autre</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 uppercase">
                      Devise native
                    </label>
                    <select
                      name="currency"
                      required
                      className="mt-1 h-9 w-full rounded-md border border-slate-200 px-3 text-sm focus:border-slate-950 focus:outline-none"
                    >
                      <option value="EUR">EUR (€)</option>
                      <option value="USD">USD ($)</option>
                      <option value="GBP">GBP (£)</option>
                      <option value="CHF">CHF</option>
                    </select>
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={isPending}
                  className="w-full h-9 mt-2 rounded-md bg-slate-950 text-white font-medium text-sm transition hover:bg-slate-800 disabled:opacity-50"
                >
                  {isPending ? 'Création...' : "Ajouter l'actif"}
                </button>
              </form>
            </div>

            {/* Formulaire Opération */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h3 className="mb-4 text-base font-semibold text-slate-950 flex items-center gap-2">
                <ArrowRightLeft className="size-4" />
                Enregistrer une opération Bourse
              </h3>
              <form
                onSubmit={handleFormSubmit(
                  createPortfolioTransactionAction,
                  'Opération enregistrée avec succès.'
                )}
                className="space-y-3"
              >
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 uppercase">
                      Compte de Trésorerie
                    </label>
                    <select
                      name="accountId"
                      required
                      className="mt-1 h-9 w-full rounded-md border border-slate-200 px-3 text-sm focus:border-slate-950 focus:outline-none"
                    >
                      {accounts.map((ac) => (
                        <option key={ac.id} value={ac.id}>
                          {ac.name} ({ac.currency})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 uppercase">
                      Date d&apos;opération
                    </label>
                    <input
                      type="date"
                      name="bookedAt"
                      required
                      defaultValue={new Date().toISOString().split('T')[0]}
                      className="mt-1 h-9 w-full rounded-md border border-slate-200 px-3 text-sm focus:border-slate-950 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 uppercase">
                      Type d&apos;Opération
                    </label>
                    <select
                      name="transactionType"
                      required
                      className="mt-1 h-9 w-full rounded-md border border-slate-200 px-3 text-sm focus:border-slate-950 focus:outline-none"
                    >
                      <option value="ACHAT">ACHAT (Outflow)</option>
                      <option value="VENTE">VENTE (Inflow)</option>
                      <option value="DIVIDENDE">DIVIDENDE (Inflow)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 uppercase">
                      Actif financier
                    </label>
                    <select
                      name="assetId"
                      required
                      className="mt-1 h-9 w-full rounded-md border border-slate-200 px-3 text-sm focus:border-slate-950 focus:outline-none"
                    >
                      {assets.map((as) => (
                        <option key={as.id} value={as.id}>
                          {formatAssetOptionLabel(as)}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-500 uppercase">
                    Libellé
                  </label>
                  <input
                    type="text"
                    name="label"
                    required
                    placeholder="Achat CW8 - PEA Boursorama"
                    className="mt-1 h-9 w-full rounded-md border border-slate-200 px-3 text-sm focus:border-slate-950 focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 uppercase">
                      Quantité
                    </label>
                    <input
                      type="number"
                      step="any"
                      name="quantity"
                      placeholder="10"
                      className="mt-1 h-9 w-full rounded-md border border-slate-200 px-3 text-sm focus:border-slate-950 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 uppercase">
                      Prix Unit. (Native)
                    </label>
                    <input
                      type="number"
                      step="any"
                      name="unitPrice"
                      placeholder="45.50"
                      className="mt-1 h-9 w-full rounded-md border border-slate-200 px-3 text-sm focus:border-slate-950 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 uppercase">
                      Frais (Native)
                    </label>
                    <input
                      type="number"
                      step="any"
                      name="fees"
                      placeholder="1.99"
                      defaultValue="0"
                      className="mt-1 h-9 w-full rounded-md border border-slate-200 px-3 text-sm focus:border-slate-950 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-500 uppercase">
                    Impact Cash net du Compte (EUR)
                  </label>
                  <input
                    type="number"
                    step="any"
                    name="amount"
                    required
                    placeholder="456.99"
                    className="mt-1 h-9 w-full rounded-md border border-slate-200 px-3 text-sm focus:border-slate-950 focus:outline-none"
                  />
                  <p className="mt-1 text-[10px] text-slate-400">
                    Montant de trésorerie réel débité (ou crédité) en EUR de votre compte bancaire.
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={isPending}
                  className="w-full h-9 mt-2 rounded-md bg-slate-950 text-white font-medium text-sm transition hover:bg-slate-800 disabled:opacity-50"
                >
                  {isPending ? 'Enregistrement...' : "Valider l'opération"}
                </button>
              </form>
            </div>
          </div>

          {/* Historical Transactions */}
          <section className="rounded-lg border border-slate-200 bg-white overflow-hidden shadow-sm">
            <h3 className="bg-slate-50 px-5 py-3.5 text-sm font-semibold border-b border-slate-100 text-slate-950">
              Historique des Opérations
            </h3>
            {transactionToEdit && (
              <form
                key={transactionToEdit.id}
                onSubmit={handleEditTransactionSubmit}
                className="border-b border-slate-100 bg-white p-5"
              >
                <input type="hidden" name="transactionId" value={transactionToEdit.id} />
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <h4 className="flex items-center gap-2 text-sm font-semibold text-slate-950">
                    <Pencil className="size-4" />
                    Corriger l&apos;opération
                  </h4>
                  <button
                    type="button"
                    onClick={() => setTransactionToEdit(null)}
                    className="h-8 rounded-md border border-slate-200 px-3 text-xs font-medium text-slate-600 transition hover:bg-slate-50"
                  >
                    Annuler
                  </button>
                </div>
                <div className="grid gap-3 md:grid-cols-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 uppercase">
                      Compte
                    </label>
                    <select
                      name="accountId"
                      required
                      defaultValue={transactionToEdit.accountId}
                      className="mt-1 h-9 w-full rounded-md border border-slate-200 px-3 text-sm focus:border-slate-950 focus:outline-none"
                    >
                      {accounts.map((ac) => (
                        <option key={ac.id} value={ac.id}>
                          {ac.name} ({ac.currency})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 uppercase">
                      Date
                    </label>
                    <input
                      type="date"
                      name="bookedAt"
                      required
                      defaultValue={transactionToEdit.bookedAt}
                      className="mt-1 h-9 w-full rounded-md border border-slate-200 px-3 text-sm focus:border-slate-950 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 uppercase">
                      Type
                    </label>
                    <select
                      name="transactionType"
                      required
                      defaultValue={transactionToEdit.transactionType ?? ''}
                      className="mt-1 h-9 w-full rounded-md border border-slate-200 px-3 text-sm focus:border-slate-950 focus:outline-none"
                    >
                      <option value="ACHAT">ACHAT</option>
                      <option value="VENTE">VENTE</option>
                      <option value="DIVIDENDE">DIVIDENDE</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 uppercase">
                      Actif
                    </label>
                    <select
                      name="assetId"
                      required
                      defaultValue={transactionToEdit.assetId ?? ''}
                      className="mt-1 h-9 w-full rounded-md border border-slate-200 px-3 text-sm focus:border-slate-950 focus:outline-none"
                    >
                      {assets.map((as) => (
                        <option key={as.id} value={as.id}>
                          {formatAssetOptionLabel(as)}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="mt-3 grid gap-3 md:grid-cols-5">
                  <div className="md:col-span-2">
                    <label className="block text-xs font-semibold text-slate-500 uppercase">
                      Libellé
                    </label>
                    <input
                      type="text"
                      name="label"
                      required
                      defaultValue={transactionToEdit.label}
                      className="mt-1 h-9 w-full rounded-md border border-slate-200 px-3 text-sm focus:border-slate-950 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 uppercase">
                      Quantité
                    </label>
                    <input
                      type="number"
                      step="any"
                      name="quantity"
                      defaultValue={transactionToEdit.quantity ?? ''}
                      className="mt-1 h-9 w-full rounded-md border border-slate-200 px-3 text-sm focus:border-slate-950 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 uppercase">
                      Prix Unit.
                    </label>
                    <input
                      type="number"
                      step="any"
                      name="unitPrice"
                      defaultValue={
                        transactionToEdit.unitPriceCents
                          ? transactionToEdit.unitPriceCents / 100
                          : ''
                      }
                      className="mt-1 h-9 w-full rounded-md border border-slate-200 px-3 text-sm focus:border-slate-950 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 uppercase">
                      Frais
                    </label>
                    <input
                      type="number"
                      step="any"
                      name="fees"
                      defaultValue={transactionToEdit.feesCents / 100}
                      className="mt-1 h-9 w-full rounded-md border border-slate-200 px-3 text-sm focus:border-slate-950 focus:outline-none"
                    />
                  </div>
                </div>
                <div className="mt-3 grid gap-3 md:grid-cols-[minmax(0,1fr)_auto] md:items-end">
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 uppercase">
                      Montant Cash (EUR)
                    </label>
                    <input
                      type="number"
                      step="any"
                      name="amount"
                      required
                      defaultValue={transactionToEdit.amountCents / 100}
                      className="mt-1 h-9 w-full rounded-md border border-slate-200 px-3 text-sm focus:border-slate-950 focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={isPending}
                    className="h-9 rounded-md bg-slate-950 px-4 text-sm font-medium text-white transition hover:bg-slate-800 disabled:opacity-50"
                  >
                    {isPending ? 'Correction...' : 'Enregistrer'}
                  </button>
                </div>
              </form>
            )}
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-xs font-semibold uppercase text-slate-500 bg-slate-50/50">
                    <th className="px-5 py-3">Date</th>
                    <th className="px-5 py-3">Opération / Libellé</th>
                    <th className="px-5 py-3">Compte</th>
                    <th className="px-5 py-3 text-right">Quantité</th>
                    <th className="px-5 py-3 text-right">Prix Unitaire</th>
                    <th className="px-5 py-3 text-right">Frais</th>
                    <th className="px-5 py-3 text-right">Montant Cash (EUR)</th>
                    <th className="px-5 py-3"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {transactions.map((tx) => (
                    <tr key={tx.id} className="hover:bg-slate-50 transition">
                      <td className="px-5 py-3 text-slate-600 whitespace-nowrap">{tx.bookedAt}</td>
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-2">
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                              tx.transactionType === 'ACHAT'
                                ? 'bg-rose-50 text-rose-700 border border-rose-100'
                                : tx.transactionType === 'VENTE'
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-100'
                                  : 'bg-amber-50 text-amber-700 border border-amber-100'
                            }`}
                          >
                            {tx.transactionType}
                          </span>
                          <span className="font-semibold text-slate-800">
                            {getAssetDisplayLabel({
                              symbol: tx.assetSymbol,
                              name: tx.assetName,
                            })}
                          </span>
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          {formatPortfolioTransactionLabel(tx)}
                        </div>
                      </td>
                      <td className="px-5 py-3 text-slate-600">{tx.accountName}</td>
                      <td className="px-5 py-3 text-right font-medium text-slate-700">
                        {tx.quantity || '—'}
                      </td>
                      <td className="px-5 py-3 text-right text-slate-600">
                        {tx.unitPriceCents ? formatCurrency(tx.unitPriceCents, 'EUR') : '—'}
                      </td>
                      <td className="px-5 py-3 text-right text-slate-500">
                        {tx.feesCents > 0 ? formatCurrency(tx.feesCents, 'EUR') : '—'}
                      </td>
                      <td className="px-5 py-3 text-right font-semibold text-slate-900">
                        {tx.direction === 'outflow' ? '-' : '+'}
                        {formatEuros(tx.amountCents)}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <div className="flex justify-end gap-1">
                          <button
                            onClick={() => setTransactionToEdit(tx)}
                            className="text-slate-400 hover:text-slate-900 transition p-1"
                            type="button"
                            title="Corriger"
                          >
                            <Pencil className="size-4" />
                          </button>
                          <button
                            onClick={() => setTransactionToDelete({ id: tx.id, label: tx.label })}
                            className="text-slate-400 hover:text-rose-600 transition p-1"
                            type="button"
                            title="Supprimer"
                          >
                            <Trash2 className="size-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {transactions.length === 0 && (
                    <tr>
                      <td colSpan={8} className="px-5 py-8 text-center text-slate-400">
                        Aucune opération bourse enregistrée.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      <ConfirmDialog
        confirmLabel="Supprimer"
        description={`Supprimer l'opération "${transactionToDelete?.label ?? ''}" ? Cette action est definitive.`}
        isOpen={transactionToDelete !== null}
        isPending={isPending}
        onClose={() => setTransactionToDelete(null)}
        onConfirm={handleDeleteTransaction}
        title="Supprimer l'opération"
        tone="danger"
      />

      {/* Tab 4: DEVISES & COURS */}
      {activeTab === 'devises' && (
        <div className="space-y-6">
          <div className="grid gap-6 md:grid-cols-2">
            {/* Formulaire Enregistrer un prix */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h3 className="mb-4 text-base font-semibold text-slate-950 flex items-center gap-2">
                <DollarSign className="size-4" />
                Mettre à jour un Cours de clôture
              </h3>
              <form
                onSubmit={handleFormSubmit(createPriceAction, 'Cours de clôture enregistré.')}
                className="space-y-3"
              >
                <div>
                  <label className="block text-xs font-semibold text-slate-500 uppercase">
                    Actif financier
                  </label>
                  <select
                    name="assetId"
                    required
                    className="mt-1 h-9 w-full rounded-md border border-slate-200 px-3 text-sm focus:border-slate-950 focus:outline-none"
                  >
                    {assets.map((as) => (
                      <option key={as.id} value={as.id}>
                        {formatAssetOptionLabel(as)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 uppercase">
                      Date du cours
                    </label>
                    <input
                      type="date"
                      name="date"
                      required
                      defaultValue={new Date().toISOString().split('T')[0]}
                      className="mt-1 h-9 w-full rounded-md border border-slate-200 px-3 text-sm focus:border-slate-950 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 uppercase">
                      Prix (Devise Native)
                    </label>
                    <input
                      type="number"
                      step="any"
                      name="price"
                      required
                      placeholder="150.25"
                      className="mt-1 h-9 w-full rounded-md border border-slate-200 px-3 text-sm focus:border-slate-950 focus:outline-none"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={isPending}
                  className="w-full h-9 mt-2 rounded-md bg-slate-950 text-white font-medium text-sm transition hover:bg-slate-800 disabled:opacity-50"
                >
                  {isPending ? 'Mise à jour...' : 'Renseigner le cours'}
                </button>
              </form>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h3 className="mb-4 text-base font-semibold text-slate-950 flex items-center gap-2">
                <Activity className="size-4" />
                Corriger le ticker Yahoo
              </h3>
              <form
                onSubmit={handleFormSubmit(
                  updateAssetMarketDataAction,
                  'Ticker de marché mis à jour.'
                )}
                className="space-y-3"
              >
                <div>
                  <label className="block text-xs font-semibold text-slate-500 uppercase">
                    Actif financier
                  </label>
                  <select
                    name="assetId"
                    required
                    className="mt-1 h-9 w-full rounded-md border border-slate-200 px-3 text-sm focus:border-slate-950 focus:outline-none"
                  >
                    {assets.map((as) => (
                      <option key={as.id} value={as.id}>
                        {formatAssetOptionLabel(as)}
                        {as.marketSymbol ? ` · ${as.marketSymbol}` : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 uppercase">
                    Ticker Yahoo
                  </label>
                  <input
                    type="text"
                    name="marketSymbol"
                    required
                    placeholder="Ex: GOOGL, 1211.HK, MC.PA"
                    className="mt-1 h-9 w-full rounded-md border border-slate-200 px-3 text-sm focus:border-slate-950 focus:outline-none"
                  />
                  <p className="mt-1 text-[10px] text-slate-400">
                    Utilisé par la synchronisation automatique des cours.
                  </p>
                </div>
                <button
                  type="submit"
                  disabled={isPending}
                  className="w-full h-9 mt-2 rounded-md bg-slate-950 text-white font-medium text-sm transition hover:bg-slate-800 disabled:opacity-50"
                >
                  {isPending ? 'Mise à jour...' : 'Enregistrer le ticker'}
                </button>
              </form>
            </div>

            {/* Formulaire Enregistrer un taux de change */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h3 className="mb-4 text-base font-semibold text-slate-950 flex items-center gap-2">
                <ArrowRightLeft className="size-4" />
                Mettre à jour un Taux de Change (FX)
              </h3>
              <form
                onSubmit={handleFormSubmit(createFxRateAction, 'Taux de change mis à jour.')}
                className="space-y-3"
              >
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 uppercase">
                      Devise Source
                    </label>
                    <input
                      type="text"
                      name="baseCcy"
                      required
                      placeholder="USD"
                      defaultValue="USD"
                      className="mt-1 h-9 w-full rounded-md border border-slate-200 px-3 text-sm focus:border-slate-950 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 uppercase">
                      Devise Cible (EUR)
                    </label>
                    <input
                      type="text"
                      name="quoteCcy"
                      required
                      placeholder="EUR"
                      defaultValue="EUR"
                      className="mt-1 h-9 w-full rounded-md border border-slate-200 px-3 text-sm focus:border-slate-950 focus:outline-none"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 uppercase">
                      Date d&apos;effet (As of)
                    </label>
                    <input
                      type="date"
                      name="asof"
                      required
                      defaultValue={new Date().toISOString().split('T')[0]}
                      className="mt-1 h-9 w-full rounded-md border border-slate-200 px-3 text-sm focus:border-slate-950 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 uppercase">
                      Taux (1 Source = X Cible)
                    </label>
                    <input
                      type="number"
                      step="any"
                      name="rate"
                      required
                      placeholder="0.925"
                      className="mt-1 h-9 w-full rounded-md border border-slate-200 px-3 text-sm focus:border-slate-950 focus:outline-none"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={isPending}
                  className="w-full h-9 mt-2 rounded-md bg-slate-950 text-white font-medium text-sm transition hover:bg-slate-800 disabled:opacity-50"
                >
                  {isPending ? 'Mise à jour...' : 'Renseigner la parité'}
                </button>
              </form>
            </div>
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            {/* Historique Prix */}
            <div className="rounded-lg border border-slate-200 bg-white shadow-sm overflow-hidden">
              <h4 className="bg-slate-50 border-b border-slate-100 px-4 py-3 text-xs font-semibold uppercase text-slate-500 flex items-center justify-between">
                <span>Derniers prix enregistrés</span>
                <span className="text-[10px] text-slate-400">Total : {prices.length}</span>
              </h4>
              <div className="max-h-[300px] overflow-y-auto divide-y divide-slate-100">
                {prices.slice(0, 50).map((price) => (
                  <div
                    key={price.id}
                    className="flex items-center justify-between px-4 py-2.5 text-sm hover:bg-slate-50 transition"
                  >
                    <div>
                      <span className="font-semibold text-slate-800">
                        {getAssetDisplayLabel({
                          symbol: price.assetSymbol,
                          name: price.assetName,
                        })}
                      </span>
                      <span className="text-slate-400 text-xs ml-2">({price.date})</span>
                    </div>
                    <div className="font-medium text-slate-900">
                      {formatCurrency(price.priceCents, price.currency)}
                    </div>
                  </div>
                ))}
                {prices.length === 0 && (
                  <div className="p-4 text-center text-slate-400 text-sm">
                    Aucun cours de clôture enregistré.
                  </div>
                )}
              </div>
            </div>

            {/* Historique FX Rates */}
            <div className="rounded-lg border border-slate-200 bg-white shadow-sm overflow-hidden">
              <h4 className="bg-slate-50 border-b border-slate-100 px-4 py-3 text-xs font-semibold uppercase text-slate-500 flex items-center justify-between">
                <span>Dernières parités de change</span>
                <span className="text-[10px] text-slate-400">Total : {fxRates.length}</span>
              </h4>
              <div className="max-h-[300px] overflow-y-auto divide-y divide-slate-100">
                {fxRates.slice(0, 50).map((fx) => (
                  <div
                    key={fx.id}
                    className="flex items-center justify-between px-4 py-2.5 text-sm hover:bg-slate-50 transition"
                  >
                    <div>
                      <span className="font-semibold text-slate-800">
                        {fx.baseCcy} / {fx.quoteCcy}
                      </span>
                      <span className="text-slate-400 text-xs ml-2">({fx.asof})</span>
                    </div>
                    <div className="font-medium text-slate-900">{fx.rate.toFixed(4)}</div>
                  </div>
                ))}
                {fxRates.length === 0 && (
                  <div className="p-4 text-center text-slate-400 text-sm">
                    Aucune parité de change enregistrée.
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
