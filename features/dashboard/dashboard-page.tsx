import { ArrowDownRight, ArrowUpRight, BadgeEuro, CircleDollarSign } from "lucide-react";

import { getDashboardData } from "@/features/dashboard/queries";
import { formatEuros, formatSignedEuros } from "@/lib/domain/format";

const formatter = new Intl.DateTimeFormat("fr-FR", {
  day: "2-digit",
  month: "short",
  year: "numeric",
});

export function DashboardPage() {
  const data = getDashboardData();
  const { summary } = data;

  return (
    <div className="px-5 py-5 lg:px-8 lg:py-7">
      <header className="mb-7 flex flex-col gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-sm font-medium text-slate-500">{data.personName}</p>
          <h2 className="mt-1 text-3xl font-semibold tracking-normal text-slate-950">Vue ensemble</h2>
        </div>
        <div className="flex items-center gap-2 text-sm text-slate-500">
          <BadgeEuro aria-hidden="true" className="size-4" />
          <span>Periode active: {data.month}</span>
        </div>
      </header>

      <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-4" aria-label="Indicateurs principaux">
        <Metric label="Patrimoine net" value={formatEuros(summary.netWorthCents)} tone="strong" />
        <Metric label="Liquidites" value={formatEuros(summary.liquidAssetsCents)} />
        <Metric label="Actifs investis" value={formatEuros(summary.investedAssetsCents)} />
        <Metric label="Dette restante" value={formatEuros(summary.debtCents)} tone="warning" />
      </section>

      <section className="mt-6 grid gap-6 xl:grid-cols-[1fr_380px]">
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="mb-5 flex items-center justify-between gap-4">
            <div>
              <h3 className="text-lg font-semibold">Flux du mois</h3>
              <p className="mt-1 text-sm text-slate-500">Synthese basee sur les transactions locales.</p>
            </div>
            <CircleDollarSign aria-hidden="true" className="size-5 text-slate-400" />
          </div>

          <div className="grid gap-3 md:grid-cols-3">
            <FlowMetric icon="in" label="Entrees" value={formatEuros(summary.monthInflowCents)} />
            <FlowMetric icon="out" label="Sorties" value={formatEuros(summary.monthOutflowCents)} />
            <FlowMetric icon="net" label="Epargne" value={formatSignedEuros(summary.monthSavingsCents)} />
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <h3 className="text-lg font-semibold">Dernieres operations</h3>
          <div className="mt-4 divide-y divide-slate-100">
            {data.recentTransactions.map((transaction) => (
              <div className="flex items-center justify-between gap-4 py-3" key={`${transaction.bookedAt}-${transaction.label}`}>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-950">{transaction.label}</p>
                  <p className="mt-1 text-xs text-slate-500">
                    {formatter.format(new Date(transaction.bookedAt))} · {transaction.category}
                  </p>
                </div>
                <p
                  className={`shrink-0 text-sm font-semibold ${
                    transaction.direction === "inflow" ? "text-emerald-700" : "text-slate-700"
                  }`}
                >
                  {transaction.direction === "inflow"
                    ? formatSignedEuros(transaction.amountCents)
                    : formatSignedEuros(-transaction.amountCents)}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

function Metric({ label, value, tone = "default" }: { label: string; value: string; tone?: "default" | "strong" | "warning" }) {
  const toneClass =
    tone === "strong" ? "border-slate-950" : tone === "warning" ? "border-amber-300" : "border-slate-200";

  return (
    <div className={`rounded-lg border bg-white p-4 ${toneClass}`}>
      <p className="text-sm font-medium text-slate-500">{label}</p>
      <p className="mt-3 text-2xl font-semibold text-slate-950">{value}</p>
    </div>
  );
}

function FlowMetric({ icon, label, value }: { icon: "in" | "out" | "net"; label: string; value: string }) {
  const Icon = icon === "in" ? ArrowUpRight : icon === "out" ? ArrowDownRight : BadgeEuro;

  return (
    <div className="rounded-md border border-slate-100 bg-slate-50 p-4">
      <div className="mb-3 flex items-center gap-2 text-sm font-medium text-slate-500">
        <Icon aria-hidden="true" className="size-4" />
        <span>{label}</span>
      </div>
      <p className="text-xl font-semibold text-slate-950">{value}</p>
    </div>
  );
}
