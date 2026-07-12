import { Building } from 'lucide-react';

export function PrivateAssetsHeader({
  activeLabel,
  assetCount,
}: {
  activeLabel: string;
  assetCount: number;
}) {
  return (
    <header className="mb-7 flex flex-col gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-end lg:justify-between">
      <div>
        <p className="text-sm font-medium text-slate-500">{activeLabel} · Patrimoine non coté</p>
        <h2 className="mt-1 text-3xl font-semibold tracking-normal text-slate-950">
          Actifs privés
        </h2>
      </div>
      <div className="flex items-center gap-2 text-sm text-slate-500">
        <Building className="size-4" />
        <span>{assetCount} actifs enregistrés</span>
      </div>
    </header>
  );
}
