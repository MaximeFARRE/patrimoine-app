# Plan de finalisation - Patrimoine App

Derniere mise a jour: 2026-05-31

Ce document suit l'etat du MVP apres les changements recents. Il remplace l'ancien plan lineaire par une lecture d'avancement: ce qui est livre, ce qui reste a stabiliser, et les checks attendus.

## Synthese

| Phase | Sujet                      | Etat                | Notes                                                                     |
| ----: | -------------------------- | ------------------- | ------------------------------------------------------------------------- |
|     1 | Audit et stabilisation     | livre               | Audit consigne dans `PATRIMOINE_PHASE_1_AUDIT.md`.                        |
|     2 | Qualite des donnees        | livre               | Score, severites et alertes transverses.                                  |
|     3 | Rollback import Bankin     | livre               | Batchs historises et annulation des transactions importees.               |
|     4 | Mapping categories Bankin  | livre               | Mapping editable et applique au parsing/import.                           |
|     5 | Comptes detailles          | livre               | Liste comptes et route `/comptes/[id]`.                                   |
|     6 | Edition basique            | livre               | CRUD comptes et transactions.                                             |
|     7 | Portefeuille fiabilise     | livre, a surveiller | Valorisation nullable, alertes prix/FX, tests domaine.                    |
|     8 | Sync marche                | livre, legacy       | Server action vers adaptateur Python `sync_market_data.py`.               |
|     9 | Projections simplifiees    | livre               | Onglets extraits, presets et credits.                                     |
|    10 | Parite legacy ciblee       | livre documentaire  | Checklist metriques mise a jour.                                          |
|    11 | UX finale MVP              | partiel             | Navigation et libelles harmonises; derniers dialogues natifs a remplacer. |
|    12 | Scopes personne et famille | livre               | Selecteur global et filtrage des principales queries.                     |

## Ce qui est maintenant livre

### Socle technique

- Next.js 16.2.6 + React 19.2.
- SQLite via `better-sqlite3`.
- Migrations dans `lib/db/migrations.ts` et schema dans `lib/db/schema.sql`.
- Seed demo avec personne, comptes, transactions, actifs, prix, FX et presets.
- Husky, Commitlint, Prettier, ESLint, Knip, Vitest.

### Navigation produit

- Shell applicatif dans `components/app-shell.tsx`.
- Navigation: vue d'ensemble, comptes, transactions, flux, portefeuille, projections, donnees.
- Selecteur `Famille` / personne dans `components/scope-switcher.tsx`.
- Routes dynamiques forcees pour lire la base locale.

### Donnees et import

- Import Bankin CSV avec preview.
- Dedoublonnage par empreinte normalisee.
- Tables `import_batches` et `import_rows`.
- Rollback de batch.
- Mapping editable des categories Bankin.
- Sync marche via server action et script Python legacy.

### Comptes et transactions

- Creation, edition et suppression de comptes.
- Creation, edition et suppression de transactions manuelles.
- Detail compte avec solde et operations recentes.
- Filtres transactions par compte, direction et recherche texte.

### Qualite de donnees

- Score qualite.
- Alertes pour transactions non categorisees, comptes sans etablissement, comptes sans mouvement recent, prix manquants, prix anciens, FX manquants, imports anciens, historique cashflow incomplet et credits sans contrat.
- Affichage sur `/donnees` et resume sur les ecrans metier concernes.

### Portefeuille

- Creation d'actifs.
- Operations `ACHAT`, `VENTE`, `DIVIDENDE`.
- Prix manuels et taux FX.
- Positions, valorisation, dividendes, PnL marche et FX.
- Diagnostics explicites quand une valorisation n'est pas calculable.

### Projections

- Moteur deterministe TypeScript.
- Simulation Monte Carlo TypeScript.
- Stress tests TypeScript.
- Presets sauvegardables par scope.
- Credits avec contrat et echeancier d'amortissement.
- Page decoupee en onglets et composants locaux.

## Reste a finaliser

### Priorite 1 - UX et robustesse

- Remplacer les derniers `alert()` / `confirm()` natifs par `components/dialog.tsx` ou un composant confirme dedie.
- Verifier les ecrans denses sur mobile/tablette: flux, portefeuille, projections, donnees.
- Rendre le choix 12/24 mois du flux effectif cote query, pas seulement cote affichage.
- Normaliser les messages d'erreur des server actions.

### Priorite 2 - Tests

- Ajouter des tests de queries pour `features/portfolio/queries.ts`.
- Ajouter des tests de queries/actions pour `features/projections`.
- Ajouter des tests de bout en bout legers sur les workflows Bankin, transactions et comptes si l'outillage est retenu.
- Maintenir les tests `lib/domain` pour chaque ecart legacy documente.

### Priorite 3 - Documentation produit

- Documenter le format CSV Bankin accepte.
- Documenter le fonctionnement du score qualite.
- Documenter le mode d'emploi de la sync marche et ses pre-requis Python.
- Clarifier la strategie desktop: `patrimoine.command` court terme, `src-tauri/` optionnel.

## Regle d'execution

Pour chaque prochaine phase:

1. relire `AGENTS.md`;
2. verifier `git status --short --branch`;
3. garder une branche hors `main`;
4. modifier un sujet coherent a la fois;
5. lancer les checks pertinents;
6. committer avec un message Conventional Commit;
7. ne pas committer de donnees locales, imports, exports ou secrets.

## Checks avant livraison

Checks projet complets:

```bash
npm run format:check
npm run lint
npm run knip
npm run test
npm run build
```

Check TypeScript utile avant cloture:

```bash
npx tsc --noEmit
```

## Definition of done MVP

Le MVP est livrable lorsque:

- les routes principales s'ouvrent avec le seed demo;
- les workflows comptes, transactions, import, rollback, portefeuille et projections sont utilisables;
- les alertes qualite ne masquent pas les chiffres critiques;
- les derniers dialogues natifs bloquants ont une alternative UI;
- les checks projet passent;
- les documents `README.md`, `PATRIMOINE_PLAN_GLOBAL.md`, `legacy-mapping.md` et `legacy-parity-checklist.md` refletent le code courant.
