'use client';

import { Download, RotateCcw, ShieldCheck } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';

import { createBackupAction, restoreBackupAction } from './actions';
import type { BackupOverview } from './backup-service';

const dateFormatter = new Intl.DateTimeFormat('fr-FR', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

export function BackupPanel({ overview }: { overview: BackupOverview }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function createBackup() {
    setError(null);
    setMessage(null);
    startTransition(async () => {
      try {
        await createBackupAction();
        setMessage('Sauvegarde creee.');
        router.refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Sauvegarde impossible.');
      }
    });
  }

  return (
    <section className="mt-6 rounded-lg border border-slate-200 bg-white">
      <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h3 className="text-lg font-semibold">Sauvegardes locales</h3>
          <p className="mt-1 text-sm text-slate-500">
            Base: <span className="font-mono text-xs">{overview.databasePath}</span>
          </p>
          <p className="mt-1 text-sm text-slate-500">
            Dossier: <span className="font-mono text-xs">{overview.backupDirectory}</span>
          </p>
        </div>
        <button
          className="inline-flex h-10 items-center justify-center gap-2 rounded-md bg-slate-950 px-4 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
          disabled={isPending}
          onClick={createBackup}
          type="button"
        >
          <ShieldCheck aria-hidden="true" className="size-4" />
          Sauvegarder
        </button>
      </div>

      <div className="grid gap-3 border-b border-slate-100 px-5 py-4 md:grid-cols-2">
        <ExportLink href="/api/exports/accounts" label="Exporter les comptes" />
        <ExportLink href="/api/exports/transactions" label="Exporter les transactions" />
      </div>

      {message ? <p className="px-5 pt-4 text-sm font-medium text-emerald-700">{message}</p> : null}
      {error ? <p className="px-5 pt-4 text-sm font-medium text-red-700">{error}</p> : null}

      <div className="divide-y divide-slate-100">
        {overview.backups.length === 0 ? (
          <p className="px-5 py-4 text-sm text-slate-500">Aucune sauvegarde locale.</p>
        ) : (
          overview.backups.map((backup) => <BackupRow backup={backup} key={backup.filename} />)
        )}
      </div>
    </section>
  );
}

function BackupRow({ backup }: { backup: BackupOverview['backups'][number] }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState<string | null>(null);

  function restore() {
    const formData = new FormData();
    formData.append('filename', backup.filename);
    formData.append('confirmation', confirmation);
    setError(null);

    startTransition(async () => {
      try {
        await restoreBackupAction(formData);
        router.refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Restauration impossible.');
      }
    });
  }

  return (
    <div className="grid gap-3 px-5 py-4 text-sm xl:grid-cols-[1fr_120px_190px_260px_auto] xl:items-center">
      <div className="min-w-0">
        <p className="truncate font-semibold text-slate-950">{backup.filename}</p>
        <p className="mt-1 truncate font-mono text-xs text-slate-400">{backup.path}</p>
        {error ? <p className="mt-2 text-sm font-medium text-red-700">{error}</p> : null}
      </div>
      <span className="text-slate-500">{formatBytes(backup.sizeBytes)}</span>
      <span className="text-slate-500">{dateFormatter.format(new Date(backup.createdAt))}</span>
      <input
        className="h-10 rounded-md border border-slate-200 px-3 text-sm outline-none focus:border-slate-400"
        onChange={(event) => setConfirmation(event.target.value)}
        placeholder="Taper RESTAURER"
        type="text"
        value={confirmation}
      />
      <button
        className="inline-flex h-10 items-center justify-center gap-2 rounded-md border border-red-200 px-3 text-sm font-semibold text-red-700 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
        disabled={isPending || confirmation !== 'RESTAURER'}
        onClick={restore}
        type="button"
      >
        <RotateCcw aria-hidden="true" className="size-4" />
        Restaurer
      </button>
    </div>
  );
}

function ExportLink({ href, label }: { href: string; label: string }) {
  return (
    <a
      className="inline-flex h-10 items-center justify-center gap-2 rounded-md border border-slate-200 px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
      href={href}
    >
      <Download aria-hidden="true" className="size-4" />
      {label}
    </a>
  );
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} o`;
  }

  return `${(bytes / 1024).toFixed(1)} Ko`;
}
