import React from 'react';
import { Database, Users } from 'lucide-react';
import Link from 'next/link';

import { PeoplePage } from '@/features/people/people-page';
import { DataPage } from '@/features/imports/data-page';
import type { PersonListItem } from '@/features/people/queries';
import type { DataScope } from '@/lib/domain/scope';

type SettingsPageProps = {
  tab: string;
  scope: DataScope;
  scopeValue: string;
  people: PersonListItem[];
};

export function SettingsPage({ tab, scope, scopeValue, people }: SettingsPageProps) {
  const activeTab = tab === 'donnees' ? 'donnees' : 'membres';

  const tabItemClass = (isActive: boolean) =>
    `flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-medium transition-colors ${
      isActive
        ? 'border-slate-950 text-slate-950 font-semibold'
        : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-700'
    }`;

  return (
    <div className="px-5 py-5 lg:px-8 lg:py-7">
      {/* Premium Header */}
      <header className="mb-6 flex flex-col gap-2 border-b border-slate-200 pb-5">
        <div>
          <p className="text-sm font-medium text-slate-500">Pilotage & Préférences</p>
          <h2 className="mt-1 text-3xl font-semibold tracking-normal text-slate-950">Paramètres</h2>
          <p className="mt-1 text-sm text-slate-500">
            Gérez les membres de votre famille, vos imports de données bancaires, sauvegardes et
            configurations locales.
          </p>
        </div>
      </header>

      {/* Tabs Navigation */}
      <div className="border-b border-slate-200">
        <nav className="-mb-px flex gap-4" aria-label="Onglets de paramètres">
          <Link
            href={{ pathname: '/parametres', query: { scope: scopeValue, tab: 'membres' } }}
            className={tabItemClass(activeTab === 'membres')}
          >
            <Users className="size-4" />
            <span>Membres du foyer</span>
          </Link>
          <Link
            href={{ pathname: '/parametres', query: { scope: scopeValue, tab: 'donnees' } }}
            className={tabItemClass(activeTab === 'donnees')}
          >
            <Database className="size-4" />
            <span>Données & Imports</span>
          </Link>
        </nav>
      </div>

      {/* Tab Panel Content */}
      <div className="mt-6">
        {activeTab === 'membres' ? (
          <PeoplePage people={people} hideHeader />
        ) : (
          <DataPage scope={scope} hideHeader />
        )}
      </div>
    </div>
  );
}
