export interface CreditParams {
  capitalCents: number;
  rateAnnual: number; // in % (e.g., 1.88)
  durationMonths: number;
  dateStart: string; // YYYY-MM-DD
  insuranceMonthlyCents: number;
}

export interface AmortizationRow {
  dateEcheance: string; // YYYY-MM-DD
  mensualiteCents: number;
  capitalAmortiCents: number;
  interetsCents: number;
  assuranceCents: number;
  crdCents: number;
  annee: number;
  mois: number;
}

function computeStandardMonthlyPayment(P: number, r: number, n: number): number {
  if (n <= 0) return 0;
  if (r === 0) return P / n;
  return P * (r / (1 - Math.pow(1 + r, -n)));
}

export function buildAmortizationSchedule(params: CreditParams): AmortizationRow[] {
  const P = params.capitalCents;
  const r_m = params.rateAnnual / 100.0 / 12.0;
  const n = params.durationMonths;
  const assurance = params.insuranceMonthlyCents;

  const startDate = new Date(params.dateStart);
  if (isNaN(startDate.getTime())) {
    throw new Error(`Invalid date format: ${params.dateStart}`);
  }

  const mensualiteCalc = computeStandardMonthlyPayment(P, r_m, n);
  const rows: AmortizationRow[] = [];
  let crd = P;

  for (let i = 1; i <= n; i++) {
    // Generate date offset by i - 1 months
    const dateEch = new Date(
      Date.UTC(startDate.getUTCFullYear(), startDate.getUTCMonth() + i - 1, 1)
    );
    const dateStr = dateEch.toISOString().slice(0, 10);
    const annee = dateEch.getUTCFullYear();
    const mois = dateEch.getUTCMonth() + 1;

    const interets = Math.round(crd * r_m);
    // Principal part is regular payment minus interest
    const principalPart = mensualiteCalc - interets;

    // Make sure we don't amortize more than remaining capital
    const capitalAmorti = Math.max(0, Math.min(Math.round(principalPart), crd));
    crd = Math.max(0, crd - capitalAmorti);

    // Total monthly payment is principal + interest + insurance
    const mensualite = capitalAmorti + interets + assurance;

    rows.push({
      dateEcheance: dateStr,
      mensualiteCents: mensualite,
      capitalAmortiCents: capitalAmorti,
      interetsCents: interets,
      assuranceCents: assurance,
      crdCents: crd,
      annee,
      mois,
    });
  }

  return rows;
}

/**
 * Returns the outstanding capital remaining (CRD) at a given reference month (YYYY-MM).
 */
export function getRemainingDebtAtDate(schedule: AmortizationRow[], dateRef: string): number {
  if (schedule.length === 0) return 0;

  const ref = dateRef.slice(0, 7); // YYYY-MM
  // Find the last installment date that is <= reference month
  const pastInstallments = schedule.filter((row) => row.dateEcheance.slice(0, 7) <= ref);
  if (pastInstallments.length > 0) {
    return pastInstallments[pastInstallments.length - 1].crdCents;
  }

  // If the reference date is before the start of the loan, the debt is the initial capital
  return schedule[0].crdCents + schedule[0].capitalAmortiCents;
}
