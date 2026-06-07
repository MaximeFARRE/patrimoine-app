'use client';

import {
  Upload,
  RefreshCw,
  KeyRound,
  ShieldCheck,
  ShieldAlert,
  LogOut,
  Settings,
  Lock,
  Smartphone,
  Cookie,
  CheckCircle2,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, useEffect } from 'react';

import { formatEuros } from '@/lib/domain/format';
import type { DataScope } from '@/lib/domain/scope';

type PreviewResponse = {
  parsed: number;
  skipped: number;
  skippedReasons: Record<string, number>;
  autoCreatedAssets: Array<{ rawIdentifier: string; name: string; currency: string }>;
  unknownAssets: Array<{ rawIdentifier: string; name: string }>;
  sample: Array<{
    date: string;
    type: 'ACHAT' | 'VENTE' | 'DIVIDENDE' | 'CASH_IN' | 'CASH_OUT' | 'INTERET';
    rawIdentifier: string | null;
    name: string;
    quantity: number;
    unitPriceCents: number;
    amountCents: number;
    resolvedAssetSymbol: string | null;
    willCreateAsset: boolean;
  }>;
  accounts: Array<{
    accountName: string;
    currency: string;
    currentCashCents: number;
    netCashChangeCents: number;
    projectedCashCents: number;
    currentAssetsValuationCents: number;
    projectedAssetsValuationCents: number;
    projectedTotalValuationCents: number;
  }>;
  positions: Array<{
    accountName: string;
    rawIdentifier: string;
    rawName: string;
    symbol: string;
    name: string;
    currency: string;
    currentQuantity: number;
    netQuantityChange: number;
    projectedQuantity: number;
    latestPriceCents: number;
    priceCurrency: string;
    projectedValuationCents: number;
    isMapped: boolean;
    mappedAssetId: number | null;
    mappedAssetSymbol: string | null;
    willCreateAsset: boolean;
  }>;
  transactions: Array<{
    date: string;
    type: 'ACHAT' | 'VENTE' | 'DIVIDENDE' | 'CASH_IN' | 'CASH_OUT' | 'INTERET';
    accountName: string;
    name: string;
    rawIdentifier: string | null;
    quantity: number;
    unitPriceCents: number;
    amountCents: number;
    feesCents: number;
    isDuplicate: boolean;
    resolvedAssetSymbol: string | null;
    willCreateAsset: boolean;
  }>;
  error?: string;
};

type ImportResponse = PreviewResponse & {
  batchId: number;
  inserted: number;
  duplicates: number;
  message?: string;
};

type AssetOption = {
  id: number;
  symbol: string;
  name: string;
};

type TrApiPayload = {
  success?: boolean;
  reason?:
    | 'credentials_required'
    | 'session_expired'
    | 'waf_required'
    | 'two_factor_failed'
    | 'pytr_missing'
    | 'sync_failed'
    | 'bridge_failed';
  error?: string;
};

function getTrErrorMessage(payload: TrApiPayload, fallback: string): string {
  switch (payload.reason) {
    case 'credentials_required':
      return 'Identifiants requis. Reconnectez votre compte Trade Republic.';
    case 'session_expired':
      return 'Session expirée. Reconnectez Trade Republic avant de relancer la synchronisation.';
    case 'waf_required':
      return 'Protection WAF détectée. Essayez le mode automatique ou collez un cookie WAF valide.';
    case 'two_factor_failed':
      return 'Code de vérification invalide ou expiré. Relancez la connexion.';
    case 'pytr_missing':
      return 'pytr est indisponible localement. Vérifiez l’environnement Python ou relancez la mise à jour.';
    case 'sync_failed':
      return 'Synchronisation impossible pour le moment. Réessayez après avoir vérifié la session.';
    case 'bridge_failed':
      return 'Le bridge local Trade Republic ne répond pas correctement.';
    default:
      return payload.error ?? fallback;
  }
}

