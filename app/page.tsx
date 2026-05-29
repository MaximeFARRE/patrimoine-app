import { AppShell } from "@/components/app-shell";
import { DashboardPage } from "@/features/dashboard/dashboard-page";

export const dynamic = "force-dynamic";

export default function Home() {
  return (
    <AppShell activeHref="/">
      <DashboardPage />
    </AppShell>
  );
}
