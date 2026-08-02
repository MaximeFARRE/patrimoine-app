import type { TransactionPageItem } from '../transactions/queries';

export type SharingPerson = { id: number; displayName: string };
export type SharingCredit = { id: number; name: string };

export function PersonSelect({
  defaultValue,
  label,
  name,
  people,
}: {
  defaultValue: number;
  label: string;
  name: string;
  people: SharingPerson[];
}) {
  return (
    <label className="block text-sm font-medium text-slate-700">
      {label}
      <select
        className="mt-1 h-10 w-full rounded-md border px-3"
        defaultValue={defaultValue}
        name={name}
      >
        {people.map((person) => (
          <option key={person.id} value={person.id}>
            {person.displayName}
          </option>
        ))}
      </select>
    </label>
  );
}

export function RuleFields({
  creditAccounts,
  matchCount,
  transaction,
}: {
  creditAccounts: SharingCredit[];
  matchCount: number | null;
  transaction: TransactionPageItem;
}) {
  return (
    <div className="space-y-3 rounded-md bg-slate-50 p-3">
      <input
        className="h-10 w-full rounded-md border px-3 text-sm"
        defaultValue={transaction.label}
        name="ruleName"
        placeholder="Nom de la règle"
      />
      <select className="h-10 w-full rounded-md border px-3 text-sm" name="creditAccountId">
        <option value="">Aucun crédit associé</option>
        {creditAccounts.map((account) => (
          <option key={account.id} value={account.id}>
            {account.name}
          </option>
        ))}
      </select>
      {matchCount !== null && (
        <label className="flex gap-2 text-sm">
          <input defaultChecked name="backfill" type="checkbox" />
          Appliquer aussi aux {matchCount} opération(s) reconnue(s)
        </label>
      )}
    </div>
  );
}
