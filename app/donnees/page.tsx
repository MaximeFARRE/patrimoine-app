import { AppShell } from "@/components/app-shell";
import { DataPage } from "@/features/imports/data-page";

export const dynamic = "force-dynamic";

export default function Page() {
  return (
    <AppShell activeHref="/donnees">
      <DataPage />
    </AppShell>
  );
}
