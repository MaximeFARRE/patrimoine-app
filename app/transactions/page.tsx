import { AppShell } from '@/components/app-shell';
import { getScopeSelectorData } from '@/features/scope/queries';
import { TransactionsPage } from '@/features/transactions/transactions-page';

export const dynamic = 'force-dynamic';

type PageProps = {
  searchParams: Promise<{
    accountId?: string;
    direction?: string;
    q?: string;
    scope?: string;
  }>;
};

export default async function Page({ searchParams }: PageProps) {
  const resolvedSearchParams = await searchParams;
  const scopeData = getScopeSelectorData(resolvedSearchParams.scope);

  return (
    <AppShell activeHref="/transactions" scopeData={scopeData}>
      <TransactionsPage
        scope={scopeData.activeScope}
        scopeValue={scopeData.activeValue}
        searchParams={resolvedSearchParams}
      />
    </AppShell>
  );
}
