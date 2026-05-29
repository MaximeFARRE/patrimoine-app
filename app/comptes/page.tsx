import { AppShell } from "@/components/app-shell";
import { AccountsPage } from "@/features/accounts/accounts-page";

export const dynamic = "force-dynamic";

export default function Page() {
  return (
    <AppShell activeHref="/comptes">
      <AccountsPage />
    </AppShell>
  );
}
