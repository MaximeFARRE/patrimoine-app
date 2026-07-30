import React from 'react';

export interface KpiCardProps {
  label: string;
  value: string;
  sub: React.ReactNode;
  icon: React.ReactNode;
}

export function KpiCard({ label, value, sub, icon }: KpiCardProps) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-5 flex justify-between items-start shadow-sm">
      <div className="space-y-1">
        <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">{label}</p>
        <p className="text-2xl font-bold text-slate-900 tracking-tight">{value}</p>
        <div className="text-xs text-slate-500 font-medium">{sub}</div>
      </div>
      <div className="bg-slate-50 p-2 rounded-lg border border-slate-100 shrink-0">{icon}</div>
    </div>
  );
}
