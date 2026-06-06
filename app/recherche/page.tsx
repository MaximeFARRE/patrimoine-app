import { AppShell } from '@/components/app-shell';
import { getScopeSelectorData } from '@/features/scope/queries';
import { getSearchPageData } from '@/features/search/queries';
import { SearchPage } from '@/features/search/search-page';

export const dynamic = 'force-dynamic';

type PageProps = {
  searchParams: Promise<{
    q?: string;
    scope?: string;
  }>;
};

export default async function Page({ searchParams }: PageProps) {
  const resolvedSearchParams = await searchParams;
  const scopeData = getScopeSelectorData(resolvedSearchParams.scope);
  const data = getSearchPageData(
    { q: resolvedSearchParams.q },
    scopeData.activeScope,
    scopeData.activeValue
  );

  return (
    <AppShell activeHref="/recherche" scopeData={scopeData}>
      <SearchPage data={data} scopeValue={scopeData.activeValue} />
    </AppShell>
  );
}
