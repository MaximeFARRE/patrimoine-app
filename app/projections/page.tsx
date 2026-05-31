import { AppShell } from "@/components/app-shell";
import { ProjectionsPage } from "@/features/projections/projections-page";
import { getProjectionsPageData } from "@/features/projections/queries";
import { getDb } from "@/lib/db/client";

export const dynamic = "force-dynamic";

export default async function Page() {
  const data = getProjectionsPageData();
  const db = getDb();
  
  // Query all accounts of type 'loan' to allow linking credit details
  const loanAccounts = db
    .prepare("SELECT id, name FROM accounts WHERE account_type = 'loan' ORDER BY name")
    .all() as Array<{ id: number; name: string }>;

  return (
    <AppShell activeHref="/projections">
      <ProjectionsPage initialData={data} loanAccounts={loanAccounts} />
    </AppShell>
  );
}
