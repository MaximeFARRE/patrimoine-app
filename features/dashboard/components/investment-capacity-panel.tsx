import { ArrowRight, BadgeEuro, CircleDollarSign, ReceiptText } from 'lucide-react';

import { formatEuros, formatPercent, formatSignedEuros } from '../../../lib/domain/format';
import type { InvestmentCapacitySummary } from '../../../lib/domain/investment-capacity';

export function InvestmentCapacityPanel({ capacity }: { capacity: InvestmentCapacitySummary }) {
  const period = capacity.trailingTwelveMonths;

  return (
    <div className="h-fit rounded-lg border border-slate-200 bg-white p-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h3 className="text-lg font-semibold">Capacité d’investissement</h3>
          <p className="mt-1 text-sm text-slate-500">
            Moyennes mensuelles observées, hors transferts et placements.
          </p>
        </div>
        <span className="text-xs font-medium text-slate-500">
          {capacity.coveredMonths}/12 mois observés
        </span>
      </div>

      <div className="mt-5 grid items-stretch gap-2 md:grid-cols-[1fr_auto_1fr_auto_1fr]">
        <FlowStep
          icon={<CircleDollarSign aria-hidden="true" className="size-4" />}
          label="Revenus"
          value={formatEuros(period.incomeCents)}
        />
        <ArrowRight
          aria-hidden="true"
          className="mx-auto size-4 self-center text-slate-300 max-md:rotate-90"
        />
        <FlowStep
          icon={<ReceiptText aria-hidden="true" className="size-4" />}
          label="Dépenses"
          value={formatEuros(period.expensesCents)}
        />
        <ArrowRight
          aria-hidden="true"
          className="mx-auto size-4 self-center text-slate-300 max-md:rotate-90"
        />
        <FlowStep
          icon={<BadgeEuro aria-hidden="true" className="size-4" />}
          label="Épargne disponible"
          value={formatSignedEuros(period.savingsCents)}
        />
      </div>

      <div className="mt-5 grid gap-4 border-t border-slate-100 pt-5 sm:grid-cols-3">
        <CompactMetric
          label="Taux d’épargne"
          value={period.savingsRate === null ? 'Non calculable' : formatPercent(period.savingsRate)}
        />
        <CompactMetric
          label="Liquidités disponibles"
          value={
            capacity.monthsOfExpensesCovered === null
              ? 'Non calculable'
              : `${capacity.monthsOfExpensesCovered.toLocaleString('fr-FR', {
                  maximumFractionDigits: 1,
                })} mois de dépenses`
          }
        />
        <CompactMetric
          label="Régularité sur 6 mois"
          value={`${capacity.positiveSavingsMonths}/${capacity.observedMonths} mois positifs`}
        />
      </div>

      <div className="mt-5 rounded-md bg-slate-50 px-4 py-3">
        {capacity.trend ? (
          <div className="grid gap-2 text-xs text-slate-600 sm:grid-cols-2">
            <p>
              Évolution de capacité :{' '}
              <strong className="text-slate-950">
                {formatSignedEuros(capacity.trend.savingsCents)}
              </strong>
            </p>
            <p>
              Revenus : <strong>{formatSignedPercent(capacity.trend.incomePercent)}</strong> ·
              Dépenses : <strong>{formatSignedPercent(capacity.trend.expensesPercent)}</strong>
            </p>
            <p>
              Taux d’épargne :{' '}
              <strong>{formatSignedPoints(capacity.trend.savingsRatePoints)}</strong>
            </p>
            <p>
              Mois déficitaires :{' '}
              <strong>
                {capacity.observedMonths - capacity.positiveSavingsMonths}/{capacity.observedMonths}
              </strong>
            </p>
          </div>
        ) : (
          <p className="text-xs text-slate-500">
            Comparaison trimestrielle indisponible : six mois consécutifs sont nécessaires.
          </p>
        )}
      </div>
    </div>
  );
}

function FlowStep({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="border-l-2 border-slate-200 py-2 pl-3">
      <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
        {icon}
        <span>{label}</span>
      </div>
      <p className="mt-2 text-xl font-semibold text-slate-950">{value}</p>
    </div>
  );
}

function CompactMetric({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className="mt-1 text-sm font-semibold text-slate-950">{value}</p>
    </div>
  );
}

function formatSignedPercent(value: number | null): string {
  return value === null ? 'Non calculable' : formatSignedNumber(value * 100, '%');
}

function formatSignedPoints(value: number | null): string {
  return value === null ? 'Non calculable' : formatSignedNumber(value, ' pt');
}

function formatSignedNumber(value: number, suffix: string): string {
  const formatted = Math.abs(value).toLocaleString('fr-FR', { maximumFractionDigits: 1 });
  return `${value >= 0 ? '+' : '-'}${formatted}${suffix}`;
}
