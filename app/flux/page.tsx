import { AppShell } from '@/components/app-shell';
import { CashflowPage } from '@/features/cashflow/cashflow-page';
import { getCashflowData } from '@/features/cashflow/queries';
import { getDataQualityData } from '@/features/data-quality/queries';

export const dynamic = 'force-dynamic';

export default async function Page() {
  const data = getCashflowData(12);
  const dataQuality = getDataQualityData();

  return (
    <AppShell activeHref="/flux">
      <CashflowPage dataQuality={dataQuality.summary} initialData={data} />
    </AppShell>
  );
}
