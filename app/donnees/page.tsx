import { AppShell } from '@/components/app-shell';
import { DataPage } from '@/features/imports/data-page';
import { getScopeSelectorData } from '@/features/scope/queries';

export const dynamic = 'force-dynamic';

type PageProps = {
  searchParams: Promise<{ scope?: string }>;
};

export default async function Page({ searchParams }: PageProps) {
  const scopeData = getScopeSelectorData((await searchParams).scope);

  return (
    <AppShell activeHref="/donnees" scopeData={scopeData}>
      <DataPage scope={scopeData.activeScope} />
    </AppShell>
  );
}
