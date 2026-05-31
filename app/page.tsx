import { AppShell } from '@/components/app-shell';
import { DashboardPage } from '@/features/dashboard/dashboard-page';
import { getScopeSelectorData } from '@/features/scope/queries';

export const dynamic = 'force-dynamic';

type PageProps = {
  searchParams: Promise<{ scope?: string }>;
};

export default async function Home({ searchParams }: PageProps) {
  const scopeData = getScopeSelectorData((await searchParams).scope);

  return (
    <AppShell activeHref="/" scopeData={scopeData}>
      <DashboardPage scope={scopeData.activeScope} />
    </AppShell>
  );
}
