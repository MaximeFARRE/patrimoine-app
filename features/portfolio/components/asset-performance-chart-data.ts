import type { AssetPerformanceSeries } from '../asset-performance-comparison';

export function buildChartData(series: AssetPerformanceSeries[]) {
  const pointsByDate = new Map<number, Record<string, number>>();

  for (const item of series) {
    for (const point of item.points) {
      const timestamp = Date.parse(`${point.date}T00:00:00Z`);
      const row = pointsByDate.get(timestamp) ?? { timestamp };
      row[`asset-${item.assetId}`] = point.performance;
      pointsByDate.set(timestamp, row);
    }
  }

  return [...pointsByDate.values()].sort((left, right) => left.timestamp - right.timestamp);
}

export function formatAxisDate(value: number) {
  return new Intl.DateTimeFormat('fr-FR', {
    month: 'short',
    year: '2-digit',
    timeZone: 'UTC',
  }).format(value);
}

export function formatFullDate(value: number) {
  return new Intl.DateTimeFormat('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(value);
}
