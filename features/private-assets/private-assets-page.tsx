'use client';

import React, { useState, useTransition } from 'react';
import {
  Building,
  Briefcase,
  TrendingUp,
  Plus,
  Trash2,
  Edit,
  ChevronDown,
  ChevronUp,
  Calendar,
  AlertCircle,
  Coins,
} from 'lucide-react';
import { ConfirmDialog } from '@/components/dialog';
import { formatEuros } from '@/lib/domain/format';
import {
  createPrivateAssetAction,
  updatePrivateAssetAction,
  deletePrivateAssetAction,
  addPrivateAssetValuationAction,
  deletePrivateAssetValuationAction,
} from './actions';
import type { PrivateAssetsPageData, PrivateAssetDetail } from './queries';

type PageProps = {
  initialData: PrivateAssetsPageData;
  scopeData: {
    activeLabel: string;
    activeScope: {
      type: 'family' | 'person';
      personId?: number;
    };
  };
};

export function PrivateAssetsPage({ initialData, scopeData }: PageProps) {
  const [isPending, startTransition] = useTransition();

  // Page level success / error states
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Collapsed/expanded state for assets detail
  const [expandedIds, setExpandedIds] = useState<Set<number>>(new Set());

  // Edit Mode state
  const [editingAsset, setEditingAsset] = useState<PrivateAssetDetail | null>(null);

  // Form states for creating/editing assets
  const [name, setName] = useState('');
  const [assetType, setAssetType] = useState<'real_estate' | 'company' | 'private_equity'>(
    'real_estate'
  );
  const [provider, setProvider] = useState('');
  const [ownerNote, setOwnerNote] = useState('');
  // Ownership percentages (map of personId -> percentage string)
  const [ownerships, setOwnerships] = useState<Record<number, string>>(() => {
    const initial: Record<number, string> = {};
    for (const p of initialData.people) {
      initial[p.id] = '0';
    }
    return initial;
  });
  // Initial valuation & Total investment
  const [initialTotalInvestment, setInitialTotalInvestment] = useState('');
  const [initialRealInvestment, setInitialRealInvestment] = useState('');
  const [isRealInvestmentEdited, setIsRealInvestmentEdited] = useState(false);
  const [initialDate, setInitialDate] = useState(() => new Date().toISOString().slice(0, 10));

  // Form states for adding valuations
  const [newValValue, setNewValValue] = useState<Record<number, string>>({});
  const [newValDate, setNewValDate] = useState<Record<number, string>>({});
  const [newValNote, setNewValNote] = useState<Record<number, string>>({});

  // Deletion confirm states
  const [assetToDelete, setAssetToDelete] = useState<PrivateAssetDetail | null>(null);
  const [valToDelete, setValToDelete] = useState<{ assetId: number; valuationId: number } | null>(
    null
  );

  const toggleExpand = (id: number) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const resetAssetForm = () => {
    setName('');
    setAssetType('real_estate');
    setProvider('');
    setOwnerNote('');
    const resetOwns: Record<number, string> = {};
    for (const p of initialData.people) {
      resetOwns[p.id] = '0';
    }
    setOwnerships(resetOwns);
    setInitialTotalInvestment('');
    setInitialRealInvestment('');
    setIsRealInvestmentEdited(false);
    setInitialDate(new Date().toISOString().slice(0, 10));
    setEditingAsset(null);
  };

  const startEditAsset = (asset: PrivateAssetDetail) => {
    setEditingAsset(asset);
    setName(asset.name);
    setAssetType(asset.assetType);
    setProvider(asset.provider || '');
    setOwnerNote(asset.ownerNote || '');

    const editOwns: Record<number, string> = {};
    for (const p of initialData.people) {
      const existing = asset.owners.find((o) => o.personId === p.id);
      editOwns[p.id] = existing ? existing.ownershipPct.toString() : '0';
    }
    setOwnerships(editOwns);

    const oldestVal = asset.valuations[asset.valuations.length - 1];
    const initialReal = oldestVal ? (oldestVal.valueCents / 100).toString() : '0';
    const initialTotal = asset.initialTotalInvestmentCents
      ? (asset.initialTotalInvestmentCents / 100).toString()
      : initialReal;

    setInitialTotalInvestment(initialTotal);
    setInitialRealInvestment(initialReal);
    setIsRealInvestmentEdited(initialTotal !== initialReal);

    setErrorMsg(null);
    setSuccessMsg(null);
  };

  // Handlers
  const handleSaveAsset = (e: React.FormEvent) => {
    e.preventDefault();
    setSuccessMsg(null);
    setErrorMsg(null);

    const parsedOwners = initialData.people.map((p) => ({
      personId: p.id,
      ownershipPct: parseFloat(ownerships[p.id] || '0') || 0,
    }));

    const totalOwn = parsedOwners.reduce((sum, o) => sum + o.ownershipPct, 0);
    if (totalOwn > 100.0001) {
      setErrorMsg(`La somme des quote-parts ne peut pas dépasser 100% (actuel: ${totalOwn}%).`);
      return;
    }

    startTransition(async () => {
      try {
        const realCents = Math.round(parseFloat(initialRealInvestment) * 100);
        const totalCents = Math.round(
          parseFloat(initialTotalInvestment || initialRealInvestment) * 100
        );

        if (isNaN(realCents) || realCents < 0) {
          setErrorMsg('Le montant réel investi doit être un nombre positif.');
          return;
        }
        if (isNaN(totalCents) || totalCents < 0) {
          setErrorMsg('Le versement total doit être un nombre positif.');
          return;
        }
        if (realCents > totalCents) {
          setErrorMsg('Le montant réel investi ne peut pas être supérieur au versement total.');
          return;
        }

        if (editingAsset) {
          await updatePrivateAssetAction({
            id: editingAsset.id,
            name,
            assetType,
            currency: 'EUR',
            ownerNote,
            provider: provider || undefined,
            initialTotalInvestmentCents: totalCents,
            initialValuationCents: realCents,
            owners: parsedOwners,
          });
          setSuccessMsg(`L'actif "${name}" a été modifié avec succès.`);
        } else {
          await createPrivateAssetAction({
            name,
            assetType,
            currency: 'EUR',
            ownerNote,
            provider: provider || undefined,
            initialValuationCents: realCents,
            initialTotalInvestmentCents: totalCents,
            initialValuationDate: initialDate,
            owners: parsedOwners,
          });
          setSuccessMsg(`L'actif "${name}" a été créé avec succès.`);
        }
        resetAssetForm();
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : "Une erreur s'est produite lors de l'enregistrement."
        );
      }
    });
  };

  const handleDeleteAssetConfirm = () => {
    if (!assetToDelete) return;
    setSuccessMsg(null);
    setErrorMsg(null);

    startTransition(async () => {
      try {
        await deletePrivateAssetAction(assetToDelete.id);
        setSuccessMsg(`L'actif "${assetToDelete.name}" a été supprimé.`);
        setAssetToDelete(null);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Erreur lors de la suppression.');
      }
    });
  };

  const handleAddValuation = (assetId: number) => {
    setSuccessMsg(null);
    setErrorMsg(null);

    const valStr = newValValue[assetId] || '';
    const dateStr = newValDate[assetId] || new Date().toISOString().slice(0, 10);
    const noteStr = newValNote[assetId] || '';

    const valueCents = Math.round(parseFloat(valStr) * 100);
    if (isNaN(valueCents) || valueCents < 0) {
      setErrorMsg('Le montant de valorisation doit être un nombre positif.');
      return;
    }

    startTransition(async () => {
      try {
        await addPrivateAssetValuationAction({
          assetId,
          valuationDate: dateStr,
          valueCents,
          note: noteStr || undefined,
        });
        setSuccessMsg('Nouvelle valorisation ajoutée avec succès.');
        // Reset inputs
        setNewValValue((prev) => ({ ...prev, [assetId]: '' }));
        setNewValNote((prev) => ({ ...prev, [assetId]: '' }));
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : "Erreur lors de l'ajout.");
      }
    });
  };

  const handleDeleteValuationConfirm = () => {
    if (!valToDelete) return;
    setSuccessMsg(null);
    setErrorMsg(null);

    startTransition(async () => {
      try {
        await deletePrivateAssetValuationAction(valToDelete.valuationId);
        setSuccessMsg('La valorisation a été supprimée.');
        setValToDelete(null);
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : 'Erreur lors de la suppression de la valorisation.'
        );
      }
    });
  };

  const getAssetTypeLabel = (type: string) => {
    switch (type) {
      case 'real_estate':
        return 'Immobilier';
      case 'company':
        return 'Entreprise / Parts';
      case 'private_equity':
        return 'Private Equity';
      default:
        return type;
    }
  };

  const getAssetIcon = (type: string) => {
    switch (type) {
      case 'real_estate':
        return <Building className="size-4 text-emerald-600" />;
      case 'company':
        return <Briefcase className="size-4 text-amber-600" />;
      case 'private_equity':
        return <TrendingUp className="size-4 text-indigo-600" />;
      default:
        return <Coins className="size-4 text-slate-600" />;
    }
  };

  return (
    <div className="px-5 py-5 lg:px-8 lg:py-7">
      {/* Header */}
      <header className="mb-7 flex flex-col gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-sm font-medium text-slate-500">
            {scopeData.activeLabel} · Patrimoine non coté
          </p>
          <h2 className="mt-1 text-3xl font-semibold tracking-normal text-slate-950">
            Actifs privés
          </h2>
        </div>
        <div className="flex items-center gap-2 text-sm text-slate-500">
          <Building className="size-4" />
          <span>{initialData.assets.length} actifs enregistrés</span>
        </div>
      </header>

      {/* Success / Error Alerts */}
      {successMsg && (
        <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm font-medium text-emerald-800 flex items-center gap-2">
          <span>{successMsg}</span>
        </div>
      )}
      {errorMsg && (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-800 flex items-center gap-2">
          <AlertCircle className="size-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* KPI Overview Cards */}
      <section className="grid gap-4 md:grid-cols-4 mb-8">
        <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
            Total actifs non cotés
          </p>
          <p className="text-2xl font-bold text-slate-950 mt-1 tracking-tight">
            {formatEuros(initialData.totalPrivateAssetsQuotePartCents)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">Valeur nette (quote-part du scope)</p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
            Immobilier physique
          </p>
          <p className="text-2xl font-bold text-slate-950 mt-1 tracking-tight">
            {formatEuros(initialData.totalRealEstateQuotePartCents)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">Quote-part nette du scope</p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
            Sociétés / Parts
          </p>
          <p className="text-2xl font-bold text-slate-950 mt-1 tracking-tight">
            {formatEuros(initialData.totalCompanyQuotePartCents)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">Quote-part nette du scope</p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
            Private Equity
          </p>
          <p className="text-2xl font-bold text-slate-950 mt-1 tracking-tight">
            {formatEuros(initialData.totalPrivateEquityQuotePartCents)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">Quote-part nette du scope</p>
        </div>
      </section>

      {/* Main Layout Grid */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Left 2 columns: Assets list */}
        <div className="lg:col-span-2 space-y-4">
          {initialData.assets.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-300 p-8 text-center text-slate-500 bg-white">
              <Building className="size-8 text-slate-400 mx-auto mb-2" />
              <p className="font-semibold text-slate-800">Aucun actif privé</p>
              <p className="text-sm mt-1">
                Enregistrez vos biens immobiliers, entreprises ou investissements en Private Equity
                dans le panneau de droite.
              </p>
            </div>
          ) : (
            initialData.assets.map((asset) => {
              const isExpanded = expandedIds.has(asset.id);
              return (
                <div
                  key={asset.id}
                  className="rounded-lg border border-slate-200 bg-white overflow-hidden shadow-sm"
                >
                  {/* Card Header (always visible) */}
                  <div
                    onClick={() => toggleExpand(asset.id)}
                    className="px-5 py-4 flex flex-wrap items-center justify-between gap-3 cursor-pointer hover:bg-slate-50/50 transition"
                  >
                    <div className="flex items-center gap-3">
                      <div className="bg-slate-50 p-2 rounded-lg border border-slate-100 shrink-0">
                        {getAssetIcon(asset.assetType)}
                      </div>
                      <div>
                        <h4 className="font-semibold text-slate-900">{asset.name}</h4>
                        <div className="flex items-center gap-2 mt-0.5">
                          <span className="inline-flex items-center rounded-md bg-slate-50 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 ring-1 ring-inset ring-slate-500/10">
                            {getAssetTypeLabel(asset.assetType)}
                          </span>
                          {asset.provider && (
                            <span className="text-[11px] font-medium text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded-md">
                              {asset.provider}
                            </span>
                          )}
                          {asset.ownerNote && (
                            <span
                              className="text-[11px] text-slate-400 truncate max-w-[200px]"
                              title={asset.ownerNote}
                            >
                              · {asset.ownerNote}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-4 text-right">
                      <div>
                        <p className="text-sm font-semibold text-slate-900">
                          {formatEuros(asset.quotePartCents)}
                        </p>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Quote-part ({asset.activeScopeOwnershipPct}%)
                        </p>
                      </div>
                      <div className="text-slate-400">
                        {isExpanded ? (
                          <ChevronUp className="size-4" />
                        ) : (
                          <ChevronDown className="size-4" />
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Card Details (expanded) */}
                  {isExpanded && (
                    <div className="border-t border-slate-100 bg-slate-50/40 p-5 space-y-6">
                      <div className="grid gap-6 md:grid-cols-2">
                        {/* Owners Breakdown */}
                        <div>
                          <h5 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">
                            Structure de détention
                          </h5>
                          <div className="space-y-2">
                            {asset.owners.map((owner) => (
                              <div
                                key={owner.personId}
                                className="flex justify-between items-center bg-white border border-slate-200/60 rounded px-3 py-2 text-xs"
                              >
                                <span className="font-medium text-slate-700">
                                  {owner.displayName}
                                </span>
                                <span className="font-bold text-slate-900">
                                  {owner.ownershipPct}% (
                                  {formatEuros(
                                    Math.round(
                                      (asset.latestValuationCents * owner.ownershipPct) / 100
                                    )
                                  )}
                                  )
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* Initial Investment & Fees */}
                        <div>
                          <h5 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">
                            Investissement initial & Frais
                          </h5>
                          <div className="bg-white border border-slate-200/60 rounded p-3 text-xs space-y-2">
                            <div className="flex justify-between">
                              <span className="text-slate-500">Versement initial total :</span>
                              <span className="font-semibold text-slate-900">
                                {formatEuros(
                                  asset.initialTotalInvestmentCents ??
                                    asset.valuations[asset.valuations.length - 1]?.valueCents ??
                                    0
                                )}
                              </span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-slate-500">Montant réellement investi :</span>
                              <span className="font-semibold text-slate-900">
                                {formatEuros(
                                  asset.valuations[asset.valuations.length - 1]?.valueCents ?? 0
                                )}
                              </span>
                            </div>
                            {(() => {
                              const initialReal =
                                asset.valuations[asset.valuations.length - 1]?.valueCents ?? 0;
                              const initialTotal = asset.initialTotalInvestmentCents ?? initialReal;
                              const fees = initialTotal - initialReal;
                              if (fees > 0) {
                                const pct = (fees / initialTotal) * 100;
                                return (
                                  <div className="flex justify-between border-t border-dashed border-slate-100 pt-2 text-amber-700 font-medium">
                                    <span>Frais de souscription :</span>
                                    <span>
                                      {formatEuros(fees)} ({pct.toFixed(2)}%)
                                    </span>
                                  </div>
                                );
                              }
                              return (
                                <div className="flex justify-between border-t border-dashed border-slate-100 pt-2 text-slate-400 font-medium">
                                  <span>Frais de souscription :</span>
                                  <span>0,00 € (0,00%)</span>
                                </div>
                              );
                            })()}
                          </div>
                        </div>
                      </div>

                      {/* Valuation History */}
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <h5 className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                            Historique de valorisation
                          </h5>
                          <span className="text-[11px] text-slate-400">
                            Total actif : <strong>{formatEuros(asset.latestValuationCents)}</strong>
                          </span>
                        </div>
                        <div className="bg-white border border-slate-200 rounded overflow-hidden max-h-48 overflow-y-auto">
                          <table className="min-w-full divide-y divide-slate-100 text-xs">
                            <thead className="bg-slate-50 text-slate-500 font-semibold sticky top-0">
                              <tr>
                                <th className="px-3 py-2 text-left">Date</th>
                                <th className="px-3 py-2 text-right">Valorisation</th>
                                <th className="px-3 py-2 text-left">Notes</th>
                                <th className="px-3 py-2 text-center w-12">Action</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 text-slate-700">
                              {asset.valuations.map((val) => (
                                <tr key={val.id} className="hover:bg-slate-50/30">
                                  <td className="px-3 py-2 font-medium flex items-center gap-1.5">
                                    <Calendar className="size-3.5 text-slate-400" />
                                    {val.valuationDate}
                                  </td>
                                  <td className="px-3 py-2 text-right font-semibold text-slate-900">
                                    {formatEuros(val.valueCents)}
                                  </td>
                                  <td
                                    className="px-3 py-2 text-slate-500 max-w-[200px] truncate"
                                    title={val.note || ''}
                                  >
                                    {val.note || '-'}
                                  </td>
                                  <td className="px-3 py-2 text-center">
                                    {asset.valuations.length > 1 ? (
                                      <button
                                        onClick={() =>
                                          setValToDelete({ assetId: asset.id, valuationId: val.id })
                                        }
                                        disabled={isPending}
                                        className="text-slate-400 hover:text-red-600 transition disabled:opacity-50"
                                        type="button"
                                        title="Supprimer la valorisation"
                                      >
                                        <Trash2 className="size-3.5" />
                                      </button>
                                    ) : (
                                      <span
                                        className="text-[10px] text-slate-300 font-medium"
                                        title="La valorisation initiale ne peut pas être supprimée seule."
                                      >
                                        Init
                                      </span>
                                    )}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>

                      {/* Add Valuation Inline Form */}
                      <div className="bg-white border border-slate-200 rounded p-4">
                        <h5 className="text-xs font-semibold text-slate-900 mb-3">
                          Ajouter une valorisation historique
                        </h5>
                        <div className="grid gap-3 sm:grid-cols-3">
                          <div>
                            <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">
                              Montant (€)
                            </label>
                            <input
                              type="number"
                              step="0.01"
                              placeholder="ex: 205000"
                              value={newValValue[asset.id] || ''}
                              onChange={(e) =>
                                setNewValValue((prev) => ({ ...prev, [asset.id]: e.target.value }))
                              }
                              className="w-full rounded border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900 placeholder-slate-400 focus:border-slate-900 focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">
                              {"Date d'effet"}
                            </label>
                            <input
                              type="date"
                              value={newValDate[asset.id] || new Date().toISOString().slice(0, 10)}
                              onChange={(e) =>
                                setNewValDate((prev) => ({ ...prev, [asset.id]: e.target.value }))
                              }
                              className="w-full rounded border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">
                              Note / Motif
                            </label>
                            <div className="flex gap-2">
                              <input
                                type="text"
                                placeholder="ex: Travaux, marché..."
                                value={newValNote[asset.id] || ''}
                                onChange={(e) =>
                                  setNewValNote((prev) => ({ ...prev, [asset.id]: e.target.value }))
                                }
                                className="w-full rounded border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900 placeholder-slate-400 focus:border-slate-900 focus:outline-none"
                              />
                              <button
                                onClick={() => handleAddValuation(asset.id)}
                                disabled={isPending}
                                className="bg-slate-950 text-white rounded px-3 py-1.5 text-xs font-semibold hover:bg-slate-800 transition shrink-0 disabled:bg-slate-400"
                                type="button"
                              >
                                {isPending ? '...' : <Plus className="size-3.5" />}
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Asset Action Buttons */}
                      <div className="flex justify-end gap-3 pt-2 border-t border-slate-100">
                        <button
                          onClick={() => startEditAsset(asset)}
                          disabled={isPending}
                          className="flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-950 transition disabled:opacity-50"
                          type="button"
                        >
                          <Edit className="size-3.5" />
                          <span>{"Modifier l'actif & parts"}</span>
                        </button>
                        <button
                          onClick={() => setAssetToDelete(asset)}
                          disabled={isPending}
                          className="flex items-center gap-1 text-xs font-medium text-red-500 hover:text-red-700 transition disabled:opacity-50"
                          type="button"
                        >
                          <Trash2 className="size-3.5" />
                          <span>{"Supprimer l'actif"}</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Right column: Creation / Edition Form */}
        <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm self-start">
          <h3 className="text-lg font-semibold text-slate-900 border-b border-slate-100 pb-3 mb-4">
            {editingAsset ? 'Modifier l’actif' : 'Ajouter un actif privé'}
          </h3>

          <form onSubmit={handleSaveAsset} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">
                Nom du bien / actif
              </label>
              <input
                type="text"
                placeholder="ex: Appartement Lyon, Parts SAS..."
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-slate-950 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">
                {"Classe d'actif"}
              </label>
              <select
                value={assetType}
                onChange={(e) =>
                  setAssetType(e.target.value as 'real_estate' | 'company' | 'private_equity')
                }
                className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-950 focus:outline-none"
              >
                <option value="real_estate">Immobilier physique</option>
                <option value="company">Entreprise / Parts de société</option>
                <option value="private_equity">Private Equity</option>
              </select>
            </div>

            {assetType === 'private_equity' && (
              <div>
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">
                  Prestataire / Plateforme
                </label>
                <input
                  type="text"
                  list="providers-list"
                  placeholder="ex: Crowdfunding, Bpifrance..."
                  value={provider}
                  onChange={(e) => setProvider(e.target.value)}
                  className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-slate-950 focus:outline-none"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">
                Notes / Description
              </label>
              <textarea
                placeholder="ex: Rendement net, adresse, plateforme de gestion..."
                value={ownerNote}
                onChange={(e) => setOwnerNote(e.target.value)}
                rows={2}
                className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-slate-950 focus:outline-none resize-none"
              />
            </div>

            <div className="bg-slate-50 border border-slate-100 rounded-md p-3 space-y-3">
              <div className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                {editingAsset ? 'Investissement initial' : 'Investissement initial & Valorisation'}
              </div>
              <div className="grid gap-3 grid-cols-2">
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">
                    Versement total (€)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="ex: 150000"
                    value={initialTotalInvestment}
                    onChange={(e) => {
                      const val = e.target.value;
                      setInitialTotalInvestment(val);
                      if (!isRealInvestmentEdited) {
                        setInitialRealInvestment(val);
                      }
                    }}
                    required
                    className="w-full rounded border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900 placeholder-slate-400 focus:border-slate-950 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">
                    Montant réel investi (€)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="ex: 150000"
                    value={initialRealInvestment}
                    onChange={(e) => {
                      setInitialRealInvestment(e.target.value);
                      setIsRealInvestmentEdited(true);
                    }}
                    required
                    className="w-full rounded border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900 placeholder-slate-400 focus:border-slate-955 focus:outline-none"
                  />
                </div>
                {!editingAsset && (
                  <div className="col-span-2">
                    <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">
                      {"Date d'effet"}
                    </label>
                    <input
                      type="date"
                      value={initialDate}
                      onChange={(e) => setInitialDate(e.target.value)}
                      required
                      className="w-full rounded border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900 focus:border-slate-955 focus:outline-none"
                    />
                  </div>
                )}
              </div>

              {/* Dynamic fee calculation display */}
              {(() => {
                const totalVal = parseFloat(initialTotalInvestment) || 0;
                const realVal = parseFloat(initialRealInvestment) || 0;
                const feesVal = totalVal - realVal;
                if (feesVal > 0 && totalVal > 0) {
                  const feesPct = (feesVal / totalVal) * 100;
                  return (
                    <div className="text-[11px] font-medium text-amber-700 bg-amber-50 border border-amber-100 rounded px-2.5 py-1 flex justify-between">
                      <span>{"Frais d'entrée :"}</span>
                      <span className="font-bold">
                        {formatEuros(feesVal * 100)} ({feesPct.toFixed(2)}%)
                      </span>
                    </div>
                  );
                }
                return null;
              })()}
            </div>

            {/* Co-ownership Allocation percentages */}
            <div className="bg-slate-50 border border-slate-100 rounded-md p-3 space-y-2">
              <div className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                Quote-parts de détention (%)
              </div>
              <div className="divide-y divide-slate-200/60">
                {initialData.people.map((p) => {
                  const pct = parseFloat(ownerships[p.id] || '0') || 0;
                  const baseValueCents = editingAsset
                    ? editingAsset.latestValuationCents
                    : (parseFloat(initialRealInvestment || '0') || 0) * 100;
                  const quotePartCents = Math.round((baseValueCents * pct) / 100);

                  return (
                    <div key={p.id} className="flex justify-between items-center py-2 text-xs">
                      <span className="font-medium text-slate-700">{p.displayName}</span>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min="0"
                          max="100"
                          step="any"
                          placeholder="0"
                          value={ownerships[p.id] || '0'}
                          onChange={(e) =>
                            setOwnerships((prev) => ({ ...prev, [p.id]: e.target.value }))
                          }
                          className="w-16 rounded border border-slate-200 px-2 py-1 text-right text-xs text-slate-900 focus:border-slate-950 focus:outline-none"
                        />
                        <span className="text-slate-400 font-medium">%</span>
                        {baseValueCents > 0 && (
                          <span className="text-slate-400 ml-1 w-16 text-right">
                            {formatEuros(quotePartCents)}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex gap-3 pt-2">
              {editingAsset && (
                <button
                  type="button"
                  onClick={resetAssetForm}
                  className="w-full rounded-md border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition"
                >
                  Annuler
                </button>
              )}
              <button
                type="submit"
                disabled={isPending}
                className="w-full rounded-md bg-slate-950 text-white px-4 py-2 text-sm font-semibold hover:bg-slate-800 transition disabled:bg-slate-400"
              >
                {isPending ? 'Enregistrement...' : editingAsset ? 'Mettre à jour' : 'Ajouter'}
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Confirmation Dialogs */}
      {assetToDelete && (
        <ConfirmDialog
          isOpen={true}
          onClose={() => setAssetToDelete(null)}
          onConfirm={handleDeleteAssetConfirm}
          title="Supprimer l'actif privé"
          description={`Êtes-vous sûr de vouloir supprimer définitivement l'actif "${assetToDelete.name}" ? Cette action effacera également son historique de valorisation et toutes les associations de quote-part.`}
          confirmLabel="Supprimer"
          tone="danger"
          isPending={isPending}
        />
      )}

      {valToDelete && (
        <ConfirmDialog
          isOpen={true}
          onClose={() => setValToDelete(null)}
          onConfirm={handleDeleteValuationConfirm}
          title="Supprimer la valorisation"
          description="Voulez-vous vraiment supprimer cette valorisation historique ? La valeur de l'actif sera ramenée à la valorisation précédente."
          confirmLabel="Supprimer"
          tone="danger"
          isPending={isPending}
        />
      )}

      <datalist id="providers-list">
        {initialData.providers.map((prov) => (
          <option key={prov} value={prov} />
        ))}
      </datalist>
    </div>
  );
}
