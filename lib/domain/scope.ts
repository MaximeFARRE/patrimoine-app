export type DataScope = { type: 'family' } | { type: 'person'; personId: number };

export type ScopeOption = {
  label: string;
  value: string;
};

export type ScopeSelectorData = {
  activeScope: DataScope;
  activeValue: string;
  activeLabel: string;
  options: ScopeOption[];
};

export function parseScopeValue(value: string | undefined): DataScope {
  if (!value || value === 'family') {
    return { type: 'family' };
  }

  const match = /^person:(\d+)$/.exec(value);
  if (!match) {
    return { type: 'family' };
  }

  return { type: 'person', personId: Number(match[1]) };
}

export function scopeToValue(scope: DataScope): string {
  return scope.type === 'family' ? 'family' : `person:${scope.personId}`;
}

export function scopePersonWhere(
  scope: DataScope,
  columnName: string
): {
  params: number[];
  sql: string;
} {
  if (scope.type === 'family') {
    return { sql: '', params: [] };
  }

  return { sql: `${columnName} = ?`, params: [scope.personId] };
}
