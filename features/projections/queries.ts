import { getCashflowData } from '../cashflow/queries';
import { getDb } from '../../lib/db/client';
import { migrateDatabase } from '../../lib/db/migrations';
import { buildAmortizationSchedule, type AmortizationRow } from '../../lib/domain/credits';
import {
  PRESET_DEFAULTS,
  type ProjectionPreset,
  type ProjectionBase,
  type ProjectionConfig,
  type StressResult,
  runDeterministicProjection,
  runMonteCarloSimulation,
  runStressProjection,
  STRESS_SCENARIOS,
  generateMonthlyDates,
} from '../../lib/domain/projections';
import { scopePersonWhere, type DataScope } from '../../lib/domain/scope';
import { FinancialGoal, GoalProgress, calculateGoalProgress } from '../../lib/domain/goals';
import { getMilestoneProgress, type MilestoneProgress } from '../../lib/domain/milestones';
import { getPrivateAssetsSumCents } from '../private-assets/queries';
import { getSecuritiesValuations } from '../portfolio/queries';

export interface SavedScenario {
  id: number;
  name: string;
  scopeType: 'family' | 'person';
  scopeId: number | null;
  isDefault: boolean;
  returnLiquiditesPct: number;
  returnBoursePct: number;
  returnImmobilierPct: number;
  returnPePct: number;
  returnEntreprisesPct: number;
  volLiquiditesPct: number;
  volBoursePct: number;
  volImmobilierPct: number;
  volPePct: number;
  volEntreprisesPct: number;
  volCryptoPct: number;
  inflationPct: number;
  incomeGrowthPct: number;
  expenseGrowthPct: number;
  fireMultiple: number;
  savingsFactor: number;
  overrideSavings: number | null;
  overrideGoal: number | null;
  createdAt: string;
}

export interface PresetRow {
  preset: 'pessimiste' | 'realiste' | 'optimiste';
  return_liquidites_pct: number;
  return_bourse_pct: number;
  return_immobilier_pct: number;
  return_pe_pct: number;
  return_entreprises_pct: number;
  vol_liquidites_pct: number;
  vol_bourse_pct: number;
  vol_immobilier_pct: number;
  vol_pe_pct: number;
  vol_entreprises_pct: number;
  vol_crypto_pct: number;
  inflation_pct: number;
  income_growth_pct: number;
  expense_growth_pct: number;
  fire_multiple: number;
  savings_factor: number;
}

export interface CreditRow {
  account_id: number;
  capital_cents: number;
  rate_annual: number;
  duration_months: number;
  date_start: string;
  insurance_monthly_cents: number;
  account_name: string;
}

interface GoalDbRow {
  id: number;
  name: string;
  scope_type: 'family' | 'person';
  scope_id: number | null;
  category: string;
  target_amount_cents: number;
  current_amount_cents: number;
  target_date: string;
  priority: 'high' | 'medium' | 'low';
  status: 'active' | 'achieved' | 'paused' | 'archived';
  notes: string | null;
  created_at: string;
  updated_at: string;
}

interface ScenarioDbRow {
  id: number;
  name: string;
  scope_type: 'family' | 'person';
  scope_id: number | null;
  is_default: number;
  return_liquidites_pct: number;
  return_bourse_pct: number;
  return_immobilier_pct: number;
  return_pe_pct: number;
  return_entreprises_pct: number;
  vol_liquidites_pct: number;
  vol_bourse_pct: number;
  vol_immobilier_pct: number;
  vol_pe_pct: number;
  vol_entreprises_pct: number;
  vol_crypto_pct: number;
  inflation_pct: number;
  income_growth_pct: number;
  expense_growth_pct: number;
  fire_multiple: number;
  savings_factor: number;
  override_savings: number | null;
  override_goal: number | null;
  created_at: string;
  updated_at: string;
}

export interface ProjectionsPageData {
  personId: number;
  personName: string;
  scopeType: 'family' | 'person';
  scopeId: number | null;
  base: ProjectionBase;
  presets: Record<string, ProjectionPreset>;
  credits: CreditRow[];
  activeMonth: string;
  goals: Array<FinancialGoal & { progress: GoalProgress }>;
  scenarios: SavedScenario[];
  startMilestoneProgress: MilestoneProgress;
}

