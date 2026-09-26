import { describe, expect, it } from 'vitest';

import { buildPeriodChartData, getPeriodStartDate } from './pocket-performance-periods';

const points = [
  { date: '2023-01-31', portfolioIndex: 100, benchmarkIndex: 100 },
  { date: '2025-12-31', portfolioIndex: 150, benchmarkIndex: 130 },
  { date: '2026-03-31', portfolioIndex: 165, benchmarkIndex: 140 },
  { date: '2026-09-24', portfolioIndex: 180, benchmarkIndex: 150 },
];

describe('pocket performance periods', () => {
  it('derives rolling period starts from the latest available point', () => {
    expect(getPeriodStartDate('2026-09-24', 'YTD')).toBe('2026-01-01');
    expect(getPeriodStartDate('2026-09-24', '6M')).toBe('2026-03-24');
    expect(getPeriodStartDate('2026-09-24', '1Y')).toBe('2025-09-24');
    expect(getPeriodStartDate('2026-09-24', 'MAX')).toBeNull();
  });

  it('filters a selected period and rebases both series to 100', () => {
    const result = buildPeriodChartData(points, '1Y');

    expect(result.map((point) => point.date)).toEqual(['2025-12-31', '2026-03-31', '2026-09-24']);
    expect(result[0]).toMatchObject({ portfolioIndex: 100, benchmarkIndex: 100 });
    expect(result[1].portfolioIndex).toBeCloseTo(110);
    expect(result[1].benchmarkIndex).toBeCloseTo(14000 / 130);
    expect(result[2].portfolioIndex).toBeCloseTo(120);
    expect(result[2].benchmarkIndex).toBeCloseTo(15000 / 130);
  });

  it('keeps the full series with MAX while rebasing from its first common point', () => {
    expect(buildPeriodChartData(points, 'MAX')[0]).toEqual({
      date: '2023-01-31',
      portfolioIndex: 100,
      benchmarkIndex: 100,
    });
  });
});
