export type InvestmentCashFlow = {
  date: string;
  amountCents: number;
};

export type InvestmentPerformance = {
  currentValueCents: number;
  netContributionsCents: number;
  gainCents: number;
  gainPercent: number | null;
  annualizedReturn: number | null;
  valuationDate: string;
};

export function computeInvestmentPerformance(
  currentValueCents: number,
  cashFlows: ReadonlyArray<InvestmentCashFlow>,
  valuationDate: string
): InvestmentPerformance {
  const netContributionsCents = cashFlows.reduce((sum, flow) => sum + flow.amountCents, 0);
  const gainCents = currentValueCents - netContributionsCents;

  return {
    currentValueCents,
    netContributionsCents,
    gainCents,
    gainPercent: netContributionsCents > 0 ? gainCents / netContributionsCents : null,
    annualizedReturn: calculateXirr(cashFlows, currentValueCents, valuationDate),
    valuationDate,
  };
}

function calculateXirr(
  cashFlows: ReadonlyArray<InvestmentCashFlow>,
  currentValueCents: number,
  valuationDate: string
): number | null {
  if (currentValueCents < 0 || cashFlows.length === 0) {
    return null;
  }

  const datedFlows = [
    ...cashFlows.map((flow) => ({ date: flow.date, value: -flow.amountCents })),
    { date: valuationDate, value: currentValueCents },
  ].sort((a, b) => a.date.localeCompare(b.date));

  if (!datedFlows.some((flow) => flow.value < 0) || !datedFlows.some((flow) => flow.value > 0)) {
    return null;
  }

  const firstDate = toUtcTime(datedFlows[0].date);
  if (firstDate === null || datedFlows.some((flow) => toUtcTime(flow.date) === null)) {
    return null;
  }

  const npv = (rate: number) =>
    datedFlows.reduce((sum, flow) => {
      const flowTime = toUtcTime(flow.date)!;
      const years = (flowTime - firstDate) / 86_400_000 / 365;
      return sum + flow.value / Math.pow(1 + rate, years);
    }, 0);

  let low = -0.9999;
  let high = 1;
  let lowValue = npv(low);
  let highValue = npv(high);

  while (Math.sign(lowValue) === Math.sign(highValue) && high < 1_000) {
    high *= 2;
    highValue = npv(high);
  }

  if (
    !Number.isFinite(lowValue) ||
    !Number.isFinite(highValue) ||
    Math.sign(lowValue) === Math.sign(highValue)
  ) {
    return null;
  }

  for (let iteration = 0; iteration < 120; iteration += 1) {
    const middle = (low + high) / 2;
    const middleValue = npv(middle);

    if (Math.abs(middleValue) < 0.01) {
      return middle;
    }

    if (Math.sign(middleValue) === Math.sign(lowValue)) {
      low = middle;
      lowValue = middleValue;
    } else {
      high = middle;
      highValue = middleValue;
    }
  }

  return (low + high) / 2;
}

function toUtcTime(value: string): number | null {
  const time = Date.parse(`${value.slice(0, 10)}T00:00:00.000Z`);
  return Number.isFinite(time) ? time : null;
}
