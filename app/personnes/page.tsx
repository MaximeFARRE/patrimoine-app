import { AppShell } from '@/components/app-shell';
import { getPeoplePageData } from '@/features/people/queries';
import { PeoplePage } from '@/features/people/people-page';
import { getScopeSelectorData } from '@/features/scope/queries';

export const dynamic = 'force-dynamic';

type PageProps = {
  searchParams: Promise<{
    scope?: string;
  }>;
};

export default async function Page({ searchParams }: PageProps) {
  const resolvedSearchParams = await searchParams;
  const scopeData = getScopeSelectorData(resolvedSearchParams.scope);
  const data = getPeoplePageData();

  return (
    <AppShell activeHref="/personnes" scopeData={scopeData}>
      <PeoplePage people={data.people} />
    </AppShell>
  );
}
