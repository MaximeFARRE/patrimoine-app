'use client';

import React, { useState, useMemo, useTransition, useEffect } from 'react';
import { ConfirmDialog } from '@/components/dialog';
import { InlineError } from '@/components/inline-error';
import {
  savePresetAction,
  saveCreditAction,
  deleteCreditAction,
  saveGoalAction,
  deleteGoalAction,
  saveScenarioAction,
  deleteScenarioAction,
  setDefaultScenarioAction,
} from './actions';
import {
  runDeterministicProjection,
  runMonteCarloSimulation,
  runStressProjection,
  getProjectedMonthlyContribution,
  STRESS_SCENARIOS,
  type ProjectionPreset,
  type ProjectionBase,
  type ProjectionConfig,
  type StressResult,
} from '../../lib/domain/projections';
import { buildAmortizationSchedule } from '../../lib/domain/credits';
import { TrajectoryTab } from './components/trajectory-tab';
import { SimulationTab } from './components/simulation-tab';
import { StressTab } from './components/stress-tab';
import { ParametersTab } from './components/parameters-tab';
import { CreditForm } from './components/credit-form';
import { GoalsTab } from './components/goals-tab';
import { ScenarioSelector } from './components/scenario-selector';
import { FinancialGoal, GoalProgress } from '@/lib/domain/goals';
import { getMilestoneProgress, type MilestoneProgress } from '@/lib/domain/milestones';
import { SavedScenario } from './queries';

type PageProps = {
  initialData: {
    personId: number;
    personName: string;
    scopeType: 'family' | 'person';
    scopeId: number | null;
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
    goals: Array<FinancialGoal & { progress: GoalProgress }>;
    scenarios: SavedScenario[];
    startMilestoneProgress: MilestoneProgress;
  };
  loanAccounts: Array<{ id: number; name: string }>;
};

