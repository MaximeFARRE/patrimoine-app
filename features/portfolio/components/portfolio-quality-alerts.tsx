import { ShieldAlert } from 'lucide-react';

import type { DataQualitySummary } from '@/lib/domain/data-quality';

type PortfolioQualityIssues = DataQualitySummary['issues'];

export function PortfolioQualityBadge({ issues }: { issues: PortfolioQualityIssues }) {
  if (issues.length === 0) {
    return null;
  }

  return (
    <div className="flex items-center gap-2 rounded-lg bg-amber-50 border border-amber-200 px-3 py-1.5 text-xs text-amber-800">
      <ShieldAlert className="size-4 shrink-0" />
      <span>{issues.length} alerte(s) de qualité des données</span>
    </div>
  );
}

export function PortfolioQualitySummary({ issues }: { issues: PortfolioQualityIssues }) {
  if (issues.length === 0) {
    return null;
  }

  return (
    <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
      <p className="font-semibold">Données marché à vérifier</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {issues.map((issue) => (
          <span className="rounded-md bg-white/70 px-2 py-1 text-xs font-medium" key={issue.id}>
            {issue.title}: {issue.count}
          </span>
        ))}
      </div>
    </div>
  );
}

export function PortfolioQualityWarning({ issues }: { issues: PortfolioQualityIssues }) {
  if (issues.length === 0) {
    return null;
  }

  return (
    <div className="rounded-lg border border-amber-200 bg-amber-50 p-4">
      <h4 className="flex items-center gap-2 text-sm font-semibold text-amber-900">
        <ShieldAlert className="size-5 text-amber-700" />
        Attention : Données marché à vérifier
      </h4>
      <ul className="mt-2 list-inside list-disc text-xs text-amber-800 space-y-1">
        {issues.map((issue) => (
          <li key={issue.id}>{issue.description}</li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-amber-700">
        Rendez-vous dans l&apos;onglet <strong>Cours &amp; Devises</strong> pour renseigner
        manuellement le dernier prix de ces actifs.
      </p>
    </div>
  );
}
