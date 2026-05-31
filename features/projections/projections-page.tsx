'use client';

import React, { useState, useMemo, useTransition } from 'react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import {
  Flame,
  TrendingUp,
  ShieldAlert,
  Settings2,
  Trash2,
  Landmark,
  Calculator,
  CheckCircle2,
  ChevronRight,
  Sparkles,
} from 'lucide-react';
import { formatEuros, formatPercent, formatSignedEuros } from '../../lib/domain/format';
import { savePresetAction, saveCreditAction, deleteCreditAction } from './actions';
import {
  runDeterministicProjection,
  runMonteCarloSimulation,
  runStressProjection,
  STRESS_SCENARIOS,
  type ProjectionPreset,
  type ProjectionBase,
  type ProjectionConfig,
  type StressResult,
} from '../../lib/domain/projections';
import { buildAmortizationSchedule } from '../../lib/domain/credits';

type PageProps = {
  initialData: {
    personId: number;
    personName: string;
    base: ProjectionBase;
    presets: Record<string, ProjectionPreset>;
    credits: Array<{
      account_id: number;
      capital_cents: number;
      rate_annual: number;
      duration_months: number;
      date_start: string;
      insurance_monthly_cents: number;
      account_name: string;
    }>;
    activeMonth: string;
  };
  loanAccounts: Array<{ id: number; name: string }>;
};

