'use client';

import { useState } from 'react';

import { formatEuros, formatPercent } from '@/lib/domain/format';

import type { PocketPerformance } from '../transparency-types';
import { PocketPerformanceChart } from './pocket-performance-chart';

function PerformanceValue({ value }: { value: number | null }) {
  if (value === null) return <span className="text-slate-400">Indisponible</span>;
  return (
    <span className={value >= 0 ? 'text-emerald-700' : 'text-rose-700'}>
      {value >= 0 ? '+' : ''}
      {formatPercent(value)}
    </span>
  );
}

export function PocketBenchmarkComparison({ pockets }: { pockets: PocketPerformance[] }) {
  const [selectedKey, setSelectedKey] = useState<string>(pockets[0]?.pocketKey ?? '');
  const pocket = pockets.find((item) => item.pocketKey === selectedKey) ?? pockets[0];

  if (!pocket) {
    return (
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="font-semibold text-slate-950">Analyse par poche</h2>
        <p className="mt-2 text-sm text-slate-500">Aucune poche comparable pour le moment.</p>
      </section>
    );
  }

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
        <div>
          <h2 className="font-semibold text-slate-950">Analyse par poche</h2>
          <p className="mt-1 text-xs text-slate-500">
            TWR des instruments affectés à la poche, comparé au benchmark économique correspondant.
          </p>
        </div>
        <select
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700"
          onChange={(event) => setSelectedKey(event.target.value)}
          value={pocket.pocketKey}
        >
          {pockets.map((item) => (
            <option key={item.pocketKey} value={item.pocketKey}>
              {item.label}
            </option>
          ))}
        </select>
      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg bg-slate-50 p-4">
          <p className="text-xs text-slate-500">Valeur de la poche</p>
          <p className="mt-1 text-lg font-bold text-slate-950">{formatEuros(pocket.valueCents)}</p>
          <p className="text-xs text-slate-500">{pocket.assetCount} instruments</p>
        </div>
        <div className="rounded-lg bg-slate-50 p-4">
          <p className="text-xs text-slate-500">TWR poche · origine</p>
          <p className="mt-1 text-lg font-bold">
            <PerformanceValue value={pocket.twrFromOrigin} />
          </p>
          <p className="text-xs text-slate-500">Hors effet des versements</p>
        </div>
        <div className="rounded-lg bg-slate-50 p-4">
          <p className="text-xs text-slate-500">{pocket.benchmarkLabel} · origine</p>
          <p className="mt-1 text-lg font-bold">
            <PerformanceValue value={pocket.benchmarkFromOrigin} />
          </p>
          <p className="text-xs text-slate-500">Série indicielle via proxy coté en EUR</p>
        </div>
        <div className="rounded-lg bg-slate-50 p-4">
          <p className="text-xs text-slate-500">Comparaison sur 12 mois</p>
          <p className="mt-1 text-sm font-semibold text-slate-800">
            Poche <PerformanceValue value={pocket.twr12Months} />
          </p>
          <p className="mt-1 text-sm font-semibold text-slate-800">
            Indice <PerformanceValue value={pocket.benchmark12Months} />
          </p>
        </div>
      </div>
      <PocketPerformanceChart pocket={pocket} />
    </section>
  );
}
