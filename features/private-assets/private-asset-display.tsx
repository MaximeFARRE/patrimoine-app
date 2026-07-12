import { Briefcase, Building, Coins, TrendingUp } from 'lucide-react';

export function getPrivateAssetTypeLabel(type: string) {
  switch (type) {
    case 'real_estate':
      return 'Immobilier';
    case 'company':
      return 'Entreprise / Parts';
    case 'private_equity':
      return 'Private Equity';
    default:
      return type;
  }
}

export function getPrivateAssetIcon(type: string) {
  switch (type) {
    case 'real_estate':
      return <Building className="size-4 text-emerald-600" />;
    case 'company':
      return <Briefcase className="size-4 text-amber-600" />;
    case 'private_equity':
      return <TrendingUp className="size-4 text-indigo-600" />;
    default:
      return <Coins className="size-4 text-slate-600" />;
  }
}
