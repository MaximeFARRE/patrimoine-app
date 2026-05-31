import { AppShell } from '@/components/app-shell';
import { getDataQualityData } from '@/features/data-quality/queries';
import { PortfolioPage } from '@/features/portfolio/portfolio-page';
import { getPortfolioPageData } from '@/features/portfolio/queries';
import { getScopeSelectorData } from '@/features/scope/queries';

export const dynamic = 'force-dynamic';

type PageProps = {
  searchParams: Promise<{ scope?: string }>;
};

export default async function Page({ searchParams }: PageProps) {
  const scopeData = getScopeSelectorData((await searchParams).scope);
  const data = getPortfolioPageData(scopeData.activeScope);
  const dataQuality = getDataQualityData(scopeData.activeScope);

  return (
    <AppShell activeHref="/portefeuille" scopeData={scopeData}>
      <PortfolioPage dataQuality={dataQuality.summary} initialData={data} />
    </AppShell>
  );
}
