import React, { useState } from 'react';
import { Target, Trash2, Edit3, Plus, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { formatEuros } from '../../../lib/domain/format';
import { FinancialGoal, GoalProgress } from '../../../lib/domain/goals';

export interface GoalsTabProps {
  goals: Array<FinancialGoal & { progress: GoalProgress }>;
  scopeType: 'family' | 'person';
  scopeId: number | null;
  monthlySavings: number; // in Euros
  onSaveGoal: (goal: {
    id?: number;
    name: string;
    scopeType: 'family' | 'person';
    scopeId: number | null;
    category: string;
    targetAmountCents: number;
    currentAmountCents: number;
    targetDate: string;
    priority: 'high' | 'medium' | 'low';
    status: 'active' | 'achieved' | 'paused' | 'archived';
    notes?: string | null;
  }) => Promise<void>;
  onDeleteGoal: (id: number) => Promise<void>;
  isPending: boolean;
}

export function GoalsTab({
  goals,
  scopeType,
  scopeId,
  monthlySavings,
  onSaveGoal,
  onDeleteGoal,
  isPending,
}: GoalsTabProps) {
  // Form state
  const [editingId, setEditingId] = useState<number | undefined>(undefined);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Achat immobilier');
  const [targetAmount, setTargetAmount] = useState('');
  const [currentAmount, setCurrentAmount] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [priority, setPriority] = useState<'high' | 'medium' | 'low'>('medium');
  const [status, setStatus] = useState<'active' | 'achieved' | 'paused' | 'archived'>('active');
  const [notes, setNotes] = useState('');

  const [formError, setFormError] = useState<string | null>(null);

  const startEdit = (goal: FinancialGoal) => {
    setEditingId(goal.id);
    setName(goal.name);
    setCategory(goal.category);
    setTargetAmount((goal.targetAmountCents / 100).toString());
    setCurrentAmount((goal.currentAmountCents / 100).toString());
    setTargetDate(goal.targetDate);
    setPriority(goal.priority);
    setStatus(goal.status);
    setNotes(goal.notes || '');
    setFormError(null);
  };

  const cancelEdit = () => {
    setEditingId(undefined);
    setName('');
    setCategory('Achat immobilier');
    setTargetAmount('');
    setCurrentAmount('');
    setTargetDate('');
    setPriority('medium');
    setStatus('active');
    setNotes('');
    setFormError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!name.trim()) {
      setFormError("Le nom de l'objectif est requis.");
      return;
    }
    if (!targetDate) {
      setFormError('La date cible est requise.');
      return;
    }
    const targetVal = parseFloat(targetAmount);
    if (isNaN(targetVal) || targetVal <= 0) {
      setFormError('Le montant cible doit être un nombre positif.');
      return;
    }

    const currentVal = currentAmount ? parseFloat(currentAmount) : 0;
    if (isNaN(currentVal) || currentVal < 0) {
      setFormError('Le montant actuel ne peut pas être négatif.');
      return;
    }

    try {
      await onSaveGoal({
        id: editingId,
        name: name.trim(),
        scopeType,
        scopeId,
        category,
        targetAmountCents: Math.round(targetVal * 100),
        currentAmountCents: Math.round(currentVal * 100),
        targetDate,
        priority,
        status,
        notes: notes.trim() || null,
      });
      cancelEdit();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Une erreur s'est produite lors de la sauvegarde."
      );
    }
  };

  const getPriorityLabel = (p: string) => {
    switch (p) {
      case 'high':
        return 'Haute';
      case 'medium':
        return 'Moyenne';
      case 'low':
        return 'Basse';
      default:
        return p;
    }
  };

  const getStatusLabel = (s: string) => {
    switch (s) {
      case 'active':
        return 'Actif';
      case 'achieved':
        return 'Atteint';
      case 'paused':
        return 'En pause';
      case 'archived':
        return 'Archivé';
      default:
        return s;
    }
  };

  const formatTargetMonth = (ymStr: string) => {
    try {
      const [year, month] = ymStr.split('-');
      const date = new Date(parseInt(year), parseInt(month) - 1, 1);
      return date.toLocaleDateString('fr-FR', { month: 'short', year: 'numeric' });
    } catch {
      return ymStr;
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      {/* List of Goals */}
      <div className="lg:col-span-2 space-y-4">
        <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3 mb-4">
            <Target className="size-5 text-slate-500" />
            <h3 className="text-lg font-semibold">Objectifs financiers ({goals.length})</h3>
          </div>

          <div className="divide-y divide-slate-100 space-y-4">
            {goals.length === 0 ? (
              <p className="text-sm text-slate-500 py-4 text-center">
                Aucun objectif financier défini pour ce scope. Créez-en un à l&apos;aide du
                formulaire.
              </p>
            ) : (
              goals.map((g) => {
                const { progress } = g;
                const progressPct = progress.progressPct;

                // Color schemes based on status
                let barColor = 'bg-indigo-600';
                if (progress.isAchieved) barColor = 'bg-emerald-500';
                else if (progress.isOverdue) barColor = 'bg-rose-500';

                let priorityBadge = 'bg-slate-50 text-slate-700 border-slate-200';
                if (g.priority === 'high') priorityBadge = 'bg-red-50 text-red-700 border-red-100';
                else if (g.priority === 'medium')
                  priorityBadge = 'bg-amber-50 text-amber-700 border-amber-100';

                return (
                  <div key={g.id} className="pt-4 first:pt-0 space-y-3">
                    <div className="flex justify-between items-start">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="font-semibold text-slate-900 text-sm">{g.name}</h4>
                          <span
                            className={`text-[10px] font-medium px-2 py-0.5 rounded-full border ${priorityBadge}`}
                          >
                            Priorité : {getPriorityLabel(g.priority)}
                          </span>
                          <span className="text-[10px] text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full">
                            {g.category}
                          </span>
                          {g.status !== 'active' && (
                            <span className="text-[10px] text-slate-600 bg-slate-100 px-2 py-0.5 rounded-full border border-slate-200">
                              Statut : {getStatusLabel(g.status)}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 mt-1">
                          Cible :{' '}
                          <span className="font-semibold text-slate-700">
                            {formatTargetMonth(g.targetDate)}
                          </span>
                          {progress.monthsRemaining > 0 &&
                            ` (${progress.monthsRemaining} mois restants)`}
                        </p>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => startEdit(g)}
                          disabled={isPending}
                          className="text-slate-400 hover:text-indigo-600 transition p-1 cursor-pointer disabled:opacity-50"
                          title="Modifier"
                        >
                          <Edit3 className="size-4" />
                        </button>
                        <button
                          onClick={() => onDeleteGoal(g.id)}
                          disabled={isPending}
                          className="text-slate-400 hover:text-rose-600 transition p-1 cursor-pointer disabled:opacity-50"
                          title="Supprimer"
                        >
                          <Trash2 className="size-4" />
                        </button>
                      </div>
                    </div>

                    {/* Progress Bar & Amounts */}
                    <div className="space-y-1">
                      <div className="flex justify-between text-xs text-slate-600">
                        <span>{formatEuros(g.currentAmountCents)} accumulés</span>
                        <span>Cible : {formatEuros(g.targetAmountCents)}</span>
                      </div>
                      <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden flex">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${barColor}`}
                          style={{ width: `${progressPct}%` }}
                        ></div>
                      </div>
                      <div className="flex justify-between items-center text-[11px] text-slate-500 pt-0.5">
                        <span>Progression : {Math.round(progressPct)}%</span>
                        {progress.isAchieved ? (
                          <span className="text-emerald-600 font-semibold flex items-center gap-1">
                            <CheckCircle2 className="size-3" /> Objectif atteint !
                          </span>
                        ) : (
                          <span>
                            Reste :{' '}
                            <span className="font-semibold">
                              {formatEuros(progress.remainingCents)}
                            </span>
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Required savings and warnings */}
                    {!progress.isAchieved && (
                      <div className="bg-slate-50 border border-slate-100 rounded p-2.5 space-y-1.5">
                        <div className="flex justify-between items-center text-xs">
                          <span className="text-slate-500">Montant d&apos;épargne requis :</span>
                          <span className="font-semibold text-slate-900">
                            {formatEuros(progress.monthlyRequiredCents)} / mois
                          </span>
                        </div>

                        {progress.isOverdue && (
                          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-rose-600">
                            <AlertTriangle className="size-3.5 flex-shrink-0" />
                            <span>
                              Date limite dépassée ! L&apos;intégralité du montant cible est requise
                              immédiatement.
                            </span>
                          </div>
                        )}

                        {progress.insufficientSavings && !progress.isOverdue && (
                          <div className="flex items-start gap-1.5 text-[11px] text-amber-700 bg-amber-50 border border-amber-100 rounded p-1.5">
                            <AlertTriangle className="size-3.5 text-amber-600 flex-shrink-0 mt-0.5" />
                            <span>
                              Capacité d&apos;épargne insuffisante ! Requiert{' '}
                              <strong>{formatEuros(progress.monthlyRequiredCents)}/m</strong>,
                              capacité actuelle :{' '}
                              <strong>{formatEuros(Math.round(monthlySavings * 100))}/m</strong>.
                            </span>
                          </div>
                        )}
                      </div>
                    )}

                    {g.notes && (
                      <p className="text-xs text-slate-500 italic bg-slate-50/50 p-2 rounded border border-slate-100 border-dashed">
                        {g.notes}
                      </p>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Goal Form */}
      <div>
        <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3 mb-2">
            <Plus className="size-5 text-slate-500" />
            <h3 className="text-lg font-semibold">
              {editingId ? "Modifier l'objectif" : 'Nouvel objectif'}
            </h3>
          </div>

          {formError && (
            <div className="rounded bg-rose-50 border border-rose-100 p-2.5 text-xs text-rose-700 font-medium">
              {formError}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="text-xs font-semibold text-slate-500 block mb-1">
                Nom de l&apos;objectif
              </label>
              <input
                type="text"
                placeholder="Achat appartement, etc."
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-md border border-slate-200 px-3 py-1.5 text-sm text-slate-900 focus:border-slate-950 focus:outline-none"
                required
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-500 block mb-1">Catégorie</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-md border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-slate-950 focus:outline-none"
              >
                <option value="Achat immobilier">Achat immobilier</option>
                <option value="Véhicule">Véhicule</option>
                <option value="Projet familial">Projet familial</option>
                <option value="Retraite / FIRE">Retraite / FIRE</option>
                <option value="Épargne de précaution">Épargne de précaution</option>
                <option value="Autre">Autre</option>
              </select>
            </div>

            <div className="grid gap-3 grid-cols-2">
              <div>
                <label className="text-xs font-semibold text-slate-500 block mb-1">Cible (€)</label>
                <input
                  type="number"
                  placeholder="50000"
                  value={targetAmount}
                  onChange={(e) => setTargetAmount(e.target.value)}
                  className="w-full rounded-md border border-slate-200 px-3 py-1.5 text-sm text-slate-900 focus:border-slate-950 focus:outline-none"
                  required
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-500 block mb-1">
                  Déjà accumulé (€)
                </label>
                <input
                  type="number"
                  placeholder="5000"
                  value={currentAmount}
                  onChange={(e) => setCurrentAmount(e.target.value)}
                  className="w-full rounded-md border border-slate-200 px-3 py-1.5 text-sm text-slate-900 focus:border-slate-950 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid gap-3 grid-cols-2">
              <div>
                <label className="text-xs font-semibold text-slate-500 block mb-1">
                  Date cible
                </label>
                <input
                  type="month"
                  value={targetDate}
                  onChange={(e) => setTargetDate(e.target.value)}
                  className="w-full rounded-md border border-slate-200 px-2 py-1.5 text-sm text-slate-900 focus:border-slate-950 focus:outline-none"
                  required
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-500 block mb-1">Priorité</label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as 'high' | 'medium' | 'low')}
                  className="w-full rounded-md border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-slate-950 focus:outline-none"
                >
                  <option value="high">Haute</option>
                  <option value="medium">Moyenne</option>
                  <option value="low">Basse</option>
                </select>
              </div>
            </div>

            {editingId && (
              <div>
                <label className="text-xs font-semibold text-slate-500 block mb-1">Statut</label>
                <select
                  value={status}
                  onChange={(e) =>
                    setStatus(e.target.value as 'active' | 'achieved' | 'paused' | 'archived')
                  }
                  className="w-full rounded-md border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-slate-950 focus:outline-none"
                >
                  <option value="active">Actif</option>
                  <option value="achieved">Atteint</option>
                  <option value="paused">En pause</option>
                  <option value="archived">Archivé</option>
                </select>
              </div>
            )}

            <div>
              <label className="text-xs font-semibold text-slate-500 block mb-1">
                Notes (optionnel)
              </label>
              <textarea
                rows={2}
                placeholder="Détails, liens ou notes..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full rounded-md border border-slate-200 px-3 py-1.5 text-sm text-slate-900 focus:border-slate-950 focus:outline-none resize-none"
              />
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="submit"
                disabled={isPending}
                className="flex-1 rounded-md bg-indigo-600 hover:bg-indigo-700 text-white font-semibold py-2 text-xs shadow-sm transition disabled:opacity-50 cursor-pointer text-center"
              >
                {editingId ? 'Sauvegarder' : "Créer l'objectif"}
              </button>
              {editingId && (
                <button
                  type="button"
                  onClick={cancelEdit}
                  className="rounded-md border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold px-3 py-2 text-xs shadow-sm transition cursor-pointer text-center"
                >
                  Annuler
                </button>
              )}
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
