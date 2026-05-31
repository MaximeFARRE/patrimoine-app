import { AppShell } from '@/components/app-shell';
import { ProjectionsPage } from '@/features/projections/projections-page';
import { getProjectionsPageData } from '@/features/projections/queries';
import { getScopeSelectorData } from '@/features/scope/queries';
import { getDb } from '@/lib/db/client';

export const dynamic = 'force-dynamic';

type PageProps = {
  searchParams: Promise<{ scope?: string }>;
};

export default async function Page({ searchParams }: PageProps) {
  const scopeData = getScopeSelectorData((await searchParams).scope);
  const data = getProjectionsPageData(scopeData.activeScope, scopeData.activeLabel);
  const db = getDb();
  const loanWhere = scopeData.activeScope.type === 'person' ? 'AND person_id = ?' : '';
  const loanParams =
    scopeData.activeScope.type === 'person' ? [scopeData.activeScope.personId] : [];

  // Query all accounts of type 'loan' to allow linking credit details
  const loanAccounts = db
    .prepare(`SELECT id, name FROM accounts WHERE account_type = 'loan' ${loanWhere} ORDER BY name`)
    .all(...loanParams) as Array<{ id: number; name: string }>;

  return (
    <AppShell activeHref="/projections" scopeData={scopeData}>
      <ProjectionsPage initialData={data} loanAccounts={loanAccounts} />
    </AppShell>
  );
}
