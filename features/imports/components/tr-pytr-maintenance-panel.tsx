import { CheckCircle2, RefreshCw, Settings } from 'lucide-react';

interface TrPytrMaintenancePanelProps {
  onUpdatePytr: () => void;
  pytrVersion: string;
  updateMessage: string | null;
  updatingPytr: boolean;
}

export function TrPytrMaintenancePanel({
  onUpdatePytr,
  pytrVersion,
  updateMessage,
  updatingPytr,
}: TrPytrMaintenancePanelProps) {
  return (
    <div className="mt-8 border-t border-slate-150 pt-6">
      <details className="rounded-lg bg-slate-50 p-4 border border-slate-100">
        <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-semibold text-slate-900">
          <Settings className="size-4 text-slate-500" />
          Maintenance pytr
        </summary>
        <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5">
            <div>
              <p className="text-xs text-slate-500 mt-1">
                Version installée localement :{' '}
                <strong className="font-mono text-slate-700">
                  {pytrVersion || 'Recherche...'}
                </strong>
              </p>
              {updateMessage && (
                <p className="text-[11px] font-medium text-emerald-700 mt-1 flex items-center gap-1">
                  <CheckCircle2 className="size-3" />
                  {updateMessage}
                </p>
              )}
            </div>
          </div>
          <button
            className="flex items-center justify-center gap-2 rounded-md border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 shrink-0"
            disabled={updatingPytr}
            onClick={onUpdatePytr}
            type="button"
          >
            <RefreshCw className={`size-3 ${updatingPytr ? 'animate-spin' : ''}`} />
            Mettre à jour pytr
          </button>
        </div>
      </details>
    </div>
  );
}
