'use client';

import { AlertTriangle, ArrowRightLeft, Landmark, Tags, Upload } from 'lucide-react';
import type { ReactNode } from 'react';
import { useMemo, useState } from 'react';

import { formatEuros } from '@/lib/domain/format';
import { InlineError } from '@/components/inline-error';
import type { DataScope } from '@/lib/domain/scope';

type AccountDecision = {
  action: 'create' | 'map' | 'ignore';
  accountId?: number;
  accountName?: string;
  accountType?: string;
  institution?: string;
  currency?: string;
};

type ImportDecisions = {
  accounts: Record<string, AccountDecision>;
  categories: Record<string, string>;
  acceptTransferGroups: string[];
};

type PreviewResponse = {
  parsed: number;
  skipped: number;
  accounts: string[];
  categories: string[];
  summary: {
    format: 'csv' | 'json';
    fromDate: string | null;
    toDate: string | null;
    accountCount: number;
    categoryCount: number;
    transactionCount: number;
    currencyCount: number;
    certainDuplicateCount: number;
    probableDuplicateCount: number;
    transferCandidateCount: number;
  };
  accountCandidates: Array<{
    key: string;
    sourceAccountId: string | null;
    accountName: string;
    accountType: string | null;
    currency: string;
    balanceCents: number | null;
    transactionCount: number;
    mappedAccountId: number | null;
    mappedAccountName: string | null;
    defaultAction: 'create' | 'map';
  }>;
  existingAccounts: Array<{
    id: number;
    personId: number;
    personName: string;
    name: string;
    institution: string | null;
    currency: string;
    accountType: string;
  }>;
  categoryCandidates: Array<{
    key: string;
    sourceCategoryId: string | null;
    sourceParentCategory: string;
    sourceCategory: string;
    targetCategory: string;
    automaticCategory: string;
    sankeyGroup: string;
    transactionCount: number;
    amountCents: number;
    isExcludedFromCashflow: boolean;
  }>;
  duplicateCandidates: Array<{
    kind: 'certain' | 'probable';
    reason: string;
    count: number;
    sample: Array<TransactionPreview>;
  }>;
  transferCandidates: Array<{
    groupId: string;
    kind: 'internal_transfer' | 'investment_flow';
    confidence: 'high' | 'medium';
    amountCents: number;
    sample: Array<TransactionPreview>;
  }>;
  sample: Array<TransactionPreview>;
  error?: string;
};

type TransactionPreview = {
  date: string;
  amountCents: number;
  direction: 'inflow' | 'outflow';
  description: string;
  accountName: string;
  finalCategory: string;
};

type ImportResponse = PreviewResponse & {
  batchId: number;
  inserted: number;
  duplicates: number;
};

