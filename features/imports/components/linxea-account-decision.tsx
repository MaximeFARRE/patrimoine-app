import type { LinxeaImportDecision, LinxeaPreview } from '../linxea-import-types';

export function LinxeaAccountDecisionPanel({
  preview,
  decision,
  onChange,
}: {
  preview: LinxeaPreview;
  decision: LinxeaImportDecision;
  onChange: (decision: LinxeaImportDecision) => void;
}) {
  return (
    <section className="mt-5 rounded-md border border-slate-200 p-4">
      <h4 className="text-sm font-semibold text-slate-950">Compte de destination</h4>
      <p className="mt-1 text-xs text-slate-500">
        Contrat {preview.contractName} - relevé du {formatDate(preview.statementDate)}
      </p>
      <div className="mt-3 grid gap-3 md:grid-cols-[180px_1fr]">
        <select
          className="rounded-md border border-slate-200 px-3 py-2 text-sm"
          onChange={(event) => {
            if (event.target.value === 'map') {
              onChange({ action: 'map', accountId: preview.mappedAccountId ?? undefined });
            } else {
              onChange({ action: 'create', accountName: preview.contractName });
            }
          }}
          value={decision.action}
        >
          <option value="create">Créer le compte</option>
          <option disabled={preview.existingAccounts.length === 0} value="map">
            Associer à un compte
          </option>
        </select>

        {decision.action === 'map' ? (
          <select
            className="rounded-md border border-slate-200 px-3 py-2 text-sm"
            onChange={(event) => onChange({ action: 'map', accountId: Number(event.target.value) })}
            value={decision.accountId ?? ''}
          >
            <option value="">Choisir un compte existant</option>
            {preview.existingAccounts.map((account) => (
              <option key={account.id} value={account.id}>
                {account.personName} - {account.name}
              </option>
            ))}
          </select>
        ) : (
          <input
            className="rounded-md border border-slate-200 px-3 py-2 text-sm"
            onChange={(event) => onChange({ action: 'create', accountName: event.target.value })}
            placeholder="Nom du compte"
            value={decision.accountName ?? preview.contractName}
          />
        )}
      </div>
    </section>
  );
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeZone: 'UTC' }).format(
    new Date(`${value}T00:00:00.000Z`)
  );
}
