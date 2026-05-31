# Audit phase 1 - Stabilisation

Date: 2026-05-31
Branche: `feat/finalization-plan`

## Objectif

Valider l'etat technique de depart avant d'implementer les phases restantes du plan de finalisation.

## Checks lances

| Check                   |           Resultat | Notes                                                                     |
| ----------------------- | -----------------: | ------------------------------------------------------------------------- |
| `npm run lint`          |                 OK | Aucune erreur ESLint remontee.                                            |
| `npm run test -- --run` |                 OK | 8 fichiers de test, 31 tests passes. Warning Node `DEP0205` non bloquant. |
| `npx tsc --noEmit`      | OK apres correctif | Echouait initialement sur les inputs readonly des tests dashboard.        |
| `npm run build`         |                 OK | Build Next.js 16.2.6 reussi. Warning Node `DEP0205` non bloquant.         |

## Correctif applique

Fichier:

- `lib/domain/dashboard.ts`

Changement:

- `computeAccountBalances`, `computeDashboardSummary` et les helpers internes acceptent maintenant des `ReadonlyArray`.
- Le comportement metier ne change pas: les calculs lisaient deja les listes sans les muter.

Raison:

- `npx tsc --noEmit` incluait les fichiers de test et echouait car les fixtures `as const` etaient readonly.

Commit:

- `3346db3 fix: accept readonly dashboard inputs`

## Revue des gros fichiers

| Fichier                                     | Taille observee | Constat                                                                                                      |
| ------------------------------------------- | --------------: | ------------------------------------------------------------------------------------------------------------ |
| `features/projections/projections-page.tsx` |      898 lignes | Ecran client tres dense: onglets, calculs memoises, formulaires credit, actions serveur, alertes navigateur. |
| `features/portfolio/portfolio-page.tsx`     |      945 lignes | Ecran client tres dense: onglets, formulaires actifs/operations/prix/FX, feedback local, charts et tableaux. |
| `features/cashflow/cashflow-page.tsx`       |      397 lignes | Taille plus raisonnable, mais le Sankey custom et le switch 12/24 mois meritent une passe de clarification.  |

## Dettes courtes a traiter

1. `features/projections/projections-page.tsx`
   - Extraire les sections en composants locaux par onglet.
   - Remplacer les `alert()` / `confirm()` par un feedback UI coherent.
   - Garder les appels a `lib/domain/projections.ts` comme seule source de calcul metier.
   - Surveiller les valeurs par defaut codees dans l'ecran (`20` ans, objectif `250000`, date du jour).

2. `features/portfolio/portfolio-page.tsx`
   - Extraire les onglets et formulaires pour reduire le fichier.
   - Remplacer le `confirm()` natif par un composant de confirmation coherent avec le reste de l'app.
   - Fiabiliser la qualite de donnees: un prix ou FX manquant ne doit pas devenir silencieusement une valeur `0`.
   - Revoir l'usage de `latestPriceCents === 0` comme signal de prix manquant.

3. `features/cashflow/cashflow-page.tsx`
   - Le state `monthsCount` change seulement l'affichage du libelle, car les donnees viennent de `initialData`.
   - Le Sankey custom peut rester pour le MVP, mais il devrait etre isole dans un composant dedie avant d'ajouter plus d'interactions.
   - Verifier l'affichage mobile/tablette du Sankey et des graphiques.

4. Dette transversale
   - Harmoniser les libelles accentues dans l'UI lors de la phase UX.
   - Centraliser progressivement les alertes de qualite des donnees pour reutilisation dashboard, flux, portefeuille et donnees.
   - Continuer a ajouter des tests au niveau `lib/domain` ou `features/*/queries` avant de complexifier les ecrans.

## Decision

La base est suffisamment saine pour poursuivre le plan.

Prochaine phase recommandee: Phase 2, qualite des donnees.
