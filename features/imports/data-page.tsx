import { AlertTriangle, CheckCircle2, CircleAlert, ShieldCheck } from 'lucide-react';

import { BackupPanel } from '@/features/backups/backup-panel';
import { getBackupsPageData } from '@/features/backups/queries';
import { getDataQualityData } from '@/features/data-quality/queries';
import {
  rollbackImportBatchAction,
  saveBankinCategoryMappingAction,
} from '@/features/imports/actions';
import { BankinImportClient } from '@/features/imports/bankin-import-client';
import { TrImportClient } from '@/features/imports/tr-import-client';
import { SyncMarketButton } from './sync-market-button';
import {
  getBankinCategoryMappings,
  getRecentImportBatches,
  getExistingAssets,
  type BankinCategoryMappingItem,
} from '@/features/imports/queries';
import type { DataQualityIssue, DataQualitySeverity } from '@/lib/domain/data-quality';
import type { DataScope } from '@/lib/domain/scope';

const dateFormatter = new Intl.DateTimeFormat('fr-FR', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

const dateOnlyFormatter = new Intl.DateTimeFormat('fr-FR', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
});

export function DataPage({
  scope,
  hideHeader = false,
}: {
  scope: DataScope;
  hideHeader?: boolean;
}) {
  const batches = getRecentImportBatches();
  const categoryMappings = getBankinCategoryMappings();
  const backups = getBackupsPageData();
  const dataQuality = getDataQualityData(scope);
  const assets = getExistingAssets();
  const { summary } = dataQuality;

  const content = (
    <>
      {!hideHeader && (
        <header className="mb-7 border-b border-slate-200 pb-5">
          <p className="text-sm font-medium text-slate-500">Imports et qualité</p>
          <h2 className="mt-1 text-3xl font-semibold tracking-normal text-slate-950">Données</h2>
        </header>
      )}

      <section
        className="grid gap-3 md:grid-cols-2 xl:grid-cols-4"
        aria-label="Qualité des données"
      >
        <QualityMetric label="Score qualité" value={`${summary.score}/100`} tone="strong" />
        <QualityMetric label="Alertes fortes" value={String(summary.highCount)} tone="high" />
        <QualityMetric
          label="Points à vérifier"
          value={String(summary.mediumCount)}
          tone="medium"
        />
        <QualityMetric label="Détails mineurs" value={String(summary.lowCount)} tone="low" />
      </section>

      {/* Synchroniser les cours */}
      <div className="mt-6">
        <SyncMarketButton />
      </div>

      <BackupPanel overview={backups} />

      <section className="mt-6 rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-col gap-2 border-b border-slate-100 px-5 py-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h3 className="text-lg font-semibold">Diagnostics</h3>
            <p className="mt-1 text-sm text-slate-500">
              Contrôle local au {dateOnlyFormatter.format(new Date(dataQuality.referenceDate))}
            </p>
          </div>
          <div className="flex items-center gap-2 text-sm font-medium text-slate-600">
            <ShieldCheck aria-hidden="true" className="size-4" />
            <span>{summary.issues.length} signalement(s)</span>
          </div>
        </div>
        <div className="divide-y divide-slate-100">
          {summary.issues.length === 0 ? (
            <div className="flex items-center gap-3 px-5 py-5 text-sm text-emerald-700">
              <CheckCircle2 aria-hidden="true" className="size-5" />
              <span>Aucun problème de qualité détecté sur les données locales.</span>
            </div>
          ) : (
            summary.issues.map((issue) => <QualityIssueRow issue={issue} key={issue.id} />)
          )}
        </div>
      </section>

      <div className="mt-6">
        <BankinImportClient scope={scope} />
      </div>

      <div className="mt-6">
        <TrImportClient assets={assets} scope={scope} />
      </div>

      <section className="mt-6 rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-col gap-2 border-b border-slate-100 px-5 py-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h3 className="text-lg font-semibold">Mapping des catégories Bankin</h3>
            <p className="mt-1 text-sm text-slate-500">
              Catégories détectées dans les imports et catégorie interne appliquée.
            </p>
          </div>
          <span className="text-sm font-medium text-slate-500">
            {categoryMappings.length} catégorie(s)
          </span>
        </div>
        <div className="divide-y divide-slate-100">
          {categoryMappings.length === 0 ? (
            <p className="px-5 py-4 text-sm text-slate-500">
              Importe un fichier Bankin pour détecter les catégories.
            </p>
          ) : (
            categoryMappings.map((mapping) => (
              <BankinCategoryMappingRow
                key={`${mapping.sourceParentCategory}-${mapping.sourceCategory}`}
                mapping={mapping}
              />
            ))
          )}
        </div>
      </section>

      <section className="mt-6 rounded-lg border border-slate-200 bg-white">
        <div className="border-b border-slate-100 px-5 py-4">
          <h3 className="text-lg font-semibold">Historique des imports</h3>
        </div>
        <div className="divide-y divide-slate-100">
          {batches.length === 0 ? (
            <p className="px-5 py-4 text-sm text-slate-500">Aucun import pour le moment.</p>
          ) : (
            batches.map((batch) => (
              <div
                className="grid gap-2 px-5 py-4 text-sm md:grid-cols-[120px_1fr_120px_110px_100px_auto] md:items-center"
                key={batch.id}
              >
                <span className="font-medium uppercase text-slate-500">{batch.source}</span>
                <span className="text-slate-950">{batch.filename}</span>
                <span className="text-slate-500">{batch.rowCount} lignes</span>
                <span className="text-slate-500">{formatBatchStatus(batch.status)}</span>
                <span className="text-slate-500">
                  {dateFormatter.format(new Date(batch.importedAt))}
                </span>
                {batch.status === 'committed' && batch.rowCount > 0 ? (
                  <form action={rollbackImportBatchAction}>
                    <input name="batchId" type="hidden" value={batch.id} />
                    <button
                      className="rounded-md border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-700 transition hover:bg-red-50"
                      type="submit"
                    >
                      Annuler
                    </button>
                  </form>
                ) : (
                  <span className="text-xs text-slate-400">--</span>
                )}
              </div>
            ))
          )}
        </div>
      </section>
    </>
  );

  if (hideHeader) {
    return <div className="space-y-6">{content}</div>;
  }

  return <div className="px-5 py-5 lg:px-8 lg:py-7">{content}</div>;
}

