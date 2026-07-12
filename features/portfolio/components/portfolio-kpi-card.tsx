import type { ReactNode } from 'react';

interface PortfolioKpiCardProps {
  icon: ReactNode;
  label: string;
  value: ReactNode;
  detail: ReactNode;
}

export function PortfolioKpiCard({ icon, label, value, detail }: PortfolioKpiCardProps) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:shadow-md">
      <div className="flex items-center justify-between text-slate-500">
        <span className="text-sm font-medium">{label}</span>
        {icon}
      </div>
      <div className="mt-2 text-2xl font-bold text-slate-950">{value}</div>
      <div className="mt-1 text-xs text-slate-500">{detail}</div>
    </div>
  );
}