export function ProjectionsPage({ initialData, loanAccounts }: PageProps) {
  const [activeTab, setActiveTab] = useState<'trajectory' | 'simulation' | 'stress' | 'parameters'>(
    'trajectory'
  );
  const [selectedPresetKey, setSelectedPresetKey] = useState<
    'pessimiste' | 'realiste' | 'optimiste'
  >('realiste');

  // Real-time overrides in the client state
  const [overrideSavings, setOverrideSavings] = useState<string>('');
  const [overrideGoal, setOverrideGoal] = useState<string>('');

  // Edit states for preset parameters
  const [presetsState, setPresetsState] = useState<Record<string, ProjectionPreset>>(
    initialData.presets
  );

  // Loading/Pending states for actions
  const [isPending, startTransition] = useTransition();
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);

  // Forms for adding/editing credit contract details
  const [selectedLoanAccountId, setSelectedLoanAccountId] = useState<number>(
    loanAccounts[0]?.id || 0
  );
  const [creditCapital, setCreditCapital] = useState<string>('');
  const [creditRate, setCreditRate] = useState<string>('');
  const [creditDuration, setCreditDuration] = useState<string>('');
  const [creditDateStart, setCreditDateStart] = useState<string>(
    new Date().toISOString().slice(0, 10)
  );
  const [creditInsurance, setCreditInsurance] = useState<string>('0');

  const activePreset = presetsState[selectedPresetKey];
  const base = initialData.base;
  const horizonYears = 20;

  // Resolve monthly contribution
  const defaultMonthlySavings = base.currentSavingsPerYear / 12.0;
  const contributionOverrideNum = overrideSavings !== '' ? parseFloat(overrideSavings) : null;
  const inputSavings =
    contributionOverrideNum !== null ? contributionOverrideNum : defaultMonthlySavings;
  const monthlyContribution = inputSavings * activePreset.savingsFactor;

  // Resolve target goal
  const goalOverrideNum = overrideGoal !== '' ? parseFloat(overrideGoal) : null;
  const targetGoal = goalOverrideNum !== null ? goalOverrideNum : 250000; // default target

  // Recalculate dynamic debt schedule
  const debtsSchedule = useMemo(() => {
    if (initialData.credits.length === 0) return null;
    const monthsCount = horizonYears * 12;
    const dates: string[] = [];
    const [yearStr, monthStr] = initialData.activeMonth.split('-');
    const year = parseInt(yearStr);
    const month = parseInt(monthStr) - 1;

    for (let i = 0; i <= monthsCount; i++) {
      const d = new Date(Date.UTC(year, month + i, 1));
      dates.push(d.toISOString().slice(0, 7));
    }

    const aggregated = dates.map((dateStr) => {
      const d = new Date(dateStr + '-01');
      return {
        dateEcheance: dateStr + '-01',
        mensualiteCents: 0,
        capitalAmortiCents: 0,
        interetsCents: 0,
        assuranceCents: 0,
        crdCents: 0,
        annee: d.getFullYear(),
        mois: d.getMonth() + 1,
      };
    });

    for (const cr of initialData.credits) {
      const schedule = buildAmortizationSchedule({
        capitalCents: cr.capital_cents,
        rateAnnual: cr.rate_annual,
        durationMonths: cr.duration_months,
        dateStart: cr.date_start,
        insuranceMonthlyCents: cr.insurance_monthly_cents,
      });

      for (let t = 0; t <= monthsCount; t++) {
        const crdRef = schedule.filter((row) => row.dateEcheance.slice(0, 7) <= dates[t]);
        let crd = 0;
        if (crdRef.length > 0) {
          crd = crdRef[crdRef.length - 1].crdCents;
        } else {
          crd = schedule[0].crdCents + schedule[0].capitalAmortiCents;
        }
        aggregated[t].crdCents += crd;
      }
    }

    return aggregated.map((row) => ({
      ...row,
      crdCents: row.crdCents / 100.0,
    }));
  }, [initialData.credits, horizonYears, initialData.activeMonth]);

  // Dynamic Browser recalculations (sub-15ms)
  const config = useMemo<ProjectionConfig>(() => {
    return {
      horizonYears,
      monthlyContribution,
      expectedReturns: {
        Liquidités: activePreset.returnLiquiditesPct / 100.0,
        Bourse: activePreset.returnBoursePct / 100.0,
        Immobilier: activePreset.returnImmobilierPct / 100.0,
        PE: activePreset.returnPePct / 100.0,
        Entreprises: activePreset.returnEntreprisesPct / 100.0,
        Crypto: activePreset.volCryptoPct > 0 ? 0.05 : 0.0,
      },
      expectedVolatilities: {
        Liquidités: activePreset.volLiquiditesPct / 100.0,
        Bourse: activePreset.volBoursePct / 100.0,
        Immobilier: activePreset.volImmobilierPct / 100.0,
        PE: activePreset.volPePct / 100.0,
        Entreprises: activePreset.volEntreprisesPct / 100.0,
        Crypto: activePreset.volCryptoPct / 100.0,
      },
      numSimulations: 500, // 500 for super snappy browser interactions
      inflationRate: activePreset.inflationPct / 100.0,
      fireMultiple: activePreset.fireMultiple,
      targetGoalAmount: targetGoal,
    };
  }, [activePreset, monthlyContribution, targetGoal]);

  const deterministic = useMemo(() => {
    return runDeterministicProjection(base, config, initialData.activeMonth, debtsSchedule);
  }, [base, config, initialData.activeMonth, debtsSchedule]);

  const monteCarlo = useMemo(() => {
    return runMonteCarloSimulation(base, config, initialData.activeMonth, debtsSchedule);
  }, [base, config, initialData.activeMonth, debtsSchedule]);

  const stressResults = useMemo<StressResult[]>(() => {
    return STRESS_SCENARIOS.map((sc) => {
      const stressSc = {
        name: sc.name,
        description: sc.description,
        assetsStress: {
          Liquidités: sc.assetsStress.Liquidités
            ? {
                immediateDropPct: sc.assetsStress.Liquidités.immediateDropPct,
                progressiveDropPct: sc.assetsStress.Liquidités.progressiveDropPct,
                recoveryMonths: 0,
              }
            : undefined,
          Bourse: sc.assetsStress.Bourse
            ? {
                immediateDropPct: sc.assetsStress.Bourse.immediateDropPct,
                progressiveDropPct: sc.assetsStress.Bourse.progressiveDropPct,
                recoveryMonths: 0,
              }
            : undefined,
          Immobilier: sc.assetsStress.Immobilier
            ? {
                immediateDropPct: sc.assetsStress.Immobilier.immediateDropPct,
                progressiveDropPct: sc.assetsStress.Immobilier.progressiveDropPct,
                recoveryMonths: 0,
              }
            : undefined,
          PE: sc.assetsStress.PE
            ? {
                immediateDropPct: sc.assetsStress.PE.immediateDropPct,
                progressiveDropPct: sc.assetsStress.PE.progressiveDropPct,
                recoveryMonths: 0,
              }
            : undefined,
          Entreprises: sc.assetsStress.Entreprises
            ? {
                immediateDropPct: sc.assetsStress.Entreprises.immediateDropPct,
                progressiveDropPct: sc.assetsStress.Entreprises.progressiveDropPct,
                recoveryMonths: 0,
              }
            : undefined,
          Crypto: sc.assetsStress.Crypto
            ? {
                immediateDropPct: sc.assetsStress.Crypto.immediateDropPct,
                progressiveDropPct: sc.assetsStress.Crypto.progressiveDropPct,
                recoveryMonths: 0,
              }
            : undefined,
        },
        incomeStress: sc.incomeStress,
        stressDurationMonths: sc.stressDurationMonths,
      };
      return runStressProjection(base, config, stressSc, initialData.activeMonth, debtsSchedule);
    });
  }, [base, config, initialData.activeMonth, debtsSchedule]);

  // Selected stress scenario for plotting
  const [selectedStressIndex, setSelectedStressIndex] = useState<number>(0);
  const activeStressResult = stressResults[selectedStressIndex];

  // Handler to update local state value for preset returns/volatilities
  const handleParamChange = (
    preset: string,
    field: keyof Omit<ProjectionPreset, 'preset'>,
    val: number
  ) => {
    setPresetsState((prev) => ({
      ...prev,
      [preset]: {
        ...prev[preset],
        [field]: val,
      },
    }));
  };

  const handleSavePreset = (presetKey: 'pessimiste' | 'realiste' | 'optimiste') => {
    setSaveSuccess(null);
    const p = presetsState[presetKey];
    startTransition(async () => {
      try {
        await savePresetAction({
          personId: initialData.personId,
          preset: presetKey,
          returnLiquiditesPct: p.returnLiquiditesPct,
          returnBoursePct: p.returnBoursePct,
          returnImmobilierPct: p.returnImmobilierPct,
          returnPePct: p.returnPePct,
          returnEntreprisesPct: p.returnEntreprisesPct,
          volLiquiditesPct: p.volLiquiditesPct,
          volBoursePct: p.volBoursePct,
          volImmobilierPct: p.volImmobilierPct,
          volPePct: p.volPePct,
          volEntreprisesPct: p.volEntreprisesPct,
          volCryptoPct: p.volCryptoPct,
          inflationPct: p.inflationPct,
          incomeGrowthPct: p.incomeGrowthPct,
          expenseGrowthPct: p.expenseGrowthPct,
          fireMultiple: p.fireMultiple,
          savingsFactor: p.savingsFactor,
        });
        setSaveSuccess(`Preset ${presetKey} sauvegardé avec succès !`);
      } catch (err) {
        const error = err as Error;
        alert(`Erreur de sauvegarde : ${error.message}`);
      }
    });
  };

  const handleSaveCredit = () => {
    if (!selectedLoanAccountId) return;
    startTransition(async () => {
      try {
        await saveCreditAction({
          personId: initialData.personId,
          accountId: selectedLoanAccountId,
          capitalCents: Math.round(parseFloat(creditCapital) * 100),
          rateAnnual: parseFloat(creditRate),
          durationMonths: parseInt(creditDuration),
          dateStart: creditDateStart,
          insuranceMonthlyCents: Math.round(parseFloat(creditInsurance) * 100),
        });
        setCreditCapital('');
        setCreditRate('');
        setCreditDuration('');
        setCreditInsurance('0');
        alert('Crédit sauvegardé !');
      } catch (err) {
        const error = err as Error;
        alert(`Erreur de sauvegarde crédit : ${error.message}`);
      }
    });
  };

  const handleDeleteCredit = (accountId: number) => {
    if (!confirm('Voulez-vous supprimer ce contrat de crédit ?')) return;
    startTransition(async () => {
      try {
        await deleteCreditAction(accountId);
        alert('Contrat de crédit supprimé.');
      } catch (err) {
        const error = err as Error;
        alert(`Erreur : ${error.message}`);
      }
    });
  };

  return (
    <div className="px-5 py-5 lg:px-8 lg:py-7">
      {/* Header */}
      <header className="mb-7 flex flex-col gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-sm font-medium text-slate-500">
            {initialData.personName} · Cockpit Prévisionnel
          </p>
          <h2 className="mt-1 text-3xl font-semibold tracking-normal text-slate-950">
            Projections de Patrimoine
          </h2>
        </div>

        {/* Scenario preset selector and overrides */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-500 uppercase">Scénario :</span>
            <select
              value={selectedPresetKey}
              onChange={(e) =>
                setSelectedPresetKey(e.target.value as 'pessimiste' | 'realiste' | 'optimiste')
              }
              className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-sm focus:border-slate-900 focus:outline-none"
            >
              <option value="pessimiste">Pessimiste</option>
              <option value="realiste">Réaliste</option>
              <option value="optimiste">Optimiste</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-500 uppercase">Épargne/m :</span>
            <input
              type="number"
              placeholder={`${Math.round(defaultMonthlySavings)} €`}
              value={overrideSavings}
              onChange={(e) => setOverrideSavings(e.target.value)}
              className="w-24 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-900 shadow-sm focus:border-slate-900 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-500 uppercase">Cible :</span>
            <input
              type="number"
              placeholder="250 000 €"
              value={overrideGoal}
              onChange={(e) => setOverrideGoal(e.target.value)}
              className="w-28 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-900 shadow-sm focus:border-slate-900 focus:outline-none"
            />
          </div>
        </div>
      </header>

      {/* Tabs */}
      <div className="mb-6 border-b border-slate-200">
        <nav className="flex space-x-6 text-sm font-medium">
          <button
            onClick={() => setActiveTab('trajectory')}
            className={`border-b-2 pb-3 px-1 transition ${
              activeTab === 'trajectory'
                ? 'border-slate-900 text-slate-950 font-bold'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            Trajectoire
          </button>
          <button
            onClick={() => setActiveTab('simulation')}
            className={`border-b-2 pb-3 px-1 transition ${
              activeTab === 'simulation'
                ? 'border-slate-900 text-slate-950 font-bold'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            Simulation (Monte Carlo)
          </button>
          <button
            onClick={() => setActiveTab('stress')}
            className={`border-b-2 pb-3 px-1 transition ${
              activeTab === 'stress'
                ? 'border-slate-900 text-slate-950 font-bold'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            Stress-tests
          </button>
          <button
            onClick={() => setActiveTab('parameters')}
            className={`border-b-2 pb-3 px-1 transition ${
              activeTab === 'parameters'
                ? 'border-slate-900 text-slate-950 font-bold'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            Paramètres & Crédits
          </button>
        </nav>
      </div>

      {/* Tab Contents */}
      {activeTab === 'trajectory' && (
        <div className="space-y-6">
          {/* KPI Cards */}
          <section className="grid gap-4 md:grid-cols-3">
            <KpiCard
              label="Patrimoine Initial"
              value={formatEuros(base.currentNetWorth * 100)}
              sub={`Actifs brut: ${formatEuros((base.currentNetWorth + base.currentCredits) * 100)}`}
              icon={<TrendingUp className="size-5 text-slate-500" />}
            />
            <KpiCard
              label="Patrimoine Final Estimé"
              value={formatEuros(deterministic.finalNetWorth * 100)}
              sub={`Épargne mensuelle effective: ${formatEuros(monthlyContribution * 100)}`}
              icon={<Sparkles className="size-5 text-violet-500" />}
            />
            <KpiCard
              label="Cible FIRE"
              value={
                deterministic.fireDate?.fireReached
                  ? `Atteint dans ${deterministic.fireDate.fireYears} ans (${deterministic.fireDate.fireYearCalendar})`
                  : 'Non atteinte sur 20 ans'
              }
              sub={`Cible de capital requise: ${formatEuros(base.fireAnnualExpenses * activePreset.fireMultiple * 100)}`}
              icon={
                <Flame
                  className={`size-5 ${deterministic.fireDate?.fireReached ? 'text-amber-600 animate-pulse' : 'text-slate-400'}`}
                />
              }
            />
          </section>

          {/* Line Chart */}
          <div className="rounded-lg border border-slate-200 bg-white p-5 lg:p-6 shadow-sm">
            <div className="mb-4">
              <h3 className="text-base font-semibold text-slate-950">
                Trajectoire Patrimoniale Déterministe
              </h3>
              <p className="text-sm text-slate-500">
                Calcul basé sur l’évolution géométrique des classes d’actifs hors aléas de marché.
              </p>
            </div>
            <div className="h-[400px] w-full">
              <ResponsiveContainer width="100%" height="100%">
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
                    name="Patrimoine Net (Actifs - Dettes)"
                    dataKey="netWorth"
                    stroke="#0f172a"
                    strokeWidth={3}
                    dot={false}
                  />
                  <Line
                    type="monotone"
                    name="Actifs brut"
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
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'simulation' && (
        <div className="space-y-6">
          {/* Monte Carlo Stats */}
          <section className="grid gap-4 md:grid-cols-4">
            <KpiCard
              label="Patrimoine Médian Final"
              value={formatEuros(monteCarlo.finalNetWorthMedian * 100)}
              sub="Scénario réaliste médian (P50)"
              icon={<Sparkles className="size-5 text-indigo-600" />}
            />
            <KpiCard
              label="Probabilité d'Objectif"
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
              sub={`Pire perte cumulée sous 20 ans`}
              icon={<ShieldAlert className="size-5 text-rose-600" />}
            />
            <KpiCard
              label="Baisse Max Attendue"
              value={formatPercent(-monteCarlo.maxDrawdown)}
              sub="Drawdown max sur le percentile P10"
              icon={<ShieldAlert className="size-5 text-amber-600" />}
            />
          </section>

          {/* MC Chart */}
          <div className="rounded-lg border border-slate-200 bg-white p-5 lg:p-6 shadow-sm">
            <div className="mb-4">
              <h3 className="text-base font-semibold text-slate-950">
                Simulation Stochastique Monte Carlo (500 Chemins)
              </h3>
              <p className="text-sm text-slate-500">
                Visualisation des risques de volatilité. P90 (Optimiste 90%), Médiane (Réaliste
                50%), P10 (Pessimiste 10%).
              </p>
            </div>
            <div className="h-[400px] w-full">
              <ResponsiveContainer width="100%" height="100%">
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
                    name="Percentile Supérieur (P90)"
                    dataKey="p90"
                    stroke="#8b5cf6"
                    strokeWidth={1}
                    strokeDasharray="4 4"
                    dot={false}
                  />
                  <Line
                    type="monotone"
                    name="Patrimoine Médian (P50)"
                    dataKey="median"
                    stroke="#4f46e5"
                    strokeWidth={3}
                    dot={false}
                  />
                  <Line
                    type="monotone"
                    name="Percentile Inférieur (P10)"
                    dataKey="p10"
                    stroke="#f43f5e"
                    strokeWidth={1.5}
                    strokeDasharray="3 3"
                    dot={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Diagnostics alerts */}
          <div className="rounded-lg border border-slate-200 bg-white p-5">
            <h3 className="font-semibold text-slate-900 mb-3">Diagnostics & Insights Moteur</h3>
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
      )}

      {activeTab === 'stress' && (
        <div className="space-y-6">
          {/* Stress Scenario Selector */}
          <div className="flex flex-col gap-4 md:flex-row md:items-start">
            <div className="w-full md:w-80 rounded-lg border border-slate-200 bg-white divide-y divide-slate-100 shadow-sm shrink-0">
              <div className="px-4 py-3 bg-slate-50 rounded-t-lg">
                <h4 className="text-xs font-semibold uppercase text-slate-500 tracking-wider">
                  Scénarios de Stress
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
                  <div className="mt-1 text-slate-400 line-clamp-1">
                    {scRes.scenarioDescription}
                  </div>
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
                    Soit {formatPercent(activeStressResult.deltaFinalPct / 100.0)} de patrimoine
                    final
                  </p>
                </div>

                <div className="rounded-lg border border-slate-200 bg-white p-4">
                  <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                    Point Bas en Crise
                  </p>
                  <p className="mt-2 text-2xl font-bold text-slate-900">
                    {formatEuros(activeStressResult.lowestNetWorth * 100)}
                  </p>
                  <p className="text-xs text-rose-600 mt-1">
                    Baisse max : -{formatPercent(activeStressResult.maxDrawdownPct / 100.0)}
                  </p>
                </div>

                <div className="rounded-lg border border-slate-200 bg-white p-4">
                  <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                    Temps de Récupération
                  </p>
                  <p className="mt-2 text-2xl font-bold text-indigo-700">
                    {activeStressResult.monthsToRecoverPreShock
                      ? `${activeStressResult.monthsToRecoverPreShock} mois`
                      : 'Jamais'}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Pour retrouver le patrimoine initial
                  </p>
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
                <div className="h-[320px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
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
                        name="Trajectoire Normale"
                        dataKey="baselineNetWorth"
                        stroke="#475569"
                        strokeWidth={2}
                        dot={false}
                      />
                      <Line
                        type="monotone"
                        name="Trajectoire avec Crise"
                        dataKey="stressedNetWorth"
                        stroke="#dc2626"
                        strokeWidth={2.5}
                        dot={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'parameters' && (
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Preset Settings forms */}
          <div className="rounded-lg border border-slate-200 bg-white p-5 lg:p-6 h-fit shadow-sm">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3 mb-4">
              <Settings2 className="size-5 text-slate-500" />
              <h3 className="text-lg font-semibold">
                Paramètres du Scénario : {selectedPresetKey}
              </h3>
            </div>

            {saveSuccess && (
              <div className="mb-4 bg-emerald-50 text-emerald-800 text-xs font-semibold px-3 py-2 rounded-md border border-emerald-200">
                {saveSuccess}
              </div>
            )}

            <div className="space-y-4">
              <h4 className="text-xs font-bold uppercase text-slate-400 tracking-wider">
                Rendements Attendus (% / an)
              </h4>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="text-xs font-medium text-slate-500 block mb-1">
                    Liquidités
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={activePreset.returnLiquiditesPct}
                    onChange={(e) =>
                      handleParamChange(
                        selectedPresetKey,
                        'returnLiquiditesPct',
                        parseFloat(e.target.value)
                      )
                    }
                    className="w-full rounded-md border border-slate-200 px-3 py-1.5 text-sm text-slate-900 focus:border-slate-950 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-500 block mb-1">Bourse</label>
                  <input
                    type="number"
                    step="0.1"
                    value={activePreset.returnBoursePct}
                    onChange={(e) =>
                      handleParamChange(
                        selectedPresetKey,
                        'returnBoursePct',
                        parseFloat(e.target.value)
                      )
                    }
                    className="w-full rounded-md border border-slate-200 px-3 py-1.5 text-sm text-slate-900 focus:border-slate-950 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-500 block mb-1">
                    Immobilier
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={activePreset.returnImmobilierPct}
                    onChange={(e) =>
                      handleParamChange(
                        selectedPresetKey,
                        'returnImmobilierPct',
                        parseFloat(e.target.value)
                      )
                    }
                    className="w-full rounded-md border border-slate-200 px-3 py-1.5 text-sm text-slate-900 focus:border-slate-950 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-500 block mb-1">
                    Private Equity
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={activePreset.returnPePct}
                    onChange={(e) =>
                      handleParamChange(
                        selectedPresetKey,
                        'returnPePct',
                        parseFloat(e.target.value)
                      )
                    }
                    className="w-full rounded-md border border-slate-200 px-3 py-1.5 text-sm text-slate-900 focus:border-slate-950 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-500 block mb-1">
                    Entreprises
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={activePreset.returnEntreprisesPct}
                    onChange={(e) =>
                      handleParamChange(
                        selectedPresetKey,
                        'returnEntreprisesPct',
                        parseFloat(e.target.value)
                      )
                    }
                    className="w-full rounded-md border border-slate-200 px-3 py-1.5 text-sm text-slate-900 focus:border-slate-950 focus:outline-none"
                  />
                </div>
              </div>

              <h4 className="text-xs font-bold uppercase text-slate-400 tracking-wider pt-2">
                Volatilités Attendues (% / an)
              </h4>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="text-xs font-medium text-slate-500 block mb-1">
                    Bourse Vol.
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={activePreset.volBoursePct}
                    onChange={(e) =>
                      handleParamChange(
                        selectedPresetKey,
                        'volBoursePct',
                        parseFloat(e.target.value)
                      )
                    }
                    className="w-full rounded-md border border-slate-200 px-3 py-1.5 text-sm text-slate-900 focus:border-slate-950 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-500 block mb-1">PE Vol.</label>
                  <input
                    type="number"
                    step="0.1"
                    value={activePreset.volPePct}
                    onChange={(e) =>
                      handleParamChange(selectedPresetKey, 'volPePct', parseFloat(e.target.value))
                    }
                    className="w-full rounded-md border border-slate-200 px-3 py-1.5 text-sm text-slate-900 focus:border-slate-950 focus:outline-none"
                  />
                </div>
              </div>

              <h4 className="text-xs font-bold uppercase text-slate-400 tracking-wider pt-2">
                Macro-économie
              </h4>
              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="text-xs font-medium text-slate-500 block mb-1">
                    Inflation %
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={activePreset.inflationPct}
                    onChange={(e) =>
                      handleParamChange(
                        selectedPresetKey,
                        'inflationPct',
                        parseFloat(e.target.value)
                      )
                    }
                    className="w-full rounded-md border border-slate-200 px-3 py-1.5 text-sm text-slate-900 focus:border-slate-950 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-500 block mb-1">
                    Multiple FIRE
                  </label>
                  <input
                    type="number"
                    step="1"
                    value={activePreset.fireMultiple}
                    onChange={(e) =>
                      handleParamChange(
                        selectedPresetKey,
                        'fireMultiple',
                        parseFloat(e.target.value)
                      )
                    }
                    className="w-full rounded-md border border-slate-200 px-3 py-1.5 text-sm text-slate-900 focus:border-slate-950 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-500 block mb-1">
                    Facteur Épargne
                  </label>
                  <input
                    type="number"
                    step="0.05"
                    value={activePreset.savingsFactor}
                    onChange={(e) =>
                      handleParamChange(
                        selectedPresetKey,
                        'savingsFactor',
                        parseFloat(e.target.value)
                      )
                    }
                    className="w-full rounded-md border border-slate-200 px-3 py-1.5 text-sm text-slate-900 focus:border-slate-950 focus:outline-none"
                  />
                </div>
              </div>

              <button
                onClick={() => handleSavePreset(selectedPresetKey)}
                disabled={isPending}
                className="mt-4 w-full rounded-md bg-slate-900 hover:bg-slate-950 text-white font-semibold py-2 text-sm shadow-sm transition disabled:opacity-50"
              >
                {isPending
                  ? 'Sauvegarde en cours...'
                  : `Enregistrer les paramètres de "${selectedPresetKey}"`}
              </button>
            </div>
          </div>

          {/* Credits Settings & Table */}
          <div className="space-y-6">
            {/* Add Credit Form */}
            {loanAccounts.length > 0 && (
              <div className="rounded-lg border border-slate-200 bg-white p-5 lg:p-6 shadow-sm">
                <div className="flex items-center gap-2 border-b border-slate-100 pb-3 mb-4">
                  <Calculator className="size-5 text-slate-500" />
                  <h3 className="text-lg font-semibold">Associer un contrat de crédit</h3>
                </div>

                <div className="space-y-4">
                  <div>
                    <label className="text-xs font-medium text-slate-500 block mb-1">
                      Compte de crédit (loan)
                    </label>
                    <select
                      value={selectedLoanAccountId}
                      onChange={(e) => setSelectedLoanAccountId(parseInt(e.target.value))}
                      className="w-full rounded-md border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-slate-950 focus:outline-none"
                    >
                      {loanAccounts.map((acct) => (
                        <option key={acct.id} value={acct.id}>
                          {acct.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="text-xs font-medium text-slate-500 block mb-1">
                        Capital Emprunté (€)
                      </label>
                      <input
                        type="number"
                        placeholder="180000"
                        value={creditCapital}
                        onChange={(e) => setCreditCapital(e.target.value)}
                        className="w-full rounded-md border border-slate-200 px-3 py-1.5 text-sm text-slate-900 focus:border-slate-950 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-medium text-slate-500 block mb-1">
                        Taux Nominal Annuel (%)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        placeholder="1.88"
                        value={creditRate}
                        onChange={(e) => setCreditRate(e.target.value)}
                        className="w-full rounded-md border border-slate-200 px-3 py-1.5 text-sm text-slate-900 focus:border-slate-950 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-3">
                    <div>
                      <label className="text-xs font-medium text-slate-500 block mb-1">
                        Durée (mois)
                      </label>
                      <input
                        type="number"
                        placeholder="240"
                        value={creditDuration}
                        onChange={(e) => setCreditDuration(e.target.value)}
                        className="w-full rounded-md border border-slate-200 px-3 py-1.5 text-sm text-slate-900 focus:border-slate-950 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-medium text-slate-500 block mb-1">
                        Date début
                      </label>
                      <input
                        type="date"
                        value={creditDateStart}
                        onChange={(e) => setCreditDateStart(e.target.value)}
                        className="w-full rounded-md border border-slate-200 px-3 py-1.5 text-sm text-slate-900 focus:border-slate-950 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-medium text-slate-500 block mb-1">
                        Assurance/m (€)
                      </label>
                      <input
                        type="number"
                        value={creditInsurance}
                        onChange={(e) => setCreditInsurance(e.target.value)}
                        className="w-full rounded-md border border-slate-200 px-3 py-1.5 text-sm text-slate-900 focus:border-slate-950 focus:outline-none"
                      />
                    </div>
                  </div>

                  <button
                    onClick={handleSaveCredit}
                    disabled={!creditCapital || !creditRate || !creditDuration}
                    className="w-full rounded-md bg-indigo-600 hover:bg-indigo-700 text-white font-semibold py-2 text-sm shadow-sm transition disabled:opacity-50"
                  >
                    Sauvegarder les détails du crédit
                  </button>
                </div>
              </div>
            )}

            {/* Credits List */}
            <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center gap-2 border-b border-slate-100 pb-3 mb-4">
                <Landmark className="size-5 text-slate-500" />
                <h3 className="text-lg font-semibold">Crédits Enregistrés</h3>
              </div>

              <div className="divide-y divide-slate-100">
                {initialData.credits.length === 0 ? (
                  <p className="text-xs text-slate-500 py-2">
                    Aucun contrat de crédit configuré. Le moteur applique une dette fixe par défaut.
                  </p>
                ) : (
                  initialData.credits.map((cr) => (
                    <div key={cr.account_id} className="flex justify-between items-center py-3">
                      <div>
                        <div className="font-semibold text-slate-900 text-sm">
                          {cr.account_name}
                        </div>
                        <div className="text-xs text-slate-500 mt-1">
                          Capital: {formatEuros(cr.capital_cents)} · Taux: {cr.rate_annual}% ·{' '}
                          {cr.duration_months} mois (début: {cr.date_start})
                        </div>
                      </div>
                      <button
                        onClick={() => handleDeleteCredit(cr.account_id)}
                        className="text-slate-400 hover:text-rose-600 transition p-1"
                        title="Supprimer contrat"
                      >
                        <Trash2 className="size-4" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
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
    <div className="rounded-lg border border-slate-200 bg-white p-5 flex justify-between items-start shadow-sm">
      <div className="space-y-1">
        <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">{label}</p>
        <p className="text-2xl font-bold text-slate-900 tracking-tight">{value}</p>
        <p className="text-xs text-slate-500 font-medium">{sub}</p>
      </div>
      <div className="bg-slate-50 p-2 rounded-lg border border-slate-100 shrink-0">{icon}</div>
    </div>
  );
}
