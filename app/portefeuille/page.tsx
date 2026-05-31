import { AppShell } from '@/components/app-shell';
import { getDataQualityData } from '@/features/data-quality/queries';
import { PortfolioPage } from '@/features/portfolio/portfolio-page';
import { getPortfolioPageData } from '@/features/portfolio/queries';

export const dynamic = 'force-dynamic';

export default async function Page() {
  const data = getPortfolioPageData();
  const dataQuality = getDataQualityData();

  return (
    <AppShell activeHref="/portefeuille">
      <PortfolioPage dataQuality={dataQuality.summary} initialData={data} />
    </AppShell>
  );
}
