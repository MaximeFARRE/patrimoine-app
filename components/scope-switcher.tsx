import Link from 'next/link';

import type { ScopeSelectorData } from '@/lib/domain/scope';

export function ScopeSwitcher({
  activeHref,
  scopeData,
}: {
  activeHref: string;
  scopeData: ScopeSelectorData;
}) {
  return (
    <div className="mt-6 border-t border-slate-100 pt-5">
      <p className="mb-2 text-xs font-semibold uppercase text-slate-500">Vue active</p>
      <div className="flex flex-col gap-1">
        {scopeData.options.map((option) => {
          const isActive = option.value === scopeData.activeValue;

          return (
            <Link
              className={`rounded-md px-3 py-2 text-sm font-medium transition ${
                isActive
                  ? 'bg-slate-100 text-slate-950'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-950'
              }`}
              href={{ pathname: activeHref, query: { scope: option.value } }}
              key={option.value}
            >
              {option.label}
            </Link>
          );
        })}
      </div>
    </div>
  );
}
