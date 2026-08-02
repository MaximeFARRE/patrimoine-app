import { formatEuros } from '@/lib/domain/format';
import type { LinxeaPreview } from '../linxea-import-types';

const dateFormatter = new Intl.DateTimeFormat('fr-FR', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

export function LinxeaImportPreview({ preview }: { preview: LinxeaPreview }) {
  return (
    <div className="mt-5 space-y-5 border-t border-slate-100 pt-5">
      <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
        <Metric label="Valeur du contrat" value={formatEuros(preview.totalValueCents)} />
        <Metric label="Supports" value={String(preview.positions.length)} />
        <Metric label="Opérations" value={String(preview.operations.length)} />
        <Metric label="Mouvements générés" value={String(preview.transactionCount)} />
        <Metric label="Déjà importés" value={String(preview.duplicateCount)} />
      </section>

      <section className="rounded-md border border-slate-200">
        <div className="border-b border-slate-100 px-4 py-3">
          <h4 className="text-sm font-semibold text-slate-950">Positions au relevé</h4>
        </div>
        <div className="divide-y divide-slate-100">
          {preview.positions.map((position) => (
            <div
              className="grid gap-2 px-4 py-3 text-sm md:grid-cols-[1fr_120px_150px] md:items-center"
              key={position.symbol}
            >
              <div className="min-w-0">
                <p className="truncate font-semibold text-slate-950">{position.name}</p>
                <p className="mt-1 text-xs text-slate-500">{position.symbol}</p>
              </div>
              <span className="text-slate-500">{formatQuantity(position.quantity)}</span>
              <span className="font-semibold text-slate-950 md:text-right">
                {formatEuros(position.valuationCents)}
              </span>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-md border border-slate-200">
        <div className="border-b border-slate-100 px-4 py-3">
          <h4 className="text-sm font-semibold text-slate-950">Historique détecté</h4>
        </div>
        <div className="divide-y divide-slate-100">
          {preview.operations.map((operation, index) => (
            <div
              className="grid gap-2 px-4 py-3 text-sm md:grid-cols-[120px_1fr_130px] md:items-center"
              key={`${operation.date}-${operation.label}-${index}`}
            >
              <span className="text-slate-500">
                {dateFormatter.format(new Date(`${operation.date}T00:00:00.000Z`))}
              </span>
              <div>
                <p className="font-semibold text-slate-950">{operation.label}</p>
                <p className="mt-1 text-xs text-slate-500">
                  {operation.legs.length} mouvement(s) de support
                </p>
              </div>
              <span className="font-medium text-slate-700 md:text-right">
                {formatEuros(Math.abs(operation.grossAmountCents))}
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md bg-slate-50 p-3">
      <p className="text-xs font-medium uppercase text-slate-500">{label}</p>
      <p className="mt-1 text-lg font-semibold text-slate-950">{value}</p>
    </div>
  );
}

function formatQuantity(value: number): string {
  return new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 5 }).format(value);
}
