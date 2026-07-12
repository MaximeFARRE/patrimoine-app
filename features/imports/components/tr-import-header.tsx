import { Upload } from 'lucide-react';

interface TrImportHeaderProps {
  connectionLabel: string;
  isConnected: boolean;
  isStatusChecked: boolean;
}

export function TrImportHeader({
  connectionLabel,
  isConnected,
  isStatusChecked,
}: TrImportHeaderProps) {
  return (
    <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
      <div className="flex items-center gap-2">
        <Upload aria-hidden="true" className="size-5 text-slate-500" />
        <h3 className="text-lg font-semibold text-slate-900">Trade Republic Connect</h3>
      </div>
      {isStatusChecked && (
        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
              isConnected
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-100'
                : 'bg-slate-50 text-slate-600 border border-slate-200'
            }`}
          >
            <span
              className={`size-1.5 rounded-full ${isConnected ? 'bg-emerald-500' : 'bg-slate-400'}`}
            />
            {connectionLabel}
          </span>
        </div>
      )}
    </div>
  );
}