export function ProjectionsPage({ initialData, loanAccounts }: PageProps) {
  const [activeTab, setActiveTab] = useState<
    'trajectory' | 'simulation' | 'stress' | 'goals' | 'parameters'
  >('trajectory');
  const [selectedPresetKey, setSelectedPresetKey] = useState<
    'pessimiste' | 'realiste' | 'optimiste'
  >('realiste');

  // Find default scenario on mount
  const defaultSc = useMemo(() => {
    return initialData.scenarios.find((s) => s.isDefault);
  }, [initialData.scenarios]);

  // Real-time overrides in the client state
  const [overrideSavings, setOverrideSavings] = useState<string>(() => {
    return defaultSc && defaultSc.overrideSavings !== null
      ? defaultSc.overrideSavings.toString()
      : '';
  });
  const [overrideGoal, setOverrideGoal] = useState<string>(() => {
    return defaultSc && defaultSc.overrideGoal !== null ? defaultSc.overrideGoal.toString() : '';
  });

  // Edit states for preset parameters
  const [presetsState, setPresetsState] = useState<Record<string, ProjectionPreset>>(() => {
    if (defaultSc) {
      return {
        ...initialData.presets,
        realiste: {
          preset: 'realiste',
          returnLiquiditesPct: defaultSc.returnLiquiditesPct,
          returnBoursePct: defaultSc.returnBoursePct,
          returnImmobilierPct: defaultSc.returnImmobilierPct,
          returnPePct: defaultSc.returnPePct,
          returnEntreprisesPct: defaultSc.returnEntreprisesPct,
          volLiquiditesPct: defaultSc.volLiquiditesPct,
          volBoursePct: defaultSc.volBoursePct,
          volImmobilierPct: defaultSc.volImmobilierPct,
          volPePct: defaultSc.volPePct,
          volEntreprisesPct: defaultSc.volEntreprisesPct,
          volCryptoPct: defaultSc.volCryptoPct,
          inflationPct: defaultSc.inflationPct,
          incomeGrowthPct: defaultSc.incomeGrowthPct,
          expenseGrowthPct: defaultSc.expenseGrowthPct,
          fireMultiple: defaultSc.fireMultiple,
          savingsFactor: defaultSc.savingsFactor,
        },
      };
    }
    return initialData.presets;
  });

  // Loading/Pending states for actions
  const [isPending, startTransition] = useTransition();
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [creditToDelete, setCreditToDelete] = useState<{
    accountId: number;
    label: string;
  } | null>(null);

  const activePreset = presetsState[selectedPresetKey];
  const base = initialData.base;
  const horizonYears = 20;

  // Track hydration/mounting for Recharts responsiveness
  const [isMounted, setIsMounted] = useState(false);
  useEffect(() => {
    const handle = setTimeout(() => setIsMounted(true), 0);
    return () => clearTimeout(handle);
  }, []);

  // Resolve monthly contribution
  const defaultMonthlySavings = base.currentSavingsPerYear / 12.0;
  const contributionOverrideNum = overrideSavings !== '' ? parseFloat(overrideSavings) : null;
  const inputSavings =
    contributionOverrideNum !== null ? contributionOverrideNum : defaultMonthlySavings;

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

  // Dynamic Browser recalculations
  const config = useMemo<ProjectionConfig>(() => {
    return {
      horizonYears,
      monthlyContribution: inputSavings,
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
      numSimulations: 500,
      inflationRate: activePreset.inflationPct / 100.0,
      fireMultiple: activePreset.fireMultiple,
      targetGoalAmount: targetGoal,
      incomeGrowthRate: activePreset.incomeGrowthPct / 100.0,
      expenseGrowthRate: activePreset.expenseGrowthPct / 100.0,
      savingsFactor: activePreset.savingsFactor,
    };
  }, [activePreset, inputSavings, targetGoal]);

  const initialMonthlyContribution = getProjectedMonthlyContribution(base, config, 0);

  const deterministic = useMemo(() => {
    return runDeterministicProjection(base, config, initialData.activeMonth, debtsSchedule);
  }, [base, config, initialData.activeMonth, debtsSchedule]);
  const finalMilestoneProgress = useMemo(() => {
    return getMilestoneProgress(deterministic.finalNetWorth * 100);
  }, [deterministic.finalNetWorth]);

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
    setActionError(null);
    const p = presetsState[presetKey];
    startTransition(async () => {
      try {
        await savePresetAction({
          scopeType: initialData.scopeType,
          scopeId: initialData.scopeId,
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
        setActionError(err instanceof Error ? err.message : 'Erreur de sauvegarde du preset.');
      }
    });
  };

  const handleSaveCredit = async (params: {
    accountId: number;
    capitalCents: number;
    rateAnnual: number;
    durationMonths: number;
    dateStart: string;
    insuranceMonthlyCents: number;
  }) => {
    setSaveSuccess(null);
    setActionError(null);
    return new Promise<void>((resolve, reject) => {
      startTransition(async () => {
        try {
          await saveCreditAction({
            accountId: params.accountId,
            capitalCents: params.capitalCents,
            rateAnnual: params.rateAnnual,
            durationMonths: params.durationMonths,
            dateStart: params.dateStart,
            insuranceMonthlyCents: params.insuranceMonthlyCents,
          });
          setSaveSuccess('Crédit sauvegardé avec succès.');
          resolve();
        } catch (err) {
          const message = err instanceof Error ? err.message : 'Erreur de sauvegarde du crédit.';
          setActionError(message);
          reject(new Error(message));
        }
      });
    });
  };

  const handleRequestDeleteCredit = async (accountId: number) => {
    const credit = initialData.credits.find((item) => item.account_id === accountId);
    setCreditToDelete({
      accountId,
      label: credit?.account_name ?? `Compte #${accountId}`,
    });
  };

  const handleConfirmDeleteCredit = () => {
    if (!creditToDelete) return;
    setSaveSuccess(null);
    setActionError(null);
    startTransition(async () => {
      try {
        await deleteCreditAction(creditToDelete.accountId);
        setCreditToDelete(null);
        setSaveSuccess('Contrat de crédit supprimé.');
      } catch (err) {
        setActionError(err instanceof Error ? err.message : 'Erreur de suppression du crédit.');
      }
    });
  };

  const handleSaveGoal = async (params: Parameters<typeof saveGoalAction>[0]) => {
    setSaveSuccess(null);
    setActionError(null);
    return new Promise<void>((resolve, reject) => {
      startTransition(async () => {
        try {
          await saveGoalAction(params);
          setSaveSuccess('Objectif financier sauvegardé avec succès.');
          resolve();
        } catch (err) {
          const msg = err instanceof Error ? err.message : "Erreur de sauvegarde de l'objectif.";
          setActionError(msg);
          reject(new Error(msg));
        }
      });
    });
  };

  const handleDeleteGoal = async (id: number) => {
    setSaveSuccess(null);
    setActionError(null);
    startTransition(async () => {
      try {
        await deleteGoalAction(id);
        setSaveSuccess('Objectif financier supprimé.');
      } catch (err) {
        setActionError(err instanceof Error ? err.message : "Erreur de suppression de l'objectif.");
      }
    });
  };

  const handleSaveScenario = async (name: string, isDefault: boolean) => {
    setSaveSuccess(null);
    setActionError(null);
    return new Promise<void>((resolve, reject) => {
      startTransition(async () => {
        try {
          await saveScenarioAction({
            name,
            scopeType: initialData.scopeType,
            scopeId: initialData.scopeId,
            isDefault,
            returnLiquiditesPct: activePreset.returnLiquiditesPct,
            returnBoursePct: activePreset.returnBoursePct,
            returnImmobilierPct: activePreset.returnImmobilierPct,
            returnPePct: activePreset.returnPePct,
            returnEntreprisesPct: activePreset.returnEntreprisesPct,
            volLiquiditesPct: activePreset.volLiquiditesPct,
            volBoursePct: activePreset.volBoursePct,
            volImmobilierPct: activePreset.volImmobilierPct,
            volPePct: activePreset.volPePct,
            volEntreprisesPct: activePreset.volEntreprisesPct,
            volCryptoPct: activePreset.volCryptoPct,
            inflationPct: activePreset.inflationPct,
            incomeGrowthPct: activePreset.incomeGrowthPct,
            expenseGrowthPct: activePreset.expenseGrowthPct,
            fireMultiple: activePreset.fireMultiple,
            savingsFactor: activePreset.savingsFactor,
            overrideSavings: overrideSavings !== '' ? parseFloat(overrideSavings) : null,
            overrideGoal: overrideGoal !== '' ? parseFloat(overrideGoal) : null,
          });
          resolve();
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Erreur de sauvegarde du scénario.';
          setActionError(msg);
          reject(new Error(msg));
        }
      });
    });
  };

  const handleLoadScenario = (sc: SavedScenario) => {
    setPresetsState((prev) => ({
      ...prev,
      [selectedPresetKey]: {
        preset: selectedPresetKey,
        returnLiquiditesPct: sc.returnLiquiditesPct,
        returnBoursePct: sc.returnBoursePct,
        returnImmobilierPct: sc.returnImmobilierPct,
        returnPePct: sc.returnPePct,
        returnEntreprisesPct: sc.returnEntreprisesPct,
        volLiquiditesPct: sc.volLiquiditesPct,
        volBoursePct: sc.volBoursePct,
        volImmobilierPct: sc.volImmobilierPct,
        volPePct: sc.volPePct,
        volEntreprisesPct: sc.volEntreprisesPct,
        volCryptoPct: sc.volCryptoPct,
        inflationPct: sc.inflationPct,
        incomeGrowthPct: sc.incomeGrowthPct,
        expenseGrowthPct: sc.expenseGrowthPct,
        fireMultiple: sc.fireMultiple,
        savingsFactor: sc.savingsFactor,
      },
    }));
    setOverrideSavings(sc.overrideSavings !== null ? sc.overrideSavings.toString() : '');
    setOverrideGoal(sc.overrideGoal !== null ? sc.overrideGoal.toString() : '');
    setSaveSuccess(`Scénario "${sc.name}" chargé avec succès.`);
    setTimeout(() => setSaveSuccess(null), 4000);
  };

  const handleDeleteScenario = async (id: number) => {
    setSaveSuccess(null);
    setActionError(null);
    startTransition(async () => {
      try {
        await deleteScenarioAction(id);
        setSaveSuccess('Scénario supprimé.');
      } catch (err) {
        setActionError(err instanceof Error ? err.message : 'Erreur de suppression du scénario.');
      }
    });
  };

  const handleSetDefaultScenario = async (id: number) => {
    setSaveSuccess(null);
    setActionError(null);
    startTransition(async () => {
      try {
        await setDefaultScenarioAction(id, initialData.scopeType, initialData.scopeId);
        setSaveSuccess('Scénario par défaut mis à jour.');
      } catch (err) {
        setActionError(
          err instanceof Error ? err.message : 'Erreur de définition du scénario par défaut.'
        );
      }
    });
  };

  return (
    <div className="px-5 py-5 lg:px-8 lg:py-7">
      {/* Header */}
      <header className="mb-7 flex flex-col gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-sm font-medium text-slate-500">
            {initialData.personName} · Cockpit prévisionnel
          </p>
          <h2 className="mt-1 text-3xl font-semibold tracking-normal text-slate-950">
            Projections de patrimoine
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
              className="w-24 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-900 shadow-sm focus:border-slate-950 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-500 uppercase">Cible :</span>
            <input
              type="number"
              placeholder="250 000 €"
              value={overrideGoal}
              onChange={(e) => setOverrideGoal(e.target.value)}
              className="w-28 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-900 shadow-sm focus:border-slate-955 focus:outline-none"
            />
          </div>
        </div>
      </header>

      {saveSuccess && (
        <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm font-medium text-emerald-800">
          {saveSuccess}
        </div>
      )}
      <InlineError message={actionError} />

      {/* Tabs */}
      <div className="mb-6 border-b border-slate-200">
        <nav className="flex space-x-6 text-sm font-medium">
          <button
            onClick={() => setActiveTab('trajectory')}
            className={`border-b-2 pb-3 px-1 transition cursor-pointer ${
              activeTab === 'trajectory'
                ? 'border-slate-900 text-slate-950 font-bold'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            Trajectoire
          </button>
          <button
            onClick={() => setActiveTab('simulation')}
            className={`border-b-2 pb-3 px-1 transition cursor-pointer ${
              activeTab === 'simulation'
                ? 'border-slate-950 text-slate-955 font-bold'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            Simulation (Monte Carlo)
          </button>
          <button
            onClick={() => setActiveTab('stress')}
            className={`border-b-2 pb-3 px-1 transition cursor-pointer ${
              activeTab === 'stress'
                ? 'border-slate-900 text-slate-950 font-bold'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            Stress-tests
          </button>
          <button
            onClick={() => setActiveTab('goals')}
            className={`border-b-2 pb-3 px-1 transition cursor-pointer ${
              activeTab === 'goals'
                ? 'border-slate-900 text-slate-950 font-bold'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            Objectifs
          </button>
          <button
            onClick={() => setActiveTab('parameters')}
            className={`border-b-2 pb-3 px-1 transition cursor-pointer ${
              activeTab === 'parameters'
                ? 'border-slate-900 text-slate-950 font-bold'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            Paramètres & crédits
          </button>
        </nav>
      </div>

      {/* Tab Contents */}
      {activeTab === 'trajectory' && (
        <TrajectoryTab
          base={base}
          deterministic={deterministic}
          monthlyContribution={initialMonthlyContribution}
          fireMultiple={activePreset.fireMultiple}
          isMounted={isMounted}
          startMilestoneProgress={initialData.startMilestoneProgress}
          finalMilestoneProgress={finalMilestoneProgress}
        />
      )}

      {activeTab === 'simulation' && (
        <SimulationTab
          monteCarlo={monteCarlo}
          overrideGoal={overrideGoal}
          targetGoal={targetGoal}
          isMounted={isMounted}
        />
      )}

      {activeTab === 'stress' && (
        <StressTab
          stressResults={stressResults}
          selectedStressIndex={selectedStressIndex}
          setSelectedStressIndex={setSelectedStressIndex}
          isMounted={isMounted}
        />
      )}

      {activeTab === 'goals' && (
        <GoalsTab
          goals={initialData.goals}
          scopeType={initialData.scopeType}
          scopeId={initialData.scopeId}
          monthlySavings={inputSavings}
          onSaveGoal={handleSaveGoal}
          onDeleteGoal={handleDeleteGoal}
          isPending={isPending}
        />
      )}

      {activeTab === 'parameters' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <ParametersTab
            selectedPresetKey={selectedPresetKey}
            activePreset={activePreset}
            handleParamChange={handleParamChange}
            handleSavePreset={handleSavePreset}
            isPending={isPending}
            saveSuccess={saveSuccess}
          />
          <div className="space-y-6">
            <ScenarioSelector
              scenarios={initialData.scenarios}
              onSaveScenario={handleSaveScenario}
              onLoadScenario={handleLoadScenario}
              onDeleteScenario={handleDeleteScenario}
              onSetDefaultScenario={handleSetDefaultScenario}
              isPending={isPending}
            />
            <CreditForm
              loanAccounts={loanAccounts}
              credits={initialData.credits}
              onSaveCredit={handleSaveCredit}
              onDeleteCredit={handleRequestDeleteCredit}
              isPending={isPending}
            />
          </div>
        </div>
      )}
      <ConfirmDialog
        confirmLabel="Supprimer"
        description={`Supprimer le contrat de crédit "${creditToDelete?.label ?? ''}" ? La dette restera visible via le solde du compte, mais l'échéancier de projection sera retiré.`}
        isOpen={creditToDelete !== null}
        isPending={isPending}
        onClose={() => setCreditToDelete(null)}
        onConfirm={handleConfirmDeleteCredit}
        title="Supprimer le contrat de crédit"
        tone="danger"
      />
    </div>
  );
}
