import { AppShell } from '@/components/app-shell';
import { AccountsPage } from '@/features/accounts/accounts-page';
import { getScopeSelectorData } from '@/features/scope/queries';

export const dynamic = 'force-dynamic';

type PageProps = {
  searchParams: Promise<{ scope?: string }>;
};

export default async function Page({ searchParams }: PageProps) {
  const scopeData = getScopeSelectorData((await searchParams).scope);

  return (
    <AppShell activeHref="/comptes" scopeData={scopeData}>
      <AccountsPage scope={scopeData.activeScope} scopeValue={scopeData.activeValue} />
    </AppShell>
  );
}
