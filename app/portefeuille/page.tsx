import { AppShell } from '@/components/app-shell';
import { PortfolioPage } from '@/features/portfolio/portfolio-page';
import { getPortfolioPageData } from '@/features/portfolio/queries';

export const dynamic = 'force-dynamic';

export default async function Page() {
  const data = getPortfolioPageData();

  return (
    <AppShell activeHref="/portefeuille">
      <PortfolioPage initialData={data} />
    </AppShell>
  );
}
