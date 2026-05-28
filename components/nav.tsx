import { BarChart3, Database, Landmark, LineChart, PieChart, Wallet } from "lucide-react";

const items = [
  { label: "Vue d'ensemble", icon: BarChart3, active: true },
  { label: "Comptes", icon: Wallet },
  { label: "Flux", icon: PieChart },
  { label: "Portefeuille", icon: Landmark },
  { label: "Projections", icon: LineChart },
  { label: "Donnees", icon: Database },
];

export function Nav() {
  return (
    <nav className="flex flex-col gap-1" aria-label="Navigation principale">
      {items.map((item) => {
        const Icon = item.icon;

        return (
          <button
            className={`flex h-10 items-center gap-3 rounded-md px-3 text-left text-sm font-medium transition ${
              item.active
                ? "bg-slate-950 text-white"
                : "text-slate-600 hover:bg-slate-100 hover:text-slate-950"
            }`}
            key={item.label}
            type="button"
          >
            <Icon aria-hidden="true" className="size-4" />
            <span>{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
