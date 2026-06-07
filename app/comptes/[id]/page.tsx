import { notFound } from 'next/navigation';

import { AppShell } from '@/components/app-shell';
import { AccountDetailPage } from '@/features/accounts/account-detail-page';
import { getAccountDetailPageData } from '@/features/accounts/queries';
import { getScopeSelectorData } from '@/features/scope/queries';

export const dynamic = 'force-dynamic';

interface PageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ scope?: string }>;
}

export default async function Page({ params, searchParams }: PageProps) {
  const { id } = await params;
  const scopeData = getScopeSelectorData((await searchParams).scope);
  const accountId = parseInt(id, 10);
  if (isNaN(accountId)) {
    notFound();
  }

  const data = getAccountDetailPageData(accountId, scopeData.activeScope);
  if (!data) {
    notFound();
  }

  return (
    <AppShell activeHref="/comptes" scopeData={scopeData}>
      <AccountDetailPage initialData={data} />
    </AppShell>
  );
}
