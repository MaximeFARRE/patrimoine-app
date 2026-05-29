import { AppShell } from "@/components/app-shell";
import { TransactionsPage } from "@/features/transactions/transactions-page";

export const dynamic = "force-dynamic";

type PageProps = {
  searchParams: Promise<{
    accountId?: string;
    direction?: string;
    q?: string;
  }>;
};

export default async function Page({ searchParams }: PageProps) {
  return (
    <AppShell activeHref="/transactions">
      <TransactionsPage searchParams={await searchParams} />
    </AppShell>
  );
}
