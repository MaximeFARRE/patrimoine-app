import { AppShell } from '@/components/app-shell';
import { getPrivateAssetsPageData } from '@/features/private-assets/queries';
import { PrivateAssetsPage } from '@/features/private-assets/private-assets-page';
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
  const data = getPrivateAssetsPageData(scopeData.activeScope);

  return (
    <AppShell activeHref="/patrimoine" scopeData={scopeData}>
      <PrivateAssetsPage initialData={data} scopeData={scopeData} />
    </AppShell>
  );
}
