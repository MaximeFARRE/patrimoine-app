import { getDb } from '../../lib/db/client';
import { migrateDatabase } from '../../lib/db/migrations';
import {
  parseScopeValue,
  scopeToValue,
  type DataScope,
  type ScopeSelectorData,
} from '../../lib/domain/scope';

type PersonRow = {
  id: number;
  display_name: string;
};

export function getScopeSelectorData(scopeValue: string | undefined): ScopeSelectorData {
  migrateDatabase();
  const people = getDb()
    .prepare('SELECT id, display_name FROM persons ORDER BY display_name, id')
    .all() as PersonRow[];

  const requestedScope = parseScopeValue(scopeValue);
  const activeScope = resolveAvailableScope(requestedScope, people);
  const activeValue = scopeToValue(activeScope);

  const options = [
    { label: 'Famille complète', value: 'family' },
    ...people.map((person) => ({
      label: person.display_name,
      value: scopeToValue({ type: 'person', personId: person.id }),
    })),
  ];

  return {
    activeScope,
    activeValue,
    activeLabel: getScopeLabel(activeScope, people),
    options,
  };
}

function resolveAvailableScope(scope: DataScope, people: PersonRow[]): DataScope {
  if (scope.type === 'family') {
    return scope;
  }

  return people.some((person) => person.id === scope.personId) ? scope : { type: 'family' };
}

function getScopeLabel(scope: DataScope, people: PersonRow[]): string {
  if (scope.type === 'family') {
    return 'Famille complète';
  }

  return people.find((person) => person.id === scope.personId)?.display_name ?? 'Personne';
}
