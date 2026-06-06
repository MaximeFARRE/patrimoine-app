# Audit phase 1 - Stabilisation

Date initiale: 2026-05-31
Derniere mise a jour: 2026-05-31
Branche initiale: `feat/finalization-plan`

## Objectif

Valider l'etat technique de depart avant d'implementer les phases restantes du plan de finalisation.

Ce document reste une trace d'audit. Les plans actifs sont maintenant:

- `docs/PATRIMOINE_PLAN_GLOBAL.md`;
- `docs/PATRIMOINE_PLAN_FINALISATION.md`.

## Checks lances lors de l'audit initial

| Check                   |           Resultat | Notes                                                                     |
| ----------------------- | -----------------: | ------------------------------------------------------------------------- |
| `npm run lint`          |                 OK | Aucune erreur ESLint remontee.                                            |
| `npm run test -- --run` |                 OK | 8 fichiers de test, 31 tests passes. Warning Node `DEP0205` non bloquant. |
| `npx tsc --noEmit`      | OK apres correctif | Echouait initialement sur les inputs readonly des tests dashboard.        |
| `npm run build`         |                 OK | Build Next.js 16.2.6 reussi. Warning Node `DEP0205` non bloquant.         |

## Correctif applique pendant l'audit

Fichier:

- `lib/domain/dashboard.ts`

Changement:

- `computeAccountBalances`, `computeDashboardSummary` et les helpers internes acceptent maintenant des `ReadonlyArray`.
- Le comportement metier ne change pas: les calculs lisaient deja les listes sans les muter.

Raison:

- `npx tsc --noEmit` incluait les fichiers de test et echouait car les fixtures `as const` etaient readonly.

Commit:

- `3346db3 fix: accept readonly dashboard inputs`

## Dettes identifiees et etat actuel

| Sujet                                                  | Etat 2026-05-31      | Notes                                                                                                 |
| ------------------------------------------------------ | -------------------- | ----------------------------------------------------------------------------------------------------- |
| `features/projections/projections-page.tsx` trop dense | traite partiellement | Les onglets et formulaires ont ete extraits dans `features/projections/components/`.                  |
| `features/portfolio/portfolio-page.tsx` trop dense     | ouvert               | L'ecran reste volumineux et merite encore une extraction par onglet/formulaire.                       |
| Alertes natives `alert()` / `confirm()`                | ouvert               | A remplacer par un dialogue UI coherent.                                                              |
| Prix ou FX manquants en portefeuille                   | traite               | La valorisation nullable et les diagnostics explicites sont en place.                                 |
| `features/cashflow/cashflow-page.tsx` et `monthsCount` | ouvert               | Le libelle change, mais la query actuelle charge encore 12 mois depuis la route.                      |
| Sankey custom flux                                     | ouvert               | Acceptable MVP, mais a isoler avant d'ajouter des interactions.                                       |
| Libelles accents/casing                                | traite               | Passe d'harmonisation UI effectuee.                                                                   |
| Alertes qualite transverses                            | traite               | `lib/domain/data-quality.ts` et affichages metier sont en place.                                      |
| Tests domaine                                          | traite partiellement | Dashboard, cashflow, data quality, portfolio, projections et plusieurs actions/queries sont couverts. |

## Revue des gros fichiers

| Fichier                                     | Constat actuel                                                                                 |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `features/projections/projections-page.tsx` | Page toujours importante mais mieux decoupee via composants locaux.                            |
| `features/portfolio/portfolio-page.tsx`     | Ecran encore dense: formulaires actifs/operations/prix/FX, feedback local, charts et tableaux. |
| `features/cashflow/cashflow-page.tsx`       | Taille raisonnable; le Sankey custom et le switch de periode restent a clarifier.              |
| `features/imports/data-page.tsx`            | Page dense mais lisible: qualite, sync, Bankin, mapping et historique.                         |

## Recommandations restantes

1. Remplacer les dialogues navigateur par des composants UI.
2. Extraire progressivement `features/portfolio/portfolio-page.tsx`.
3. Rendre le choix de periode flux vraiment dynamique cote query.
4. Ajouter des tests autour des queries portefeuille/projections.
5. Documenter les pre-requis de `scripts/sync_market_data.py`.

## Decision

La base reste suffisamment saine pour poursuivre la stabilisation MVP. Les phases initialement prioritaires (qualite donnees, rollback import, mapping, comptes, transactions, portefeuille, projections, scopes) ont largement ete livrees; les prochaines passes doivent cibler l'ergonomie, les tests manquants et la documentation d'usage.
