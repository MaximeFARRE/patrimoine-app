import { AppShell } from '@/components/app-shell';
import { CashflowPage } from '@/features/cashflow/cashflow-page';
import { getCashflowData } from '@/features/cashflow/queries';
import { getDataQualityData } from '@/features/data-quality/queries';
import { getScopeSelectorData } from '@/features/scope/queries';

export const dynamic = 'force-dynamic';

type PageProps = {
  searchParams: Promise<{ scope?: string }>;
};

export default async function Page({ searchParams }: PageProps) {
  const scopeData = getScopeSelectorData((await searchParams).scope);
  const data = getCashflowData(12, scopeData.activeScope);
  const dataQuality = getDataQualityData(scopeData.activeScope);

  return (
    <AppShell activeHref="/flux" scopeData={scopeData}>
      <CashflowPage dataQuality={dataQuality.summary} initialData={data} />
    </AppShell>
  );
}
