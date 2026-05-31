import { notFound } from 'next/navigation';

import { AppShell } from '@/components/app-shell';
import { AccountDetailPage } from '@/features/accounts/account-detail-page';
import { getAccountDetailPageData } from '@/features/accounts/queries';

export const dynamic = 'force-dynamic';

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function Page({ params }: PageProps) {
  const { id } = await params;
  const accountId = parseInt(id, 10);
  if (isNaN(accountId)) {
    notFound();
  }

  const data = getAccountDetailPageData(accountId);
  if (!data) {
    notFound();
  }

  return (
    <AppShell activeHref="/comptes">
      <AccountDetailPage initialData={data} />
    </AppShell>
  );
}
