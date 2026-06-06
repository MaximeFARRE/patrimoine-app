# Legacy Mapping

Derniere mise a jour: 2026-05-31

Ce document suit la correspondance entre l'ancien projet PyQt/Python et la nouvelle app Next.js.

Projet legacy:

```text
/Users/macbook/Documents/Projet perso/portfolio-tracker
```

## Valeurs de statut

- `typescript`: porte ou reconstruit en TypeScript.
- `legacy-python`: appele temporairement via un adaptateur explicite.
- `reference`: conserve comme reference de comparaison, sans appel runtime.
- `deferred`: volontairement reporte.
- `dropped`: abandonne dans la V2.

## Domaines

| Zone legacy                      | Zone V2                         | Statut          | Notes                                                               |
| -------------------------------- | ------------------------------- | --------------- | ------------------------------------------------------------------- |
| `services/cashflow.py`           | `lib/domain/cashflow.ts`        | `typescript`    | Revenus, depenses, epargne, categories et series mensuelles.        |
| `services/snapshots*.py`         | `lib/domain/dashboard.ts`       | `typescript`    | Patrimoine net, liquidites, dette, actifs investis et allocation.   |
| `services/imports.py`            | `features/imports`              | `typescript`    | Bankin CSV, preview, dedoublonnage, rollback et mapping categories. |
| `services/repositories.py`       | `lib/db` + `features/*/queries` | `typescript`    | SQLite local, migrations, schema et requetes par domaine.           |
| `services/projections.py`        | `lib/domain/projections.ts`     | `typescript`    | Trajectoire deterministe, inflation, buckets et dettes.             |
| `services/prevision*.py`         | `lib/domain/projections.ts`     | `typescript`    | Monte Carlo, stress tests, percentiles et scenarios.                |
| `services/credits.py`            | `lib/domain/credits.ts`         | `typescript`    | Echeancier d'amortissement et capital restant du.                   |
| `services/bourse_analytics.py`   | `lib/domain/portfolio.ts`       | `typescript`    | Positions, valorisation, dividendes, PnL marche et FX.              |
| `services/efficient_frontier.py` | Non porte                       | `deferred`      | Analyse avancee reportee apres stabilisation MVP.                   |
| Sync marche `yfinance`           | `scripts/sync_market_data.py`   | `legacy-python` | Lance via `lib/legacy/sync-market-data.ts`.                         |
| PyQt pages and panels            | `app/` et `features/*`          | `dropped`       | Les ecrans PyQt servent seulement de reference UX/metier.           |

## Metriques principales

| Metrique                  | Source legacy               | Source V2                                             | Statut       |
| ------------------------- | --------------------------- | ----------------------------------------------------- | ------------ |
| Patrimoine net            | snapshots services          | `lib/domain/dashboard.ts`                             | `typescript` |
| Liquidites                | `liquidites.py` / snapshots | `lib/domain/dashboard.ts`                             | `typescript` |
| Dette restante            | `services/credits.py`       | `lib/domain/dashboard.ts` + `lib/domain/credits.ts`   | `typescript` |
| Revenus mensuels          | `services/cashflow.py`      | `lib/domain/cashflow.ts`                              | `typescript` |
| Depenses mensuelles       | `services/cashflow.py`      | `lib/domain/cashflow.ts`                              | `typescript` |
| Taux d'epargne            | `services/cashflow.py`      | `lib/domain/cashflow.ts`                              | `typescript` |
| Revenus passifs           | cashflow + portefeuille     | `lib/domain/cashflow.ts` + `lib/domain/portfolio.ts`  | `typescript` |
| Allocation                | snapshots et asset mappings | `lib/domain/dashboard.ts` + `lib/domain/portfolio.ts` | `typescript` |
| Valorisation portefeuille | portfolio legacy            | `lib/domain/portfolio.ts`                             | `typescript` |
| PnL marche / FX           | portfolio legacy            | `lib/domain/portfolio.ts`                             | `typescript` |
| Projection deterministe   | `services/projections.py`   | `lib/domain/projections.ts`                           | `typescript` |
| Monte Carlo / stress      | `services/prevision*.py`    | `lib/domain/projections.ts`                           | `typescript` |

## Ecarts assumes

- La V2 calcule les montants en centimes quand les metriques financieres s'y pretent.
- La V2 privilegie la transaction unique comme source des flux au lieu de tables separees revenus/depenses.
- Le dashboard V2 lit la dette depuis le solde reel des comptes `loan`; les projections utilisent l'echeancier theorique.
- La V2 signale explicitement les prix ou FX manquants au lieu de produire une valorisation silencieusement fausse.
- Les vues PyQt ne sont pas portees telles quelles; elles servent de reference fonctionnelle uniquement.

## Zones encore ouvertes

- Strategie d'analyse avancee type efficient frontier.
- Import Trade Republic complet.
- Documentation precise des formats d'import externes.
- Packaging desktop final si le wrapper local ne suffit plus.
