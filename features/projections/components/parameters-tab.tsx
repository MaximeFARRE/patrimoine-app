import React from 'react';
import { Settings2 } from 'lucide-react';
import type { ProjectionPreset } from '../../../lib/domain/projections';

export interface ParametersTabProps {
  selectedPresetKey: 'pessimiste' | 'realiste' | 'optimiste';
  activePreset: ProjectionPreset;
  handleParamChange: (
    preset: string,
    field: keyof Omit<ProjectionPreset, 'preset'>,
    val: number
  ) => void;
  handleSavePreset: (presetKey: 'pessimiste' | 'realiste' | 'optimiste') => void;
  isPending: boolean;
  saveSuccess: string | null;
}

export function ParametersTab({
  selectedPresetKey,
  activePreset,
  handleParamChange,
  handleSavePreset,
  isPending,
  saveSuccess,
}: ParametersTabProps) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-5 lg:p-6 h-fit shadow-sm">
      <div className="flex items-center gap-2 border-b border-slate-100 pb-3 mb-4">
        <Settings2 className="size-5 text-slate-500" />
        <h3 className="text-lg font-semibold">Paramètres du scénario : {selectedPresetKey}</h3>
      </div>

      {saveSuccess && (
        <div className="mb-4 bg-emerald-50 text-emerald-800 text-xs font-semibold px-3 py-2 rounded-md border border-emerald-200">
          {saveSuccess}
        </div>
      )}

      <div className="space-y-4">
        <h4 className="text-xs font-bold uppercase text-slate-400 tracking-wider">
          Rendements Attendus (% / an)
        </h4>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="text-xs font-medium text-slate-500 block mb-1">Liquidités</label>
            <input
              type="number"
              step="0.1"
              value={activePreset.returnLiquiditesPct}
              onChange={(e) =>
                handleParamChange(
                  selectedPresetKey,
                  'returnLiquiditesPct',
                  parseFloat(e.target.value) || 0
                )
              }
              className="w-full rounded-md border border-slate-200 px-3 py-1.5 text-sm text-slate-900 focus:border-slate-950 focus:outline-none"
            />
          </div>
          <div>
            <label className="text-xs font-medium text-slate-500 block mb-1">Bourse</label>
            <input
              type="number"
              step="0.1"
              value={activePreset.returnBoursePct}
              onChange={(e) =>
                handleParamChange(
                  selectedPresetKey,
                  'returnBoursePct',
                  parseFloat(e.target.value) || 0
                )
              }
              className="w-full rounded-md border border-slate-200 px-3 py-1.5 text-sm text-slate-900 focus:border-slate-950 focus:outline-none"
            />
          </div>
          <div>
            <label className="text-xs font-medium text-slate-500 block mb-1">Immobilier</label>
            <input
              type="number"
              step="0.1"
              value={activePreset.returnImmobilierPct}
              onChange={(e) =>
                handleParamChange(
                  selectedPresetKey,
                  'returnImmobilierPct',
                  parseFloat(e.target.value) || 0
                )
              }
              className="w-full rounded-md border border-slate-200 px-3 py-1.5 text-sm text-slate-900 focus:border-slate-950 focus:outline-none"
            />
          </div>
          <div>
            <label className="text-xs font-medium text-slate-500 block mb-1">Private Equity</label>
            <input
              type="number"
              step="0.1"
              value={activePreset.returnPePct}
              onChange={(e) =>
                handleParamChange(selectedPresetKey, 'returnPePct', parseFloat(e.target.value) || 0)
              }
              className="w-full rounded-md border border-slate-200 px-3 py-1.5 text-sm text-slate-900 focus:border-slate-950 focus:outline-none"
            />
          </div>
          <div>
            <label className="text-xs font-medium text-slate-500 block mb-1">Entreprises</label>
            <input
              type="number"
              step="0.1"
              value={activePreset.returnEntreprisesPct}
              onChange={(e) =>
                handleParamChange(
                  selectedPresetKey,
                  'returnEntreprisesPct',
                  parseFloat(e.target.value) || 0
                )
              }
              className="w-full rounded-md border border-slate-200 px-3 py-1.5 text-sm text-slate-900 focus:border-slate-950 focus:outline-none"
            />
          </div>
        </div>

        <h4 className="text-xs font-bold uppercase text-slate-400 tracking-wider pt-2">
          Volatilités Attendues (% / an)
        </h4>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="text-xs font-medium text-slate-500 block mb-1">Bourse Vol.</label>
            <input
              type="number"
              step="0.1"
              value={activePreset.volBoursePct}
              onChange={(e) =>
                handleParamChange(
                  selectedPresetKey,
                  'volBoursePct',
                  parseFloat(e.target.value) || 0
                )
              }
              className="w-full rounded-md border border-slate-200 px-3 py-1.5 text-sm text-slate-900 focus:border-slate-950 focus:outline-none"
            />
          </div>
          <div>
            <label className="text-xs font-medium text-slate-500 block mb-1">PE Vol.</label>
            <input
              type="number"
              step="0.1"
              value={activePreset.volPePct}
              onChange={(e) =>
                handleParamChange(selectedPresetKey, 'volPePct', parseFloat(e.target.value) || 0)
              }
              className="w-full rounded-md border border-slate-200 px-3 py-1.5 text-sm text-slate-900 focus:border-slate-950 focus:outline-none"
            />
          </div>
        </div>

        <h4 className="text-xs font-bold uppercase text-slate-400 tracking-wider pt-2">
          Macroéconomie
        </h4>
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="text-xs font-medium text-slate-500 block mb-1">Inflation %</label>
            <input
              type="number"
              step="0.1"
              value={activePreset.inflationPct}
              onChange={(e) =>
                handleParamChange(
                  selectedPresetKey,
                  'inflationPct',
                  parseFloat(e.target.value) || 0
                )
              }
              className="w-full rounded-md border border-slate-200 px-3 py-1.5 text-sm text-slate-900 focus:border-slate-950 focus:outline-none"
            />
          </div>
          <div>
            <label className="text-xs font-medium text-slate-500 block mb-1">Multiple FIRE</label>
            <input
              type="number"
              step="1"
              value={activePreset.fireMultiple}
              onChange={(e) =>
                handleParamChange(
                  selectedPresetKey,
                  'fireMultiple',
                  parseFloat(e.target.value) || 0
                )
              }
              className="w-full rounded-md border border-slate-200 px-3 py-1.5 text-sm text-slate-900 focus:border-slate-950 focus:outline-none"
            />
          </div>
          <div>
            <label className="text-xs font-medium text-slate-500 block mb-1">
              Facteur d&apos;épargne
            </label>
            <input
              type="number"
              step="0.05"
              value={activePreset.savingsFactor}
              onChange={(e) =>
                handleParamChange(
                  selectedPresetKey,
                  'savingsFactor',
                  parseFloat(e.target.value) || 0
                )
              }
              className="w-full rounded-md border border-slate-200 px-3 py-1.5 text-sm text-slate-900 focus:border-slate-950 focus:outline-none"
            />
          </div>
        </div>

        <button
          onClick={() => handleSavePreset(selectedPresetKey)}
          disabled={isPending}
          className="mt-4 w-full rounded-md bg-slate-900 hover:bg-slate-950 text-white font-semibold py-2 text-sm shadow-sm transition disabled:opacity-50 cursor-pointer text-center"
        >
          {isPending
            ? 'Sauvegarde en cours...'
            : `Enregistrer les paramètres de "${selectedPresetKey}"`}
        </button>
      </div>
    </div>
  );
}