export function TrImportClient({ assets, scope }: { assets: AssetOption[]; scope: DataScope }) {
  const router = useRouter();
  const [tab, setTab] = useState<'sync' | 'manual'>('sync');

  // Manual File State
  const [file, setFile] = useState<File | null>(null);

  // Sync State
  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState('');
  const [wafMethod, setWafMethod] = useState<'playwright' | 'manual'>('playwright');
  const [wafToken, setWafToken] = useState('');
  const [code2fa, setCode2fa] = useState('');
  const [processId, setProcessId] = useState('');
  const [countdown, setCountdown] = useState(0);
  const [loginStep, setLoginStep] = useState<'idle' | '2fa'>('idle');

  // Status & Administration State
  const [isConnected, setIsConnected] = useState(false);
  const [savedPhone, setSavedPhone] = useState<string | null>(null);
  const [pytrVersion, setPytrVersion] = useState('');
  const [isStatusChecked, setIsStatusChecked] = useState(false);
  const [updatingPytr, setUpdatingPytr] = useState(false);
  const [updateMessage, setUpdateMessage] = useState<string | null>(null);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);

  // General workflow state
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [syncCsv, setSyncCsv] = useState(''); // Stores CSV string during automated sync mapping phase
  const [result, setResult] = useState<ImportResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [mappings, setMappings] = useState<Record<string, number>>({});
  const [customAssets, setCustomAssets] = useState<
    Record<string, { symbol: string; name: string; currency: string }>
  >({});

  const connectionLabel = !isStatusChecked
    ? 'Vérification'
    : isConnected
      ? 'Connecté'
      : 'Non connecté';
  const scopedPersonId = scope.type === 'person' ? scope.personId : null;

  // Check connection status on load
  useEffect(() => {
    checkConnectionStatus();
  }, []);

  async function checkConnectionStatus() {
    try {
      const response = await fetch('/api/imports/tr/status');
      const payload = await response.json();
      if (response.ok && payload.success) {
        setIsConnected(payload.connected);
        setSavedPhone(payload.phone_no);
        setPytrVersion(payload.version);
      }
    } catch (err) {
      console.error('Erreur statut Trade Republic:', err);
    } finally {
      setIsStatusChecked(true);
    }
  }

  // Trigger login process
  async function initiateLogin() {
    setError(null);
    setIsBusy(true);

    try {
      const response = await fetch('/api/imports/tr/login-initiate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone,
          pin,
          wafToken: wafMethod === 'manual' ? wafToken : 'playwright',
        }),
      });
      const payload = await response.json();

      if (!response.ok || !payload.success) {
        setError(getTrErrorMessage(payload, 'Échec de la connexion.'));
        return;
      }

      setProcessId(payload.processId);
      setCountdown(payload.countdown);
      setLoginStep('2fa');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Une erreur est survenue.');
    } finally {
      setIsBusy(false);
    }
  }

  // Verify 2FA code
  async function completeLogin() {
    setError(null);
    setIsBusy(true);

    try {
      const response = await fetch('/api/imports/tr/login-complete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone,
          pin,
          processId,
          code: code2fa,
        }),
      });
      const payload = await response.json();

      if (!response.ok || !payload.success) {
        setError(getTrErrorMessage(payload, 'Code de vérification invalide.'));
        return;
      }

      setLoginStep('idle');
      setCode2fa('');
      setProcessId('');
      setPhone('');
      setPin('');
      setWafToken('');
      setIsConnected(true);
      setSavedPhone(payload.phone_no ?? null);
      await checkConnectionStatus();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Une erreur est survenue.');
    } finally {
      setIsBusy(false);
    }
  }

  // Run automated sync
  async function triggerSync() {
    setError(null);
    setResult(null);
    setPreview(null);
    setSyncCsv('');
    setMappings({});
    setCustomAssets({});
    setIsBusy(true);

    try {
      const response = await fetch('/api/imports/tr/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ personId: scopedPersonId }),
      });
      const payload = await response.json();

      if (!response.ok || !payload.success) {
        if (payload.reason === 'credentials_required') {
          setIsConnected(false);
        }
        setError(getTrErrorMessage(payload, 'La synchronisation a échoué.'));
        return;
      }

      if (payload.status === 'verification_required' || payload.status === 'mapping_required') {
        setSyncCsv(payload.csv);
        const pr = payload.preview as PreviewResponse;
        setPreview(pr);

        const initialCustom: Record<string, { symbol: string; name: string; currency: string }> =
          {};
        const initialMappings: Record<string, number> = {};

        pr.positions.forEach((pos) => {
          initialMappings[pos.rawIdentifier] = pos.mappedAssetId || 0;
          if (pos.willCreateAsset) {
            initialCustom[pos.rawIdentifier] = {
              symbol: pos.symbol,
              name: pos.name,
              currency: pos.currency,
            };
            initialMappings[pos.rawIdentifier] = -1; // -1 represents "Create New"
          }
        });

        setCustomAssets(initialCustom);
        setMappings(initialMappings);
      } else if (payload.status === 'imported') {
        setResult(payload);
        router.refresh();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Une erreur est survenue.');
    } finally {
      setIsBusy(false);
    }
  }

  // Commit sync (after mapping unknown assets)
  async function commitSync() {
    const cleanMappings: Record<string, number> = {};
    const unmappedList: string[] = [];

    preview?.positions.forEach((pos) => {
      const val = mappings[pos.rawIdentifier];
      if (val === undefined || val === 0) {
        unmappedList.push(pos.rawIdentifier);
      } else if (val > 0) {
        cleanMappings[pos.rawIdentifier] = val;
      }
    });

    if (unmappedList.length > 0) {
      setError('Veuillez associer ou configurer tous les actifs avant d’importer.');
      return;
    }

    setError(null);
    setIsBusy(true);

    try {
      const response = await fetch('/api/imports/tr/sync-commit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          csv: syncCsv,
          mappings: cleanMappings,
          personId: scopedPersonId,
          customAssets,
        }),
      });
      const payload = await response.json();

      if (!response.ok || !payload.success) {
        setError(getTrErrorMessage(payload, "L'importation de la synchronisation a échoué."));
        return;
      }

      setResult(payload);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Une erreur est survenue.');
    } finally {
      setIsBusy(false);
    }
  }

  // Reset Credentials
  async function handleResetCredentials() {
    setError(null);
    setIsBusy(true);

    try {
      const response = await fetch('/api/imports/tr/reset', { method: 'POST' });
      const payload = await response.json();

      if (response.ok && payload.success) {
        setIsConnected(false);
        setSavedPhone(null);
        setLoginStep('idle');
        setResetConfirmOpen(false);
        setUpdateMessage('Session Trade Republic réinitialisée.');
      } else {
        setError(getTrErrorMessage(payload, 'Erreur lors de la réinitialisation.'));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Une erreur est survenue.');
    } finally {
      setIsBusy(false);
    }
  }

  // Upgrade pytr package
  async function handleUpdatePytr() {
    setUpdatingPytr(true);
    setUpdateMessage(null);
    setError(null);

    try {
      const response = await fetch('/api/imports/tr/update-pytr', { method: 'POST' });
      const payload = await response.json();

      if (response.ok && payload.success) {
        setPytrVersion(payload.version);
        setUpdateMessage('pytr a été mis à jour avec succès.');
      } else {
        setError(getTrErrorMessage(payload, 'Erreur lors de la mise à jour.'));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Une erreur est survenue.');
    } finally {
      setUpdatingPytr(false);
    }
  }

  // Preview manual CSV File
  async function previewFile() {
    setError(null);
    setResult(null);
    setPreview(null);
    setSyncCsv('');
    setMappings({});
    setCustomAssets({});

    if (!file) {
      setError('Choisis un fichier CSV Trade Republic.');
      return;
    }

    setIsBusy(true);
    const formData = new FormData();
    formData.append('file', file);
    if (scopedPersonId) {
      formData.append('personId', String(scopedPersonId));
    }

    try {
      const response = await fetch('/api/imports/tr/preview', {
        method: 'POST',
        body: formData,
      });
      const payload = (await response.json()) as PreviewResponse;

      if (!response.ok || payload.error) {
        setError(payload.error ?? 'Impossible de lire le fichier.');
        return;
      }

      const pr = payload as PreviewResponse;
      setPreview(pr);

      const initialCustom: Record<string, { symbol: string; name: string; currency: string }> = {};
      const initialMappings: Record<string, number> = {};

      pr.positions.forEach((pos) => {
        initialMappings[pos.rawIdentifier] = pos.mappedAssetId || 0;
        if (pos.willCreateAsset) {
          initialCustom[pos.rawIdentifier] = {
            symbol: pos.symbol,
            name: pos.name,
            currency: pos.currency,
          };
          initialMappings[pos.rawIdentifier] = -1; // -1 represents "Create New"
        }
      });

      setCustomAssets(initialCustom);
      setMappings(initialMappings);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Une erreur est survenue.');
    } finally {
      setIsBusy(false);
    }
  }

  // Import manual CSV File
  async function importFile() {
    if (!file) return;

    const cleanMappings: Record<string, number> = {};
    const unmappedList: string[] = [];

    preview?.positions.forEach((pos) => {
      const val = mappings[pos.rawIdentifier];
      if (val === undefined || val === 0) {
        unmappedList.push(pos.rawIdentifier);
      } else if (val > 0) {
        cleanMappings[pos.rawIdentifier] = val;
      }
    });

    if (unmappedList.length > 0) {
      setError('Veuillez associer ou configurer tous les actifs avant d’importer.');
      return;
    }

    setError(null);
    setIsBusy(true);

    const formData = new FormData();
    formData.append('file', file);
    formData.append('mappings', JSON.stringify(cleanMappings));
    formData.append('customAssets', JSON.stringify(customAssets));
    if (scopedPersonId) {
      formData.append('personId', String(scopedPersonId));
    }

    try {
      const response = await fetch('/api/imports/tr/commit', {
        method: 'POST',
        body: formData,
      });
      const payload = (await response.json()) as ImportResponse;

      if (!response.ok || payload.error) {
        setError(payload.error ?? "L'importation a échoué.");
        return;
      }

      setResult(payload);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Une erreur est survenue.');
    } finally {
      setIsBusy(false);
    }
  }

  const handleMappingChange = (rawIdentifier: string, assetId: number) => {
    setMappings((prev) => ({
      ...prev,
      [rawIdentifier]: assetId,
    }));

    if (assetId === -1 && !customAssets[rawIdentifier]) {
      const pos = preview?.positions.find((p) => p.rawIdentifier === rawIdentifier);
      setCustomAssets((prev) => ({
        ...prev,
        [rawIdentifier]: {
          symbol: pos?.symbol || rawIdentifier,
          name: pos?.name || rawIdentifier,
          currency: pos?.currency || 'EUR',
        },
      }));
    }
  };

  const handleCustomAssetChange = (
    rawIdentifier: string,
    field: 'symbol' | 'name' | 'currency',
    value: string
  ) => {
    setCustomAssets((prev) => ({
      ...prev,
      [rawIdentifier]: {
        ...prev[rawIdentifier],
        [field]: value,
      },
    }));
  };

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
      <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <Upload aria-hidden="true" className="size-5 text-slate-500" />
          <h3 className="text-lg font-semibold text-slate-900">Trade Republic Connect</h3>
        </div>
        {isStatusChecked && (
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                isConnected
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-100'
                  : 'bg-slate-50 text-slate-600 border border-slate-200'
              }`}
            >
              <span
                className={`size-1.5 rounded-full ${isConnected ? 'bg-emerald-500' : 'bg-slate-400'}`}
              />
              {connectionLabel}
            </span>
          </div>
        )}
      </div>

      {/* Tabs */}
      <nav className="flex border-b border-slate-100 mb-6" aria-label="Méthode d'import">
        <button
          className={`pb-2 text-sm font-semibold border-b-2 transition ${
            tab === 'sync'
              ? 'border-slate-900 text-slate-900'
              : 'border-transparent text-slate-500 hover:text-slate-900'
          }`}
          onClick={() => {
            setTab('sync');
            setPreview(null);
            setError(null);
            setResult(null);
          }}
          type="button"
        >
          Synchronisation automatique
        </button>
        <button
          className={`ml-5 pb-2 text-sm font-semibold border-b-2 transition ${
            tab === 'manual'
              ? 'border-slate-900 text-slate-900'
              : 'border-transparent text-slate-500 hover:text-slate-900'
          }`}
          onClick={() => {
            setTab('manual');
            setPreview(null);
            setError(null);
            setResult(null);
          }}
          type="button"
        >
          Import CSV Manuel
        </button>
      </nav>

      {/* Error and Result Alerts */}
      {error && (
        <div className="mb-4 flex gap-2.5 rounded-md bg-red-50 border border-red-100 p-3 text-sm text-red-800">
          <ShieldAlert className="size-4 shrink-0 mt-0.5" />
          <p className="font-medium">{error}</p>
        </div>
      )}
      {result && (
        <div className="mb-4 flex gap-2.5 rounded-md bg-emerald-50 border border-emerald-100 p-3 text-sm text-emerald-800">
          <CheckCircle2 className="size-4 shrink-0 mt-0.5" />
          <p className="font-medium">
            {result.inserted} transactions importées avec succès ({result.duplicates} doublons
            ignorés).
          </p>
        </div>
      )}

      {/* Synchronisation Automatique Tab */}
      {tab === 'sync' && (
        <div className="space-y-5">
          <div className="grid gap-2 sm:grid-cols-5">
            <SyncStep
              active={!isConnected && loginStep === 'idle'}
              done={isConnected}
              label="Connexion"
            />
            <SyncStep active={loginStep === '2fa'} done={isConnected} label="2FA" />
            <SyncStep
              active={isConnected && !preview && !result}
              done={!!preview || !!result}
              label="Sync"
            />
            <SyncStep active={!!preview && !result} done={!!result} label="Vérification" />
            <SyncStep active={!!result} done={!!result} label="Résultat" />
          </div>

          {!isConnected ? (
            loginStep === 'idle' ? (
              <div className="space-y-4">
                <p className="text-sm text-slate-500 leading-relaxed">
                  Connectez l&apos;application directement à votre compte Trade Republic locale. Vos
                  identifiants ne sont jamais envoyés à des serveurs tiers et sont stockés
                  localement sur votre ordinateur.
                </p>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-semibold text-slate-500" htmlFor="phone-input">
                      Numéro de téléphone (format international)
                    </label>
                    <div className="relative">
                      <Smartphone className="absolute left-3 top-2.5 size-4 text-slate-400" />
                      <input
                        className="w-full rounded-md border border-slate-200 py-1.5 pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-slate-400"
                        id="phone-input"
                        placeholder="+33612345678"
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-semibold text-slate-500" htmlFor="pin-input">
                      Code PIN
                    </label>
                    <div className="relative">
                      <Lock className="absolute left-3 top-2.5 size-4 text-slate-400" />
                      <input
                        className="w-full rounded-md border border-slate-200 py-1.5 pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-slate-400"
                        id="pin-input"
                        placeholder="••••"
                        type="password"
                        value={pin}
                        onChange={(e) => setPin(e.target.value)}
                      />
                    </div>
                  </div>
                </div>

                {/* WAF Cookie Option */}
                <div className="rounded-md border border-slate-100 bg-slate-50/50 p-4 space-y-3">
                  <div className="flex items-center gap-2">
                    <Cookie className="size-4 text-slate-500" />
                    <span className="text-xs font-bold text-slate-700">
                      Contournement AWS WAF (Sécurité)
                    </span>
                  </div>

                  <div className="flex gap-4">
                    <label className="flex items-center gap-2 text-xs font-medium text-slate-600 cursor-pointer">
                      <input
                        checked={wafMethod === 'playwright'}
                        name="wafMethod"
                        type="radio"
                        onChange={() => setWafMethod('playwright')}
                      />
                      Automatique (Playwright headless)
                    </label>
                    <label className="flex items-center gap-2 text-xs font-medium text-slate-600 cursor-pointer">
                      <input
                        checked={wafMethod === 'manual'}
                        name="wafMethod"
                        type="radio"
                        onChange={() => setWafMethod('manual')}
                      />
                      Manuel (Fournir le token)
                    </label>
                  </div>

                  {wafMethod === 'manual' && (
                    <div className="flex flex-col gap-1 pt-1.5">
                      <label
                        className="text-xs font-semibold text-slate-500"
                        htmlFor="waf-token-input"
                      >
                        Cookie `aws-waf-token`
                      </label>
                      <textarea
                        className="w-full rounded-md border border-slate-200 p-2 text-xs text-slate-900 outline-none focus:border-slate-400"
                        id="waf-token-input"
                        placeholder="Coller la valeur complète du cookie aws-waf-token..."
                        rows={2}
                        value={wafToken}
                        onChange={(e) => setWafToken(e.target.value)}
                      />
                      <p className="text-[10px] text-slate-400 leading-normal">
                        Pour l&apos;obtenir, connectez-vous sur app.traderepublic.com, inspectez
                        l&apos;onglet Réseau de votre navigateur et récupérez la valeur du cookie
                        `aws-waf-token`.
                      </p>
                    </div>
                  )}
                </div>

                <button
                  className="w-full flex items-center justify-center gap-2 rounded-md bg-slate-950 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-slate-900 disabled:opacity-50"
                  disabled={isBusy || !phone || !pin}
                  onClick={initiateLogin}
                  type="button"
                >
                  <KeyRound className="size-4" />
                  Se connecter
                </button>
              </div>
            ) : (
              <div className="rounded-md border border-amber-200 bg-amber-50/30 p-4 space-y-4">
                <div className="flex gap-2">
                  <Smartphone className="size-5 text-amber-600 shrink-0 mt-0.5 animate-pulse" />
                  <div>
                    <h4 className="text-sm font-semibold text-amber-900">
                      Vérification 2FA requise
                    </h4>
                    <p className="mt-1 text-xs text-amber-700 leading-relaxed">
                      Saisissez le code de vérification reçu sur votre téléphone ou application
                      Trade Republic.{countdown > 0 ? ` (${countdown}s)` : ''}
                    </p>
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-xs font-semibold text-slate-500" htmlFor="2fa-input">
                    Code de vérification (4 chiffres)
                  </label>
                  <input
                    className="w-32 rounded-md border border-slate-200 px-3 py-1.5 text-center text-sm font-bold tracking-widest text-slate-950 outline-none focus:border-slate-400"
                    id="2fa-input"
                    maxLength={4}
                    placeholder="0000"
                    type="text"
                    value={code2fa}
                    onChange={(e) => setCode2fa(e.target.value)}
                  />
                </div>

                <div className="flex gap-2">
                  <button
                    className="rounded-md bg-amber-600 px-4 py-2 text-xs font-medium text-white transition hover:bg-amber-700 disabled:opacity-50"
                    disabled={isBusy || code2fa.length < 4}
                    onClick={completeLogin}
                    type="button"
                  >
                    Valider le code
                  </button>
                  <button
                    className="rounded-md border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-600 transition hover:bg-slate-50"
                    onClick={() => {
                      setLoginStep('idle');
                      setCode2fa('');
                    }}
                    type="button"
                  >
                    Annuler
                  </button>
                </div>
              </div>
            )
          ) : (
            <div className="space-y-4">
              <div className="flex items-center gap-3 rounded-md bg-emerald-50/50 border border-emerald-100 p-4">
                <ShieldCheck className="size-6 text-emerald-600 shrink-0" />
                <div>
                  <h4 className="text-sm font-semibold text-emerald-950">Accès sécurisé activé</h4>
                  <p className="text-xs text-emerald-700 mt-0.5">
                    Connecté avec le numéro :{' '}
                    <strong className="font-mono">{savedPhone || 'numéro masqué'}</strong>
                  </p>
                </div>
              </div>

              <div className="flex gap-3">
                <button
                  className="flex-1 flex items-center justify-center gap-2 rounded-md bg-slate-950 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-900 disabled:opacity-50"
                  disabled={isBusy}
                  onClick={triggerSync}
                  type="button"
                >
                  <RefreshCw className={`size-4 ${isBusy ? 'animate-spin' : ''}`} />
                  Lancer la synchronisation
                </button>
                <button
                  className="flex items-center justify-center gap-2 rounded-md border border-red-200 px-3 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 transition"
                  onClick={() => setResetConfirmOpen(true)}
                  title="Déconnexion"
                  type="button"
                >
                  <LogOut className="size-4" />
                </button>
              </div>

              {resetConfirmOpen && (
                <div className="rounded-md border border-red-200 bg-red-50 p-4">
                  <h4 className="text-sm font-semibold text-red-900">
                    Réinitialiser la session Trade Republic ?
                  </h4>
                  <p className="mt-1 text-xs text-red-700">
                    Cette action supprime les identifiants et cookies pytr stockés localement. Une
                    nouvelle connexion 2FA sera nécessaire.
                  </p>
                  <div className="mt-3 flex gap-2">
                    <button
                      className="rounded-md bg-red-700 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-red-800 disabled:opacity-50"
                      disabled={isBusy}
                      onClick={handleResetCredentials}
                      type="button"
                    >
                      Réinitialiser
                    </button>
                    <button
                      className="rounded-md border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 transition hover:bg-red-50"
                      disabled={isBusy}
                      onClick={() => setResetConfirmOpen(false)}
                      type="button"
                    >
                      Annuler
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Import CSV Manuel Tab */}
      {tab === 'manual' && (
        <div className="space-y-4">
          <p className="text-sm text-slate-500 leading-relaxed">
            Vous pouvez également importer un fichier CSV exporté depuis votre espace Trade
            Republic.
          </p>

          <div className="grid gap-3 md:grid-cols-[1fr_auto_auto]">
            <input
              accept=".csv,text/csv"
              className="rounded-md border border-slate-200 px-3 py-2 text-sm"
              onChange={(event) => {
                setFile(event.target.files?.[0] ?? null);
                setPreview(null);
                setResult(null);
                setError(null);
                setSyncCsv('');
                setMappings({});
              }}
              type="file"
            />
            <button
              className="rounded-md border border-slate-200 px-4 py-2 text-sm font-medium transition hover:bg-slate-50 disabled:opacity-50"
              disabled={isBusy || !file}
              onClick={previewFile}
              type="button"
            >
              Aperçu
            </button>
            <button
              className="rounded-md bg-slate-950 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-900 disabled:opacity-50"
              disabled={isBusy || !preview || !!syncCsv}
              onClick={importFile}
              type="button"
            >
              Importer
            </button>
          </div>
        </div>
      )}

      {/* Detailed Verification Screen */}
      {preview && (
        <div className="mt-6 border-t border-slate-150 pt-6 space-y-6">
          {/* Metrics summary */}
          <div className="grid gap-4 sm:grid-cols-4">
            <PreviewMetric label="Lignes lues" value={String(preview.parsed)} />
            <PreviewMetric label="Ignorées" value={String(preview.skipped)} />
            <PreviewMetric
              label="Créés / Mappés"
              value={`${Object.values(mappings).filter((v) => v === -1).length} / ${Object.values(mappings).filter((v) => v > 0).length}`}
            />
            <PreviewMetric
              label="Statut"
              value={Object.values(mappings).some((v) => v === 0) ? 'Mapping requis' : 'Prêt'}
            />
          </div>

          {preview.skipped > 0 && (
            <div className="rounded-md border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
              <span className="font-semibold text-slate-800">Lignes ignorées : </span>
              {Object.entries(preview.skippedReasons ?? {})
                .map(([reason, count]) => `${formatSkippedReason(reason)} (${count})`)
                .join(', ')}
            </div>
          )}

          {/* Account valuations and cash balances (Global messages) */}
          <div className="space-y-3">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Valorisation globale des comptes
            </h4>
            <div className="grid gap-4 sm:grid-cols-2">
              {preview.accounts.map((acc) => (
                <div
                  key={acc.accountName}
                  className="rounded-lg border border-slate-200 bg-slate-50/50 p-4 shadow-sm space-y-3"
                >
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                    <span className="font-bold text-slate-800 text-sm">{acc.accountName}</span>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-600">
                      {acc.currency}
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs text-slate-500">
                      <span>Liquidités :</span>
                      <span className="font-medium text-slate-700">
                        {formatEuros(acc.currentCashCents)} ➔{' '}
                        <strong className="text-slate-900 font-bold">
                          {formatEuros(acc.projectedCashCents)}
                        </strong>{' '}
                        ({acc.netCashChangeCents >= 0 ? '+' : ''}
                        {formatEuros(acc.netCashChangeCents)})
                      </span>
                    </div>

                    <div className="flex justify-between text-xs text-slate-500">
                      <span>Titres :</span>
                      <span className="font-medium text-slate-700">
                        {formatEuros(acc.currentAssetsValuationCents)} ➔{' '}
                        <strong className="text-slate-900 font-bold">
                          {formatEuros(acc.projectedAssetsValuationCents)}
                        </strong>
                      </span>
                    </div>

                    <div className="flex justify-between border-t border-slate-100 pt-2 text-sm">
                      <span className="font-semibold text-slate-700">Valorisation totale :</span>
                      <strong className="text-slate-950 font-extrabold text-base">
                        {formatEuros(acc.projectedTotalValuationCents)}
                      </strong>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Positions Table */}
          <div className="space-y-3">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Vérification des positions
            </h4>
            <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50 text-slate-500 font-semibold uppercase">
                    <th className="px-4 py-3">Actif CSV (ISIN/Nom)</th>
                    <th className="px-4 py-3">Quantité</th>
                    <th className="px-4 py-3">Cours</th>
                    <th className="px-4 py-3">Valorisation</th>
                    <th className="px-4 py-3">Mapping / Configuration de l&apos;actif</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {preview.positions.map((pos) => {
                    const isNew = mappings[pos.rawIdentifier] === -1;
                    return (
                      <tr
                        key={`${pos.accountName}-${pos.rawIdentifier}`}
                        className="hover:bg-slate-50/50"
                      >
                        <td className="px-4 py-3">
                          <div className="font-bold text-slate-900">{pos.rawIdentifier}</div>
                          <div
                            className="text-slate-400 text-[10px] max-w-[200px] truncate"
                            title={pos.rawName}
                          >
                            {pos.rawName}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-slate-600 font-medium">
                          {pos.currentQuantity.toFixed(4)} ➔{' '}
                          <span
                            className={
                              pos.netQuantityChange >= 0
                                ? 'text-emerald-600 font-bold'
                                : 'text-rose-600 font-bold'
                            }
                          >
                            {pos.projectedQuantity.toFixed(4)}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-slate-500 font-mono">
                          {(pos.latestPriceCents / 100).toFixed(2)} {pos.priceCurrency}
                        </td>
                        <td className="px-4 py-3 font-bold text-slate-900 font-mono">
                          {formatEuros(pos.projectedValuationCents)}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                            <select
                              aria-label={`Mapping pour ${pos.rawIdentifier}`}
                              className="rounded border border-slate-200 bg-white px-2 py-1 text-xs text-slate-800 outline-none focus:border-slate-400 w-48"
                              value={mappings[pos.rawIdentifier] ?? 0}
                              onChange={(e) =>
                                handleMappingChange(pos.rawIdentifier, Number(e.target.value))
                              }
                            >
                              <option value={0}>-- Choisir un actif existant --</option>
                              <option value={-1}>-- Créer un nouvel actif --</option>
                              {assets.map((a) => (
                                <option key={a.id} value={a.id}>
                                  {a.symbol} - {a.name}
                                </option>
                              ))}
                            </select>

                            {isNew && (
                              <div className="flex gap-1.5 items-center bg-slate-50 p-1.5 rounded border border-slate-100">
                                <div className="flex flex-col gap-0.5">
                                  <label className="text-[9px] font-bold text-slate-400">
                                    Symbole
                                  </label>
                                  <input
                                    aria-label="Symbole"
                                    type="text"
                                    className="w-16 px-1.5 py-0.5 border border-slate-200 rounded text-xs outline-none bg-white font-bold"
                                    value={customAssets[pos.rawIdentifier]?.symbol || ''}
                                    onChange={(e) =>
                                      handleCustomAssetChange(
                                        pos.rawIdentifier,
                                        'symbol',
                                        e.target.value
                                      )
                                    }
                                  />
                                </div>
                                <div className="flex flex-col gap-0.5">
                                  <label className="text-[9px] font-bold text-slate-400">Nom</label>
                                  <input
                                    aria-label="Nom de l'actif"
                                    type="text"
                                    className="w-28 px-1.5 py-0.5 border border-slate-200 rounded text-xs outline-none bg-white"
                                    value={customAssets[pos.rawIdentifier]?.name || ''}
                                    onChange={(e) =>
                                      handleCustomAssetChange(
                                        pos.rawIdentifier,
                                        'name',
                                        e.target.value
                                      )
                                    }
                                  />
                                </div>
                                <div className="flex flex-col gap-0.5">
                                  <label className="text-[9px] font-bold text-slate-400">
                                    Devise
                                  </label>
                                  <select
                                    aria-label="Devise"
                                    className="px-1.5 py-0.5 border border-slate-200 rounded bg-white text-xs outline-none w-16"
                                    value={customAssets[pos.rawIdentifier]?.currency || 'EUR'}
                                    onChange={(e) =>
                                      handleCustomAssetChange(
                                        pos.rawIdentifier,
                                        'currency',
                                        e.target.value
                                      )
                                    }
                                  >
                                    <option value="EUR">EUR</option>
                                    <option value="USD">USD</option>
                                    <option value="CHF">CHF</option>
                                    <option value="GBP">GBP</option>
                                  </select>
                                </div>
                              </div>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Transactions List */}
          <div className="space-y-3">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Détails des opérations lues
            </h4>
            <div className="max-h-64 overflow-y-auto rounded-lg border border-slate-200 bg-white">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50 text-slate-500 font-semibold uppercase sticky top-0">
                    <th className="px-4 py-2 bg-slate-50">Date</th>
                    <th className="px-4 py-2 bg-slate-50">Compte</th>
                    <th className="px-4 py-2 bg-slate-50">Opération</th>
                    <th className="px-4 py-2 bg-slate-50">Actif</th>
                    <th className="px-4 py-2 bg-slate-50">Quantité</th>
                    <th className="px-4 py-2 bg-slate-50">Prix Unit.</th>
                    <th className="px-4 py-2 bg-slate-50">Montant Net</th>
                    <th className="px-4 py-2 bg-slate-50">Statut</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {preview.transactions.map((tx, idx) => (
                    <tr
                      key={idx}
                      className={`hover:bg-slate-50/50 ${tx.isDuplicate ? 'opacity-50 bg-slate-50/20' : ''}`}
                    >
                      <td className="px-4 py-2 font-mono text-slate-500">{tx.date}</td>
                      <td className="px-4 py-2 text-slate-500">{tx.accountName}</td>
                      <td className="px-4 py-2">
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">
                          {tx.type}
                        </span>
                      </td>
                      <td className="px-4 py-2 font-medium text-slate-950">
                        {tx.name}{' '}
                        {tx.rawIdentifier && (
                          <span className="text-slate-400 font-normal">({tx.rawIdentifier})</span>
                        )}
                      </td>
                      <td className="px-4 py-2 font-mono text-slate-600">
                        {tx.quantity > 0 ? tx.quantity.toFixed(4) : '--'}
                      </td>
                      <td className="px-4 py-2 font-mono text-slate-500">
                        {tx.unitPriceCents > 0 ? `${(tx.unitPriceCents / 100).toFixed(2)}` : '--'}
                      </td>
                      <td
                        className={`px-4 py-2 font-bold font-mono ${
                          tx.type === 'ACHAT' || tx.type === 'CASH_OUT'
                            ? 'text-slate-700'
                            : 'text-emerald-700'
                        }`}
                      >
                        {tx.type === 'ACHAT' || tx.type === 'CASH_OUT' ? '-' : '+'}
                        {formatEuros(tx.amountCents)}
                      </td>
                      <td className="px-4 py-2">
                        {tx.isDuplicate ? (
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-400">
                            Déjà importée
                          </span>
                        ) : (
                          <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 border border-emerald-100">
                            Nouvelle
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Import Button */}
          <div className="mt-4 flex justify-end gap-3 border-t border-slate-100 pt-4">
            <button
              className="rounded-md border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50"
              onClick={() => {
                setPreview(null);
                setSyncCsv('');
                setError(null);
                setResult(null);
              }}
              type="button"
            >
              Annuler
            </button>
            <button
              className="rounded-md bg-slate-950 px-5 py-2 text-xs font-semibold text-white transition hover:bg-slate-900 disabled:opacity-50"
              disabled={isBusy || Object.values(mappings).some((v) => v === 0)}
              onClick={syncCsv ? commitSync : importFile}
              type="button"
            >
              Confirmer l&apos;importation
            </button>
          </div>
        </div>
      )}

      {/* pytr Library Management Panel */}
      <div className="mt-8 border-t border-slate-150 pt-6">
        <details className="rounded-lg bg-slate-50 p-4 border border-slate-100">
          <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-semibold text-slate-900">
            <Settings className="size-4 text-slate-500" />
            Maintenance pytr
          </summary>
          <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5">
              <div>
                <p className="text-xs text-slate-500 mt-1">
                  Version installée localement :{' '}
                  <strong className="font-mono text-slate-700">
                    {pytrVersion || 'Recherche...'}
                  </strong>
                </p>
                {updateMessage && (
                  <p className="text-[11px] font-medium text-emerald-700 mt-1 flex items-center gap-1">
                    <CheckCircle2 className="size-3" />
                    {updateMessage}
                  </p>
                )}
              </div>
            </div>
            <button
              className="flex items-center justify-center gap-2 rounded-md border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 shrink-0"
              disabled={updatingPytr}
              onClick={handleUpdatePytr}
              type="button"
            >
              <RefreshCw className={`size-3 ${updatingPytr ? 'animate-spin' : ''}`} />
              Mettre à jour pytr
            </button>
          </div>
        </details>
      </div>
    </div>
  );
}

function SyncStep({ active, done, label }: { active: boolean; done: boolean; label: string }) {
  return (
    <div
      className={`rounded-md border px-3 py-2 text-center text-xs font-semibold ${
        done
          ? 'border-emerald-100 bg-emerald-50 text-emerald-700'
          : active
            ? 'border-slate-300 bg-white text-slate-950'
            : 'border-slate-100 bg-slate-50 text-slate-400'
      }`}
    >
      {label}
    </div>
  );
}

function formatSkippedReason(reason: string): string {
  if (reason.startsWith('unsupported_type:')) {
    const type = reason.replace('unsupported_type:', '');
    return `type non portefeuille "${type}"`;
  }

  const labels: Record<string, string> = {
    invalid_date: 'date invalide',
    missing_amount: 'montant manquant',
    missing_identifier: 'identifiant manquant',
    missing_quantity: 'quantité manquante',
    missing_required_columns: 'colonnes requises manquantes',
  };

  return labels[reason] ?? reason;
}

function PreviewMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md bg-slate-50 p-3">
      <p className="text-xs font-medium uppercase text-slate-500">{label}</p>
      <p className="mt-1 text-lg font-semibold text-slate-950">{value}</p>
    </div>
  );
}
