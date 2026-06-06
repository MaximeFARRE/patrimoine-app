import {
  BarChart3,
  Building2,
  Database,
  Landmark,
  LineChart,
  PieChart,
  Users,
  Wallet,
} from 'lucide-react';
import Link from 'next/link';

const items = [
  { label: "Vue d'ensemble", icon: BarChart3, href: '/' },
  { label: 'Personnes', icon: Users, href: '/personnes' },
  { label: 'Comptes', icon: Wallet, href: '/comptes' },
  { label: 'Transactions', icon: PieChart, href: '/transactions' },
  { label: 'Flux', icon: PieChart, href: '/flux' },
  { label: 'Portefeuille', icon: Landmark, href: '/portefeuille' },
  { label: 'Actifs privés', icon: Building2, href: '/patrimoine' },
  { label: 'Projections', icon: LineChart, href: '/projections' },
  { label: 'Données', icon: Database, href: '/donnees' },
];

export function Nav({ activeHref, scopeValue }: { activeHref: string; scopeValue: string }) {
  return (
    <nav className="flex flex-col gap-1" aria-label="Navigation principale">
      {items.map((item) => {
        const Icon = item.icon;
        const isActive = item.href === activeHref;

        return (
          <Link
            className={`flex h-10 items-center gap-3 rounded-md px-3 text-left text-sm font-medium transition ${
              isActive
                ? 'bg-slate-950 text-white'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-950'
            }`}
            href={{ pathname: item.href, query: { scope: scopeValue } }}
            key={item.label}
          >
            <Icon aria-hidden="true" className="size-4" />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