function BankinCategoryMappingRow({ mapping }: { mapping: BankinCategoryMappingItem }) {
  return (
    <div className="grid gap-3 px-5 py-4 text-sm xl:grid-cols-[1fr_180px_280px] xl:items-center">
      <div className="min-w-0">
        <p className="font-semibold text-slate-950">
          {mapping.sourceCategory || 'Catégorie sans libellé'}
        </p>
        <p className="mt-1 text-slate-500">
          {mapping.sourceParentCategory || 'Parent non renseigné'} - {mapping.transactionCount}{' '}
          opération(s)
        </p>
        <p className="mt-1 text-xs text-slate-400">Auto : {mapping.automaticCategory}</p>
      </div>
      <span className="rounded-md border border-slate-200 px-2 py-1 text-xs font-semibold text-slate-600 xl:w-fit">
        {mapping.id ? 'Personnalisé' : 'Automatique'}
      </span>
      <form action={saveBankinCategoryMappingAction} className="flex min-w-0 gap-2">
        <input name="sourceCategory" type="hidden" value={mapping.sourceCategory} />
        <input name="sourceParentCategory" type="hidden" value={mapping.sourceParentCategory} />
        <input
          aria-label={`Catégorie cible pour ${mapping.sourceCategory}`}
          className="min-w-0 flex-1 rounded-md border border-slate-200 px-3 py-2 text-sm text-slate-950 outline-none transition focus:border-slate-400"
          defaultValue={mapping.targetCategory}
          name="targetCategory"
        />
        <button
          className="rounded-md border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
          type="submit"
        >
          Enregistrer
        </button>
      </form>
    </div>
  );
}

function formatBatchStatus(status: string): string {
  if (status === 'rolled_back') {
    return 'Annulé';
  }

  if (status === 'committed') {
    return 'Importé';
  }

  return status;
}

function QualityMetric({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone: 'strong' | 'high' | 'medium' | 'low';
}) {
  const toneClass = {
    strong: 'border-slate-950',
    high: 'border-red-200',
    medium: 'border-amber-200',
    low: 'border-slate-200',
  }[tone];

  return (
    <div className={`rounded-lg border bg-white p-4 ${toneClass}`}>
      <p className="text-sm font-medium text-slate-500">{label}</p>
      <p className="mt-3 text-2xl font-semibold text-slate-950">{value}</p>
    </div>
  );
}

function QualityIssueRow({ issue }: { issue: DataQualityIssue }) {
  const Icon = issue.severity === 'high' ? CircleAlert : AlertTriangle;
  const severityLabel: Record<DataQualitySeverity, string> = {
    high: 'Priorité haute',
    medium: 'À vérifier',
    low: 'Information',
  };
  const severityClass: Record<DataQualitySeverity, string> = {
    high: 'bg-red-50 text-red-700 border-red-100',
    medium: 'bg-amber-50 text-amber-700 border-amber-100',
    low: 'bg-slate-50 text-slate-600 border-slate-100',
  };

  return (
    <div className="grid gap-3 px-5 py-4 md:grid-cols-[1fr_auto] md:items-center">
      <div className="flex min-w-0 gap-3">
        <Icon
          aria-hidden="true"
          className={`mt-0.5 size-5 shrink-0 ${
            issue.severity === 'high' ? 'text-red-600' : 'text-amber-600'
          }`}
        />
        <div className="min-w-0">
          <p className="font-semibold text-slate-950">{issue.title}</p>
          <p className="mt-1 text-sm text-slate-500">{issue.description}</p>
        </div>
      </div>
      <div className="flex items-center gap-2 md:justify-end">
        <span
          className={`rounded-md border px-2 py-1 text-xs font-semibold ${severityClass[issue.severity]}`}
        >
          {severityLabel[issue.severity]}
        </span>
        <span className="rounded-md bg-slate-100 px-2 py-1 text-xs font-semibold text-slate-600">
          {issue.count}
        </span>
      </div>
    </div>
  );
}
