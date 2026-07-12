export function SyncStep({
  active,
  done,
  label,
}: {
  active: boolean;
  done: boolean;
  label: string;
}) {
  return (
    <div
      className={`rounded-md border px-3 py-2 text-center text-xs font-semibold ${
        done
          ? 'border-emerald-100 bg-emerald-50 text-emerald-700'
          : active
            ? 'border-slate-300 bg-white text-slate-950'
            : 'border-slate-100 bg-slate-50 text-slate-400'
      }`}
    >
      {label}
    </div>
  );
}

export function PreviewMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md bg-slate-50 p-3">
      <p className="text-xs font-medium uppercase text-slate-500">{label}</p>
      <p className="mt-1 text-lg font-semibold text-slate-950">{value}</p>
    </div>
  );
}

export function formatSkippedReason(reason: string): string {
  if (reason.startsWith('unsupported_type:')) {
    const type = reason.replace('unsupported_type:', '');
    return `type non portefeuille "${type}"`;
  }

  const labels: Record<string, string> = {
    invalid_date: 'date invalide',
    missing_amount: 'montant manquant',
    missing_identifier: 'identifiant manquant',
    missing_quantity: 'quantité manquante',
    missing_required_columns: 'colonnes requises manquantes',
  };

  return labels[reason] ?? reason;
}
