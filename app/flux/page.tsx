import { AppShell } from "@/components/app-shell";
import { CashflowPage } from "@/features/cashflow/cashflow-page";
import { getCashflowData } from "@/features/cashflow/queries";

export const dynamic = "force-dynamic";

export default async function Page() {
  const data = getCashflowData(12);

  return (
    <AppShell activeHref="/flux">
      <CashflowPage initialData={data} />
    </AppShell>
  );
}