export function getProjectionsPageData(
  scope: DataScope = { type: 'family' },
  scopeLabel: string = 'Famille complète'
): ProjectionsPageData {
  migrateDatabase();
  const db = getDb();
  const accountFilter = scopePersonWhere(scope, 'accounts.person_id');
  const accountWhere = accountFilter.sql ? `WHERE ${accountFilter.sql}` : '';

  // 1. Get fallback person for actions that still need a concrete owner.
  const person = db.prepare('SELECT id, display_name FROM persons ORDER BY id LIMIT 1').get() as
    | { id: number; display_name: string }
    | undefined;
  if (!person) {
    throw new Error('No person exists in the database. Please run the seed command.');
  }

  const personId = person.id;
  const scopeType = scope.type;
  const scopeId = scope.type === 'person' ? scope.personId : null;

  // 2. Fetch accounts with balances
  const accountBalances = db
    .prepare(
      `
    SELECT
      accounts.id,
      accounts.name,
      accounts.account_type,
      accounts.cash_balance_cents,
      (accounts.opening_balance_cents + COALESCE(SUM(
        CASE transactions.direction
          WHEN 'inflow' THEN transactions.amount_cents
          WHEN 'outflow' THEN -transactions.amount_cents
          ELSE 0
        END
      ), 0)) AS balance_cents
    FROM accounts
    LEFT JOIN transactions ON transactions.account_id = accounts.id
    ${accountWhere}
    GROUP BY accounts.id
  `
    )
    .all(...accountFilter.params) as {
    id: number;
    name: string;
    account_type: string;
    cash_balance_cents: number | null;
    balance_cents: number;
  }[];

  const valuations = getSecuritiesValuations(scope);

  // 3. Map account balances to asset classes
  let currentCash = 0;
  let currentEquity = 0;
  let currentRealEstate = 0;
  let currentPE = 0;
  let currentBusiness = 0;
  const currentCrypto = 0;
  let currentCredits = 0;

  for (const acct of accountBalances) {
    const isBrokerage = acct.account_type === 'brokerage';
    const securitiesVal = (valuations.get(acct.id) ?? 0) / 100.0;
    const hasSecurities = securitiesVal > 0;

    const cashVal =
      acct.cash_balance_cents !== null
        ? acct.cash_balance_cents / 100.0
        : isBrokerage && hasSecurities
          ? acct.balance_cents / 100.0
          : 0;

    const val = isBrokerage
      ? hasSecurities
        ? cashVal + securitiesVal
        : acct.balance_cents / 100.0
      : acct.balance_cents / 100.0;

    if (acct.account_type === 'checking' || acct.account_type === 'savings') {
      currentCash += val;
      continue;
    }

    const investedVal = val - cashVal;
    currentCash += cashVal;

    switch (acct.account_type) {
      case 'brokerage':
        currentEquity += investedVal;
        break;
      case 'real_estate':
        currentRealEstate += investedVal;
        break;
      case 'private_equity':
        currentPE += investedVal;
        break;
      case 'business':
        currentBusiness += investedVal;
        break;
      case 'loan':
        // Loan balances are typically stored as negative numbers
        if (acct.balance_cents < 0) {
          currentCredits += Math.abs(val);
        }
        break;
    }
  }

  const privateAssets = getPrivateAssetsSumCents(scope);
  currentRealEstate += privateAssets.realEstateCents / 100.0;
  currentPE += privateAssets.privateEquityCents / 100.0;
  currentBusiness += privateAssets.companyCents / 100.0;

  const currentNetWorth =
    currentCash +
    currentEquity +
    currentRealEstate +
    currentPE +
    currentBusiness +
    currentCrypto -
    currentCredits;

  // 4. Fetch Cashflow averages
  const cashflow = getCashflowData(12, scope);
  const currentSavingsPerYear = (cashflow.averages12m.savingsCents / 100.0) * 12.0;
  const fireAnnualExpenses = (cashflow.averages12m.expensesCents / 100.0) * 12.0;

  const base: ProjectionBase = {
    currentNetWorth,
    currentCash,
    currentEquity,
    currentRealEstate,
    currentPE,
    currentBusiness,
    currentCrypto,
    currentCredits,
    currentSavingsPerYear,
    fireAnnualExpenses,
  };

  // 5. Fetch simulation presets
  let presetRows = db
    .prepare(
      `
    SELECT * FROM simulation_preset_settings
    WHERE scope_type = ? AND ${scopeId === null ? 'scope_id IS NULL' : 'scope_id = ?'}
  `
    )
    .all(...(scopeId === null ? [scopeType] : [scopeType, scopeId])) as PresetRow[];

  // If database settings are empty, initialize them with defaults
  if (presetRows.length === 0) {
    const insertPreset = db.prepare(`
      INSERT INTO simulation_preset_settings (
        scope_type, scope_id, preset,
        return_liquidites_pct, return_bourse_pct, return_immobilier_pct, return_pe_pct, return_entreprises_pct,
        vol_liquidites_pct, vol_bourse_pct, vol_immobilier_pct, vol_pe_pct, vol_entreprises_pct, vol_crypto_pct,
        inflation_pct, income_growth_pct, expense_growth_pct, fire_multiple, savings_factor
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    db.transaction(() => {
      for (const [preset, defaults] of Object.entries(PRESET_DEFAULTS)) {
        insertPreset.run(
          scopeType,
          scopeId,
          preset,
          defaults.returnLiquiditesPct,
          defaults.returnBoursePct,
          defaults.returnImmobilierPct,
          defaults.returnPePct,
          defaults.returnEntreprisesPct,
          defaults.volLiquiditesPct,
          defaults.volBoursePct,
          defaults.volImmobilierPct,
          defaults.volPePct,
          defaults.volEntreprisesPct,
          defaults.volCryptoPct,
          defaults.inflationPct,
          defaults.incomeGrowthPct,
          defaults.expenseGrowthPct,
          defaults.fireMultiple,
          defaults.savingsFactor
        );
      }
    })();

    presetRows = db
      .prepare(
        `
      SELECT * FROM simulation_preset_settings
      WHERE scope_type = ? AND ${scopeId === null ? 'scope_id IS NULL' : 'scope_id = ?'}
    `
      )
      .all(...(scopeId === null ? [scopeType] : [scopeType, scopeId])) as PresetRow[];
  }

  const presets: Record<string, ProjectionPreset> = {};
  for (const row of presetRows) {
    presets[row.preset] = {
      preset: row.preset,
      returnLiquiditesPct: row.return_liquidites_pct,
      returnBoursePct: row.return_bourse_pct,
      returnImmobilierPct: row.return_immobilier_pct,
      returnPePct: row.return_pe_pct,
      returnEntreprisesPct: row.return_entreprises_pct,
      volLiquiditesPct: row.vol_liquidites_pct,
      volBoursePct: row.vol_bourse_pct,
      volImmobilierPct: row.vol_immobilier_pct,
      volPePct: row.vol_pe_pct,
      volEntreprisesPct: row.vol_entreprises_pct,
      volCryptoPct: row.vol_crypto_pct,
      inflationPct: row.inflation_pct,
      incomeGrowthPct: row.income_growth_pct,
      expenseGrowthPct: row.expense_growth_pct,
      fireMultiple: row.fire_multiple,
      savingsFactor: row.savings_factor,
    };
  }

  // 6. Fetch credits contracts
  const credits = db
    .prepare(
      `
    SELECT credits.*, accounts.name as account_name
    FROM credits
    JOIN accounts ON accounts.id = credits.account_id
    ${scope.type === 'person' ? 'WHERE credits.person_id = ?' : ''}
  `
    )
    .all(...(scope.type === 'person' ? [scope.personId] : [])) as CreditRow[];

  // 7. Fetch goals
  const goalRows = db
    .prepare(
      `
      SELECT * FROM financial_goals
      WHERE scope_type = ? AND ${scopeId === null ? 'scope_id IS NULL' : 'scope_id = ?'}
      ORDER BY 
        CASE priority WHEN 'high' THEN 1 WHEN 'medium' THEN 2 WHEN 'low' THEN 3 ELSE 4 END,
        target_date ASC
    `
    )
    .all(...(scopeId === null ? [scopeType] : [scopeType, scopeId])) as GoalDbRow[];

  const goals = goalRows.map((row) => {
    const goal: FinancialGoal = {
      id: row.id,
      name: row.name,
      scopeType: row.scope_type,
      scopeId: row.scope_id,
      category: row.category,
      targetAmountCents: row.target_amount_cents,
      currentAmountCents: row.current_amount_cents,
      targetDate: row.target_date,
      priority: row.priority,
      status: row.status,
      notes: row.notes || undefined,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
    const monthlySavingsCents = Math.round((base.currentSavingsPerYear / 12.0) * 100);
    const progress = calculateGoalProgress(goal, cashflow.activeMonth, monthlySavingsCents);
    return {
      ...goal,
      progress,
    };
  });

  // 8. Fetch scenarios
  const scenarioRows = db
    .prepare(
      `
      SELECT * FROM projection_scenarios
      WHERE scope_type = ? AND ${scopeId === null ? 'scope_id IS NULL' : 'scope_id = ?'}
      ORDER BY is_default DESC, name ASC
    `
    )
    .all(...(scopeId === null ? [scopeType] : [scopeType, scopeId])) as ScenarioDbRow[];

  const scenarios: SavedScenario[] = scenarioRows.map((row) => ({
    id: row.id,
    name: row.name,
    scopeType: row.scope_type,
    scopeId: row.scope_id,
    isDefault: row.is_default === 1,
    returnLiquiditesPct: row.return_liquidites_pct,
    returnBoursePct: row.return_bourse_pct,
    returnImmobilierPct: row.return_immobilier_pct,
    returnPePct: row.return_pe_pct,
    returnEntreprisesPct: row.return_entreprises_pct,
    volLiquiditesPct: row.vol_liquidites_pct,
    volBoursePct: row.vol_bourse_pct,
    volImmobilierPct: row.vol_immobilier_pct,
    volPePct: row.vol_pe_pct,
    volEntreprisesPct: row.vol_entreprises_pct,
    volCryptoPct: row.vol_crypto_pct,
    inflationPct: row.inflation_pct,
    incomeGrowthPct: row.income_growth_pct,
    expenseGrowthPct: row.expense_growth_pct,
    fireMultiple: row.fire_multiple,
    savingsFactor: row.savings_factor,
    overrideSavings: row.override_savings,
    overrideGoal: row.override_goal,
    createdAt: row.created_at,
  }));

  const startMilestoneProgress = getMilestoneProgress(currentNetWorth * 100);

  return {
    personId,
    personName: scopeLabel,
    scopeType,
    scopeId,
    base,
    presets,
    credits,
    activeMonth: cashflow.activeMonth,
    goals,
    scenarios,
    startMilestoneProgress,
  };
}

/**
 * Builds the aggregate monthly remaining debt schedule from all credits.
 */
export function getAggregateDebtsSchedule(
  credits: CreditRow[],
  horizonYears: number
): AmortizationRow[] | null {
  if (credits.length === 0) return null;

  // Let's generate a list of monthly steps for the next horizonYears * 12 months
  const monthsCount = horizonYears * 12;
  const startMonth = new Date().toISOString().slice(0, 7); // anchor
  const dates = generateMonthlyDates(startMonth, monthsCount + 1);

  // Initialize aggregated schedule
  const aggregated: AmortizationRow[] = dates.map((dateStr) => {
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

  for (const cr of credits) {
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
        // Before start of credit
        crd = schedule[0].crdCents + schedule[0].capitalAmortiCents;
      }
      // Since we want standard amortization values, let's sum them in Euros
      aggregated[t].crdCents += crd;
    }
  }

  // Convert all cents back to float Euros
  return aggregated.map((row) => ({
    ...row,
    crdCents: row.crdCents / 100.0, // using cents field for Euros in domain engine
  }));
}

/**
 * Runs the deterministic, Monte Carlo, and stress projections at runtime.
 */
export function calculateProjections(
  presetKey: 'pessimiste' | 'realiste' | 'optimiste',
  overrideSavings: number | null = null,
  overrideGoal: number | null = null
) {
  const data = getProjectionsPageData();
  const preset = data.presets[presetKey];
  if (!preset) {
    throw new Error(`Preset not found: ${presetKey}`);
  }

  const base = data.base;
  const horizonYears = 20;

  // Compute contribution
  const monthlySavings = base.currentSavingsPerYear / 12.0;
  const factor = preset.savingsFactor;
  const baseContrib = overrideSavings !== null ? overrideSavings : monthlySavings;
  const monthlyContribution = baseContrib * factor;

  const config: ProjectionConfig = {
    horizonYears,
    monthlyContribution,
    expectedReturns: {
      Liquidités: preset.returnLiquiditesPct / 100.0,
      Bourse: preset.returnBoursePct / 100.0,
      Immobilier: preset.returnImmobilierPct / 100.0,
      PE: preset.returnPePct / 100.0,
      Entreprises: preset.returnEntreprisesPct / 100.0,
      Crypto: preset.volCryptoPct > 0 ? 0.05 : 0.0, // default crypto return if volatility is set
    },
    expectedVolatilities: {
      Liquidités: preset.volLiquiditesPct / 100.0,
      Bourse: preset.volBoursePct / 100.0,
      Immobilier: preset.volImmobilierPct / 100.0,
      PE: preset.volPePct / 100.0,
      Entreprises: preset.volEntreprisesPct / 100.0,
      Crypto: preset.volCryptoPct / 100.0,
    },
    numSimulations: 1000,
    inflationRate: preset.inflationPct / 100.0,
    fireMultiple: preset.fireMultiple,
    targetGoalAmount: overrideGoal !== null ? overrideGoal : undefined,
  };

  // Build aggregate debt schedule in Euros
  const debtsSchedule = getAggregateDebtsSchedule(data.credits, horizonYears);

  // Run projections
  const deterministic = runDeterministicProjection(base, config, data.activeMonth, debtsSchedule);
  const monteCarlo = runMonteCarloSimulation(base, config, data.activeMonth, debtsSchedule);

  // Run stress tests
  const stressResults: StressResult[] = STRESS_SCENARIOS.map((scenario) => {
    const stressSc = {
      name: scenario.name,
      description: scenario.description,
      assetsStress: scenario.assetsStress,
      incomeStress: scenario.incomeStress,
      stressDurationMonths: scenario.stressDurationMonths,
    };
    return runStressProjection(base, config, stressSc, data.activeMonth, debtsSchedule);
  });

  return {
    base,
    preset,
    config,
    deterministic,
    monteCarlo,
    stressResults,
  };
}
