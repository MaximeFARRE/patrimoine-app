import { AppShell } from '@/components/app-shell';
import { CashflowPage } from '@/features/cashflow/cashflow-page';
import { getCashflowData } from '@/features/cashflow/queries';
import { getDataQualityData } from '@/features/data-quality/queries';
import { getScopeSelectorData } from '@/features/scope/queries';

export const dynamic = 'force-dynamic';

type PageProps = {
  searchParams: Promise<{ months?: string; scope?: string }>;
};

export default async function Page({ searchParams }: PageProps) {
  const resolvedSearchParams = await searchParams;
  const monthsCount = resolvedSearchParams.months === '24' ? 24 : 12;
  const scopeData = getScopeSelectorData(resolvedSearchParams.scope);
  const data = getCashflowData(monthsCount, scopeData.activeScope);
  const dataQuality = getDataQualityData(scopeData.activeScope);

  return (
    <AppShell activeHref="/flux" scopeData={scopeData}>
      <CashflowPage dataQuality={dataQuality.summary} initialData={data} />
    </AppShell>
  );
}
