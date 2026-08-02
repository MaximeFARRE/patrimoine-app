'use client';

import { useState } from 'react';

import { saveSharingPairAction } from './actions';
import type { SharingPerson } from './sharing-form-fields';

export function SharingPairForm({ people }: { people: SharingPerson[] }) {
  const [error, setError] = useState<string | null>(null);

  async function submit(formData: FormData) {
    setError(null);
    try {
      await saveSharingPairAction(
        Number(formData.get('personAId')),
        Number(formData.get('personBId'))
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Impossible d’enregistrer le duo.');
    }
  }

  return (
    <section className="mt-6 rounded-lg border border-indigo-200 bg-indigo-50 p-5">
      <p className="text-sm font-medium text-indigo-700">Entre nous</p>
      <h3 className="mt-1 text-xl font-semibold text-slate-950">Configurer le duo de partage</h3>
      <p className="mt-1 text-sm text-slate-600">
        Ce choix est fait une seule fois et limite les règles et le compteur à ces deux personnes.
      </p>
      <form action={submit} className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
        <PairSelect
          defaultValue={people[0]?.id}
          label="Première personne"
          name="personAId"
          people={people}
        />
        <PairSelect
          defaultValue={people[1]?.id}
          label="Deuxième personne"
          name="personBId"
          people={people}
        />
        <button
          className="h-10 rounded-md bg-slate-950 px-4 text-sm font-medium text-white"
          type="submit"
        >
          Enregistrer le duo
        </button>
      </form>
      {error && <p className="mt-3 text-sm text-red-700">{error}</p>}
    </section>
  );
}

function PairSelect({
  label,
  name,
  people,
  defaultValue,
}: {
  defaultValue?: number;
  label: string;
  name: string;
  people: SharingPerson[];
}) {
  return (
    <label className="text-sm font-medium text-slate-700">
      {label}
      <select
        className="mt-1 block h-10 min-w-48 rounded-md border bg-white px-3"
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
