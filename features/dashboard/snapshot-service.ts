import { getDb } from '../../lib/db/client';
import type { DataScope } from '../../lib/domain/scope';

export type WealthSnapshotMetrics = {
  netWorthCents: number;
  liquidAssetsCents: number;
  investedAssetsCents: number;
  debtCents: number;
  incomeCents: number;
  expensesCents: number;
  savingsCents: number;
};

export type WealthHistoryPoint = WealthSnapshotMetrics & {
  month: string;
  cumulativeSavingsCents: number;
  capturedAt: string;
};

export type WealthHistory = {
  points: WealthHistoryPoint[];
  hasMissingMonths: boolean;
};

type WealthSnapshotRow = {
  month: string;
  net_worth_cents: number;
  liquid_assets_cents: number;
  invested_assets_cents: number;
  debt_cents: number;
  income_cents: number;
  expenses_cents: number;
  savings_cents: number;
  captured_at: string;
};

export function recordWealthSnapshot(
  scope: DataScope,
  month: string,
  metrics: WealthSnapshotMetrics
): void {
  const scopeId = scope.type === 'person' ? scope.personId : null;
  getDb()
    .prepare(
      `
      INSERT INTO wealth_snapshots (
        scope_type, scope_id, month, net_worth_cents, liquid_assets_cents,
        invested_assets_cents, debt_cents, income_cents, expenses_cents, savings_cents
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT DO UPDATE SET
        net_worth_cents = excluded.net_worth_cents,
        liquid_assets_cents = excluded.liquid_assets_cents,
        invested_assets_cents = excluded.invested_assets_cents,
        debt_cents = excluded.debt_cents,
        income_cents = excluded.income_cents,
        expenses_cents = excluded.expenses_cents,
        savings_cents = excluded.savings_cents,
        captured_at = CURRENT_TIMESTAMP
      `
    )
    .run(
      scope.type,
      scopeId,
      month,
      metrics.netWorthCents,
      metrics.liquidAssetsCents,
      metrics.investedAssetsCents,
      metrics.debtCents,
      metrics.incomeCents,
      metrics.expensesCents,
      metrics.savingsCents
    );
}

export function getWealthHistory(scope: DataScope, limit = 24): WealthHistory {
  const scopeId = scope.type === 'person' ? scope.personId : null;
  const rows = getDb()
    .prepare(
      `
      SELECT
        month, net_worth_cents, liquid_assets_cents, invested_assets_cents,
        debt_cents, income_cents, expenses_cents, savings_cents, captured_at
      FROM wealth_snapshots
      WHERE scope_type = ?
        AND ${scopeId === null ? 'scope_id IS NULL' : 'scope_id = ?'}
      ORDER BY month DESC
      LIMIT ?
      `
    )
    .all(
      ...(scopeId === null ? [scope.type, limit] : [scope.type, scopeId, limit])
    ) as WealthSnapshotRow[];

  let cumulativeSavingsCents = 0;
  const points = rows.reverse().map((row) => {
    cumulativeSavingsCents += row.savings_cents;
    return {
      month: row.month,
      netWorthCents: row.net_worth_cents,
      liquidAssetsCents: row.liquid_assets_cents,
      investedAssetsCents: row.invested_assets_cents,
      debtCents: row.debt_cents,
      incomeCents: row.income_cents,
      expensesCents: row.expenses_cents,
      savingsCents: row.savings_cents,
      cumulativeSavingsCents,
      capturedAt: row.captured_at,
    };
  });

  return {
    points,
    hasMissingMonths: points.some(
      (point, index) => index > 0 && nextMonth(points[index - 1].month) !== point.month
    ),
  };
}

function nextMonth(monthKey: string): string {
  const [year, month] = monthKey.split('-').map(Number);
  return new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 7);
}
