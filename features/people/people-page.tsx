import { Users } from 'lucide-react';
import { AddPersonForm } from './add-person-form';
import { PersonRow } from './person-row';
import type { PersonListItem } from './queries';

export function PeoplePage({
  people,
  hideHeader = false,
}: {
  people: PersonListItem[];
  hideHeader?: boolean;
}) {
  const content = (
    <>
      {!hideHeader && (
        <header className="mb-7 flex flex-col gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-sm font-medium text-slate-500">Scopes familiaux</p>
            <h2 className="mt-1 text-3xl font-semibold tracking-normal text-slate-950">
              Personnes
            </h2>
          </div>
          <div className="flex items-center gap-2 text-sm text-slate-500">
            <Users aria-hidden="true" className="size-4" />
            <span>{people.length} personnes suivies</span>
          </div>
        </header>
      )}

      <section className="rounded-lg border border-slate-200 bg-white">
        <div className="border-b border-slate-100 px-5 py-4">
          <h3 className="text-lg font-semibold">Ajouter une personne</h3>
        </div>
        <AddPersonForm />
      </section>

      <section className="mt-6 rounded-lg border border-slate-200 bg-white">
        <div className="border-b border-slate-100 px-5 py-4">
          <h3 className="text-lg font-semibold">Liste des personnes</h3>
        </div>
        <div className="divide-y divide-slate-100">
          {people.map((person) => (
            <PersonRow key={person.id} person={person} />
          ))}
        </div>
      </section>
    </>
  );

  if (hideHeader) {
    return <div className="space-y-6">{content}</div>;
  }

  return <div className="px-5 py-5 lg:px-8 lg:py-7">{content}</div>;
}
