import { AppShell } from '@/components/app-shell';
import { getPeoplePageData } from '@/features/people/queries';
import { SettingsPage } from '@/features/settings/settings-page';
import { getScopeSelectorData } from '@/features/scope/queries';

export const dynamic = 'force-dynamic';

type PageProps = {
  searchParams: Promise<{
    scope?: string;
    tab?: string;
  }>;
};

export default async function Page({ searchParams }: PageProps) {
  const resolvedSearchParams = await searchParams;
  const scopeData = getScopeSelectorData(resolvedSearchParams.scope);
  const peopleData = getPeoplePageData();

  const tab = resolvedSearchParams.tab ?? 'membres';

  return (
    <AppShell activeHref="/parametres" scopeData={scopeData}>
      <SettingsPage
        tab={tab}
        scope={scopeData.activeScope}
        scopeValue={scopeData.activeValue}
        people={peopleData.people}
      />
    </AppShell>
  );
}
