import { Building } from 'lucide-react';

export function PrivateAssetsEmptyState() {
  return (
    <div className="rounded-lg border border-dashed border-slate-300 p-8 text-center text-slate-500 bg-white">
      <Building className="size-8 text-slate-400 mx-auto mb-2" />
      <p className="font-semibold text-slate-800">Aucun actif privé</p>
      <p className="text-sm mt-1">
        Enregistrez vos biens immobiliers, entreprises ou investissements en Private Equity dans le
        panneau de droite.
      </p>
    </div>
  );
}