export function BankinImportClient({ scope }: { scope: DataScope }) {
  const scopedPersonId = scope.type === 'person' ? scope.personId : null;
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [decisions, setDecisions] = useState<ImportDecisions>({
    accounts: {},
    categories: {},
    acceptTransferGroups: [],
  });
  const [result, setResult] = useState<ImportResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  const ignoredAccounts = useMemo(
    () =>
      Object.values(decisions.accounts).filter((decision) => decision.action === 'ignore').length,
    [decisions.accounts]
  );

  async function previewFile() {
    await sendFile('/api/imports/bankin/preview', (response) => {
      const nextPreview = response as PreviewResponse;
      setPreview(nextPreview);
      setResult(null);
      setDecisions(buildDefaultDecisions(nextPreview));
    });
  }

  async function importFile() {
    await sendFile('/api/imports/bankin/commit', (response) => {
      setResult(response as ImportResponse);
      window.location.reload();
    });
  }

  async function sendFile(
    endpoint: string,
    onSuccess: (response: PreviewResponse | ImportResponse) => void
  ) {
    if (!file) {
      setError('Choisis un fichier Bankin JSON ou CSV.');
      return;
    }

    setError(null);
    setIsBusy(true);
    const formData = new FormData();
    formData.append('file', file);
    if (scopedPersonId) {
      formData.append('personId', String(scopedPersonId));
    }
    if (endpoint.endsWith('/commit')) {
      formData.append('decisions', JSON.stringify(decisions));
    }

    try {
      const response = await fetch(endpoint, { method: 'POST', body: formData });
      const payload = (await response.json()) as PreviewResponse | ImportResponse;

      if (!response.ok || payload.error) {
        setError(payload.error ?? 'Import impossible');
        return;
      }

      onSuccess(payload);
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <div className="rounded-lg border border-slate-200 bg-white">
      <div className="flex flex-col gap-2 border-b border-slate-100 px-5 py-4 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-2">
          <Upload aria-hidden="true" className="size-5 text-slate-500" />
          <h3 className="text-lg font-semibold">Assistant Bankin</h3>
        </div>
        {preview ? (
          <span className="text-sm font-medium text-slate-500">
            {preview.summary.format.toUpperCase()} - {preview.summary.transactionCount} opération(s)
          </span>
        ) : null}
      </div>

      <div className="p-5">
        <div className="grid gap-3 md:grid-cols-[1fr_auto_auto]">
          <input
            accept=".json,.csv,application/json,text/csv"
            className="rounded-md border border-slate-200 px-3 py-2 text-sm"
            onChange={(event) => {
              setFile(event.target.files?.[0] ?? null);
              setPreview(null);
              setResult(null);
              setError(null);
            }}
            type="file"
          />
          <button
            className="rounded-md border border-slate-200 px-4 py-2 text-sm font-medium"
            disabled={isBusy}
            onClick={previewFile}
            type="button"
          >
            Aperçu
          </button>
          <button
            className="rounded-md bg-slate-950 px-4 py-2 text-sm font-medium text-white disabled:bg-slate-400"
            disabled={isBusy || !preview}
            onClick={importFile}
            type="button"
          >
            Importer
          </button>
        </div>

        <InlineError message={error} />
        {result ? (
          <p className="mt-3 text-sm font-medium text-emerald-700">
            {result.inserted} transactions importées, {result.duplicates} ligne(s) ignorée(s).
          </p>
        ) : null}

        {preview ? (
          <div className="mt-5 space-y-5 border-t border-slate-100 pt-5">
            <SummaryPanel preview={preview} ignoredAccounts={ignoredAccounts} />
            <AccountsPanel decisions={decisions} preview={preview} setDecisions={setDecisions} />
            <CategoriesPanel decisions={decisions} preview={preview} setDecisions={setDecisions} />
            <ReviewPanel decisions={decisions} preview={preview} setDecisions={setDecisions} />
            <SamplePanel preview={preview} />
          </div>
        ) : null}
      </div>
    </div>
  );
}

function SummaryPanel({
  preview,
  ignoredAccounts,
}: {
  preview: PreviewResponse;
  ignoredAccounts: number;
}) {
  return (
    <section className="grid gap-3 md:grid-cols-4">
      <PreviewMetric label="Période" value={formatPeriod(preview)} />
      <PreviewMetric label="Comptes" value={String(preview.summary.accountCount)} />
      <PreviewMetric label="Catégories Bankin" value={String(preview.summary.categoryCount)} />
      <PreviewMetric
        label="À surveiller"
        value={String(
          preview.summary.certainDuplicateCount +
            preview.summary.probableDuplicateCount +
            preview.summary.transferCandidateCount +
            ignoredAccounts
        )}
      />
    </section>
  );
}

function AccountsPanel({
  preview,
  decisions,
  setDecisions,
}: {
  preview: PreviewResponse;
  decisions: ImportDecisions;
  setDecisions: (value: ImportDecisions) => void;
}) {
  return (
    <section className="rounded-md border border-slate-200">
      <SectionHeader icon={<Landmark className="size-4" />} title="Comptes et institutions" />
      <div className="divide-y divide-slate-100">
        {preview.accountCandidates.map((account) => {
          const decision = decisions.accounts[account.key];
          return (
            <div
              className="grid gap-3 px-4 py-3 text-sm xl:grid-cols-[1fr_150px_180px_180px]"
              key={account.key}
            >
              <div className="min-w-0">
                <p className="font-semibold text-slate-950">{account.accountName}</p>
                <p className="mt-1 text-xs text-slate-500">
                  {account.transactionCount} opération(s) - {account.accountType ?? 'type inconnu'}{' '}
                  - {account.currency}
                </p>
                {account.mappedAccountName ? (
                  <p className="mt-1 text-xs text-emerald-700">
                    Déjà associé à {account.mappedAccountName}
                  </p>
                ) : null}
              </div>
              <select
                className="rounded-md border border-slate-200 px-2 py-2"
                onChange={(event) =>
                  setDecisions(
                    updateAccountDecision(decisions, account.key, {
                      ...decision,
                      action: event.target.value as AccountDecision['action'],
                    })
                  )
                }
                value={decision?.action ?? account.defaultAction}
              >
                <option value="create">Créer</option>
                <option value="map">Associer</option>
                <option value="ignore">Ignorer</option>
              </select>
              <select
                className="rounded-md border border-slate-200 px-2 py-2"
                disabled={(decision?.action ?? account.defaultAction) !== 'map'}
                onChange={(event) =>
                  setDecisions(
                    updateAccountDecision(decisions, account.key, {
                      ...decision,
                      action: 'map',
                      accountId: Number(event.target.value),
                    })
                  )
                }
                value={decision?.accountId ?? account.mappedAccountId ?? ''}
              >
                <option value="">Compte local</option>
                {preview.existingAccounts.map((existing) => (
                  <option key={existing.id} value={existing.id}>
                    {existing.personName} -{' '}
                    {existing.institution ? `${existing.institution} - ` : ''}
                    {existing.name}
                  </option>
                ))}
              </select>
              <input
                className="rounded-md border border-slate-200 px-2 py-2"
                onChange={(event) =>
                  setDecisions(
                    updateAccountDecision(decisions, account.key, {
                      ...decision,
                      action: decision?.action ?? account.defaultAction,
                      institution: event.target.value,
                    })
                  )
                }
                placeholder="Institution"
                value={decision?.institution ?? ''}
              />
            </div>
          );
        })}
      </div>
    </section>
  );
}

function CategoriesPanel({
  preview,
  decisions,
  setDecisions,
}: {
  preview: PreviewResponse;
  decisions: ImportDecisions;
  setDecisions: (value: ImportDecisions) => void;
}) {
  return (
    <section className="rounded-md border border-slate-200">
      <SectionHeader icon={<Tags className="size-4" />} title="Catégories et Sankey" />
      <div className="max-h-[420px] divide-y divide-slate-100 overflow-auto">
        {preview.categoryCandidates.map((category) => (
          <div
            className="grid gap-3 px-4 py-3 text-sm xl:grid-cols-[1fr_170px_220px_130px]"
            key={category.key}
          >
            <div className="min-w-0">
              <p className="font-semibold text-slate-950">
                {category.sourceParentCategory || 'Parent inconnu'} -{' '}
                {category.sourceCategory || 'Catégorie inconnue'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {category.transactionCount} opération(s), {formatEuros(category.amountCents)}
              </p>
            </div>
            <span className="rounded-md border border-slate-200 px-2 py-2 text-xs font-semibold text-slate-600">
              {category.sankeyGroup}
            </span>
            <input
              className="rounded-md border border-slate-200 px-2 py-2"
              onChange={(event) =>
                setDecisions({
                  ...decisions,
                  categories: {
                    ...decisions.categories,
                    [category.key]: event.target.value,
                  },
                })
              }
              value={decisions.categories[category.key] ?? category.targetCategory}
            />
            <span className="text-xs font-medium text-slate-500">
              {category.isExcludedFromCashflow ? 'Hors cashflow' : 'Cashflow'}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}

function ReviewPanel({
  preview,
  decisions,
  setDecisions,
}: {
  preview: PreviewResponse;
  decisions: ImportDecisions;
  setDecisions: (value: ImportDecisions) => void;
}) {
  return (
    <section className="grid gap-4 lg:grid-cols-2">
      <div className="rounded-md border border-slate-200">
        <SectionHeader icon={<AlertTriangle className="size-4" />} title="Doublons" />
        <div className="divide-y divide-slate-100">
          {preview.duplicateCandidates.length === 0 ? (
            <p className="px-4 py-3 text-sm text-slate-500">Aucun doublon détecté.</p>
          ) : (
            preview.duplicateCandidates.map((duplicate, index) => (
              <div className="px-4 py-3 text-sm" key={`${duplicate.kind}-${index}`}>
                <p className="font-semibold text-slate-950">
                  {duplicate.kind === 'certain' ? 'Certain' : 'Probable'} - {duplicate.reason}
                </p>
                <p className="mt-1 text-xs text-slate-500">{duplicate.count} ligne(s)</p>
              </div>
            ))
          )}
        </div>
      </div>
      <div className="rounded-md border border-slate-200">
        <SectionHeader icon={<ArrowRightLeft className="size-4" />} title="Transferts" />
        <div className="divide-y divide-slate-100">
          {preview.transferCandidates.length === 0 ? (
            <p className="px-4 py-3 text-sm text-slate-500">Aucun transfert candidat.</p>
          ) : (
            preview.transferCandidates.map((transfer) => (
              <label
                className="flex items-center justify-between gap-3 px-4 py-3 text-sm"
                key={transfer.groupId}
              >
                <span>
                  <span className="block font-semibold text-slate-950">
                    {transfer.kind === 'internal_transfer' ? 'Transfert interne' : 'Flux placement'}
                  </span>
                  <span className="text-xs text-slate-500">
                    {formatEuros(transfer.amountCents)} - {transfer.confidence}
                  </span>
                </span>
                <input
                  checked={decisions.acceptTransferGroups.includes(transfer.groupId)}
                  onChange={(event) => {
                    const nextGroups = event.target.checked
                      ? [...decisions.acceptTransferGroups, transfer.groupId]
                      : decisions.acceptTransferGroups.filter((id) => id !== transfer.groupId);
                    setDecisions({ ...decisions, acceptTransferGroups: nextGroups });
                  }}
                  type="checkbox"
                />
              </label>
            ))
          )}
        </div>
      </div>
    </section>
  );
}

function SamplePanel({ preview }: { preview: PreviewResponse }) {
  return (
    <section className="rounded-md border border-slate-200">
      <SectionHeader title="Échantillon" />
      <div className="divide-y divide-slate-100">
        {preview.sample.map((row) => (
          <div
            className="grid gap-2 px-4 py-3 text-sm md:grid-cols-[100px_1fr_160px_140px]"
            key={row.date + row.description + row.amountCents}
          >
            <span className="text-slate-500">{row.date}</span>
            <span className="font-medium text-slate-950">
              {row.description || row.finalCategory}
            </span>
            <span className="text-slate-500">{row.accountName}</span>
            <span className={row.direction === 'inflow' ? 'text-emerald-700' : 'text-slate-700'}>
              {row.direction === 'inflow' ? '+' : '-'}
              {formatEuros(row.amountCents)}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}

function SectionHeader({ icon, title }: { icon?: ReactNode; title: string }) {
  return (
    <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-3">
      {icon ? <span className="text-slate-500">{icon}</span> : null}
      <h4 className="text-sm font-semibold text-slate-950">{title}</h4>
    </div>
  );
}

function PreviewMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md bg-slate-50 p-3">
      <p className="text-xs font-medium uppercase text-slate-500">{label}</p>
      <p className="mt-1 text-lg font-semibold text-slate-950">{value}</p>
    </div>
  );
}

function buildDefaultDecisions(preview: PreviewResponse): ImportDecisions {
  return {
    accounts: Object.fromEntries(
      preview.accountCandidates.map((account) => [
        account.key,
        {
          action: account.defaultAction,
          accountId: account.mappedAccountId ?? undefined,
          accountName: account.accountName,
          accountType: account.accountType ?? 'checking',
          institution: account.mappedAccountName
            ? undefined
            : inferInstitution(account.accountName),
          currency: account.currency,
        },
      ])
    ),
    categories: Object.fromEntries(
      preview.categoryCandidates.map((category) => [category.key, category.targetCategory])
    ),
    acceptTransferGroups: preview.transferCandidates
      .filter((transfer) => transfer.confidence === 'high')
      .map((transfer) => transfer.groupId),
  };
}

function updateAccountDecision(
  decisions: ImportDecisions,
  key: string,
  decision: AccountDecision
): ImportDecisions {
  return {
    ...decisions,
    accounts: {
      ...decisions.accounts,
      [key]: decision,
    },
  };
}

function inferInstitution(accountName: string): string {
  if (/pocket|bankin/i.test(accountName)) {
    return 'Bankin';
  }
  return '';
}

function formatPeriod(preview: PreviewResponse): string {
  if (!preview.summary.fromDate || !preview.summary.toDate) {
    return 'Non connue';
  }
  return `${preview.summary.fromDate} - ${preview.summary.toDate}`;
}
