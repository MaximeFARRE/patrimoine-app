import type { PocketPerformance } from './transparency-types';

export const CHART_PERIODS = ['YTD', '6M', '1Y', '3Y', '5Y', 'MAX'] as const;

export type ChartPeriod = (typeof CHART_PERIODS)[number];
export type PocketChartPoint = PocketPerformance['chartPoints'][number];

export function getPeriodStartDate(latestDate: string, period: ChartPeriod): string | null {
  if (period === 'MAX') return null;
  const latest = new Date(`${latestDate}T00:00:00`);
  if (period === 'YTD') return `${latest.getFullYear()}-01-01`;

  const months = period === '6M' ? 6 : period === '1Y' ? 12 : period === '3Y' ? 36 : 60;
  latest.setMonth(latest.getMonth() - months);
  const year = latest.getFullYear();
  const month = String(latest.getMonth() + 1).padStart(2, '0');
  const day = String(latest.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function buildPeriodChartData(
  points: PocketChartPoint[],
  period: ChartPeriod
): PocketChartPoint[] {
  const latestDate = points.at(-1)?.date;
  if (!latestDate) return [];

  const startDate = getPeriodStartDate(latestDate, period);
  const selected = startDate ? points.filter((point) => point.date >= startDate) : points;
  const baseline = selected.find(
    (point) => point.portfolioIndex !== null && point.benchmarkIndex !== null
  );
  if (
    !baseline ||
    baseline.portfolioIndex === null ||
    baseline.portfolioIndex === 0 ||
    baseline.benchmarkIndex === null ||
    baseline.benchmarkIndex === 0
  ) {
    return selected;
  }
  const portfolioBaseline = baseline.portfolioIndex;
  const benchmarkBaseline = baseline.benchmarkIndex;

  return selected
    .filter((point) => point.date >= baseline.date)
    .map((point) => ({
      ...point,
      portfolioIndex:
        point.portfolioIndex === null ? null : (point.portfolioIndex / portfolioBaseline) * 100,
      benchmarkIndex:
        point.benchmarkIndex === null ? null : (point.benchmarkIndex / benchmarkBaseline) * 100,
    }));
}
