import React, { useState } from 'react';
import { Save, FolderOpen, Star, Trash2 } from 'lucide-react';
import { SavedScenario } from '../queries';

export interface ScenarioSelectorProps {
  scenarios: SavedScenario[];
  onSaveScenario: (name: string, isDefault: boolean) => Promise<void>;
  onLoadScenario: (scenario: SavedScenario) => void;
  onDeleteScenario: (id: number) => Promise<void>;
  onSetDefaultScenario: (id: number) => Promise<void>;
  isPending: boolean;
}

export function ScenarioSelector({
  scenarios,
  onSaveScenario,
  onLoadScenario,
  onDeleteScenario,
  onSetDefaultScenario,
  isPending,
}: ScenarioSelectorProps) {
  const [newScenarioName, setNewScenarioName] = useState('');
  const [makeDefault, setMakeDefault] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (!newScenarioName.trim()) {
      setError('Le nom du scénario est requis.');
      return;
    }

    try {
      await onSaveScenario(newScenarioName.trim(), makeDefault);
      setSuccess(`Scénario "${newScenarioName}" sauvegardé !`);
      setNewScenarioName('');
      setMakeDefault(false);
      // Auto clear success message
      setTimeout(() => setSuccess(null), 4000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de sauvegarde.');
    }
  };

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm space-y-5">
      <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
        <FolderOpen className="size-5 text-slate-500" />
        <h3 className="text-lg font-semibold">Scénarios de simulation</h3>
      </div>

      {/* Save Current State as Scenario */}
      <form
        onSubmit={handleSave}
        className="space-y-3 bg-slate-50 p-3 rounded-md border border-slate-100"
      >
        <h4 className="text-xs font-bold text-slate-700 uppercase">
          Sauvegarder les paramètres actuels
        </h4>

        {error && (
          <div className="rounded bg-rose-50 border border-rose-100 p-2 text-xs text-rose-700 font-medium">
            {error}
          </div>
        )}
        {success && (
          <div className="rounded bg-emerald-50 border border-emerald-100 p-2 text-xs text-emerald-700 font-medium">
            {success}
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            placeholder="Nom du scénario (ex: Achat Immo)"
            value={newScenarioName}
            onChange={(e) => setNewScenarioName(e.target.value)}
            className="flex-1 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-slate-950 focus:outline-none"
            required
            disabled={isPending}
          />
          <button
            type="submit"
            disabled={isPending || !newScenarioName.trim()}
            className="rounded-md bg-indigo-600 hover:bg-indigo-700 text-white font-semibold px-3 py-1.5 text-xs shadow-sm transition disabled:opacity-50 cursor-pointer flex items-center gap-1 justify-center"
          >
            <Save className="size-3.5" /> Sauver
          </button>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="checkbox"
            id="makeDefault"
            checked={makeDefault}
            onChange={(e) => setMakeDefault(e.target.checked)}
            className="rounded text-indigo-600 focus:ring-indigo-500 size-3.5"
            disabled={isPending}
          />
          <label htmlFor="makeDefault" className="text-xs text-slate-600 select-none">
            Définir comme scénario par défaut pour ce scope
          </label>
        </div>
      </form>

      {/* List of Saved Scenarios */}
      <div className="space-y-2.5">
        <h4 className="text-xs font-bold text-slate-500 uppercase">Scénarios enregistrés</h4>
        <div className="divide-y divide-slate-100 max-h-60 overflow-y-auto">
          {scenarios.length === 0 ? (
            <p className="text-xs text-slate-500 py-3 text-center">Aucun scénario sauvegardé.</p>
          ) : (
            scenarios.map((sc) => (
              <div key={sc.id} className="flex justify-between items-center py-2.5 first:pt-0">
                <div className="flex-1 pr-3">
                  <div className="flex items-center gap-1.5">
                    <span className="font-semibold text-slate-950 text-xs">{sc.name}</span>
                    {sc.isDefault && (
                      <span className="text-[9px] bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded font-bold flex items-center gap-0.5 border border-amber-200">
                        <Star className="size-2.5 fill-amber-500 text-amber-500" /> Par défaut
                      </span>
                    )}
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5">
                    Bourse: {sc.returnBoursePct}% · Immo: {sc.returnImmobilierPct}% · Épargne/m:{' '}
                    {sc.overrideSavings ? `${sc.overrideSavings} €` : 'défaut'}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => onLoadScenario(sc)}
                    disabled={isPending}
                    className="rounded border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold px-2 py-1 text-[10px] shadow-sm transition cursor-pointer disabled:opacity-50"
                  >
                    Charger
                  </button>
                  {!sc.isDefault && (
                    <button
                      onClick={() => onSetDefaultScenario(sc.id)}
                      disabled={isPending}
                      className="text-slate-400 hover:text-slate-700 transition p-1 cursor-pointer disabled:opacity-50"
                      title="Définir par défaut"
                    >
                      <Star className="size-3.5" />
                    </button>
                  )}
                  <button
                    onClick={() => onDeleteScenario(sc.id)}
                    disabled={isPending}
                    className="text-slate-400 hover:text-rose-600 transition p-1 cursor-pointer disabled:opacity-50"
                    title="Supprimer"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
