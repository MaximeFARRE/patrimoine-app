import React, { useState } from 'react';
import { Calculator, Landmark, Trash2 } from 'lucide-react';
import { formatEuros } from '../../../lib/domain/format';

export interface CreditFormProps {
  personId: number;
  loanAccounts: Array<{ id: number; name: string }>;
  credits: Array<{
    account_id: number;
    capital_cents: number;
    rate_annual: number;
    duration_months: number;
    date_start: string;
    insurance_monthly_cents: number;
    account_name: string;
  }>;
  onSaveCredit: (params: {
    accountId: number;
    capitalCents: number;
    rateAnnual: number;
    durationMonths: number;
    dateStart: string;
    insuranceMonthlyCents: number;
  }) => Promise<void>;
  onDeleteCredit: (accountId: number) => Promise<void>;
  isPending: boolean;
}

export function CreditForm({
  loanAccounts,
  credits,
  onSaveCredit,
  onDeleteCredit,
  isPending,
}: CreditFormProps) {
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

  const handleSubmit = async () => {
    if (!selectedLoanAccountId) return;
    try {
      await onSaveCredit({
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
    } catch {
      // Handled by caller
    }
  };

  return (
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
                  Capital emprunté (€)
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
                  Taux nominal annuel (%)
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
                  Date de début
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
                  Assurance/mois (€)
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
              onClick={handleSubmit}
              disabled={isPending || !creditCapital || !creditRate || !creditDuration}
              className="w-full rounded-md bg-indigo-600 hover:bg-indigo-700 text-white font-semibold py-2 text-sm shadow-sm transition disabled:opacity-50 cursor-pointer text-center"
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
          <h3 className="text-lg font-semibold">Crédits enregistrés</h3>
        </div>

        <div className="divide-y divide-slate-100">
          {credits.length === 0 ? (
            <p className="text-xs text-slate-500 py-2">
              Aucun contrat de crédit configuré. Le moteur applique une dette fixe par défaut.
            </p>
          ) : (
            credits.map((cr) => (
              <div key={cr.account_id} className="flex justify-between items-center py-3">
                <div>
                  <div className="font-semibold text-slate-900 text-sm">{cr.account_name}</div>
                  <div className="text-xs text-slate-500 mt-1">
                    Capital : {formatEuros(cr.capital_cents)} · Taux : {cr.rate_annual}% ·{' '}
                    {cr.duration_months} mois (début : {cr.date_start})
                  </div>
                </div>
                <button
                  onClick={() => onDeleteCredit(cr.account_id)}
                  disabled={isPending}
                  className="text-slate-400 hover:text-rose-600 transition p-1 cursor-pointer disabled:opacity-50"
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
  );
}
