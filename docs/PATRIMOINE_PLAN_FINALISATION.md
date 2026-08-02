# Plan de finalisation - Patrimoine App

Derniere mise a jour: 2026-08-02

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
|    11 | UX finale MVP              | livre, a surveiller | Navigation harmonisee et actions destructives confirmees dans l'UI.       |
|    12 | Scopes personne et famille | livre               | Selecteur global et filtrage des principales queries.                     |
|    13 | Backups et exports         | livre, a surveiller | Sauvegarde/restauration locales et exports CSV comptes/transactions.      |
|    14 | Recherche globale          | livre               | Route `/recherche` et formulaire global dans le shell.                    |
|    15 | Actifs prives              | livre               | Route `/patrimoine`, quote-parts et valorisations.                        |
|    16 | Objectifs et scenarios     | livre               | Objectifs financiers et scenarios sauvegardes dans projections.           |
|    17 | Import Trade Republic      | partiel             | CSV et integration `pytr`; validation environnement Python restante.      |
|    18 | Cockpit de progression     | livre               | Capacite d'investissement, projections dynamiques et snapshots par scope. |

## Ce qui est maintenant livre

### Socle technique

- Next.js 16.2.6 + React 19.2.
- SQLite via `better-sqlite3`.
- Migrations dans `lib/db/migrations.ts` et schema dans `lib/db/schema.sql`.
- Seed demo avec personne, comptes, transactions, actifs, prix, FX et presets.
- Husky, Commitlint, Prettier, ESLint, Knip, Vitest.

### Navigation produit

- Shell applicatif dans `components/app-shell.tsx`.
- Navigation: vue d'ensemble, comptes, transactions, flux, portefeuille, actifs prives, projections, parametres.
- Recherche globale dans le shell et route `/recherche`.
- Selecteur `Famille` / personne dans `components/scope-switcher.tsx`.
- Routes dynamiques forcees pour lire la base locale.

### Donnees et import

- Import Bankin CSV avec preview.
- Dedoublonnage par empreinte normalisee.
- Tables `import_batches` et `import_rows`.
- Rollback de batch.
- Confirmation explicite avant rollback et restauration.
- Isolation des comptes cibles lors d'un import en scope personne.
- Mapping editable des categories Bankin.
- Import Trade Republic CSV et integration locale `pytr` avec validation utilisateur.
- Sync marche via server action et script Python legacy.
- Sauvegardes locales, restauration forte et exports CSV comptes/transactions.

### Comptes et transactions

- Creation, edition et suppression de comptes.
- Creation, edition et suppression de transactions manuelles.
- Detail compte avec solde et operations recentes.
- Filtres transactions par compte, direction et recherche texte.

### Qualite de donnees

- Score qualite.
- Alertes pour transactions non categorisees, comptes sans etablissement, comptes sans mouvement recent, prix manquants, prix anciens, FX manquants, imports anciens, historique cashflow incomplet et credits sans contrat.
- Affichage dans `/parametres?tab=donnees` et resume sur les ecrans metier concernes.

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
- Objectifs financiers CRUD avec progression.
- Scenarios de projection sauvegardes, chargeables, supprimables et marquables par defaut.
- Credits avec contrat et echeancier d'amortissement.
- Page decoupee en onglets et composants locaux.
- Revenus et depenses projetes avec croissance, inflation et deficit non minore.

### Cockpit de progression

- Capacite d'investissement observee sur les transactions cashflow existantes.
- Comparaison des trois derniers mois aux trois precedents uniquement avec six mois couverts.
- Couverture des depenses par les liquidites et regularite de l'epargne.
- Snapshots patrimoniaux mensuels idempotents par scope.
- Historique 12/24 mois sans reconstruction ni interpolation silencieuse.

### Actifs prives

- Actifs immobiliers, entreprises et private equity generiques.
- Quote-parts par personne.
- Historique de valorisation.
- Integration dans dashboard/projections via les rules de repartition patrimoniale.

## Reste a finaliser

### Priorite 1 - Validation avec des donnees reelles

- Valider les previews, mappings, dedoublonnages et soldes avec des exports Bankin reels.
- Valider l'import Trade Republic et la sync marche sur une machine propre avec les dependances
  Python.
- Verifier la coherence du dashboard, des flux et des projections apres un historique complet.

### Priorite 2 - UX et robustesse

- Verifier les ecrans denses sur mobile/tablette: flux, portefeuille, projections et onglet Donnees des parametres.
- Normaliser les messages d'erreur des server actions.
- Ameliorer l'accompagnement d'une base vide, notamment avant l'ouverture des projections.

### Priorite 3 - Tests

- Completer les tests autour des cas limites de `features/portfolio/queries.ts`.
- Ajouter des tests de bout en bout legers sur les workflows Bankin, transactions et comptes si l'outillage est retenu.
- Maintenir les tests `lib/domain` pour chaque ecart legacy documente.
- Reference actuelle: 36 fichiers de tests et 160 tests passes au 2026-08-01.

### Priorite 4 - Documentation produit

- Documenter le format CSV Bankin accepte.
- Documenter le fonctionnement du score qualite.
- Documenter le mode d'emploi de la sync marche et ses pre-requis Python.
- Documenter le mode d'emploi Trade Republic CSV/`pytr`.
- Documenter le lanceur local `lancer-app.command` sans en faire une dependance portable.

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
- une base vide permet de creer les membres puis de charger les donnees reelles sans seed;
- les alertes qualite ne masquent pas les chiffres critiques;
- les actions destructives ont une confirmation UI;
- les checks projet passent;
- les documents `README.md`, `PATRIMOINE_PLAN_GLOBAL.md`, `legacy-mapping.md` et `legacy-parity-checklist.md` refletent le code courant.
