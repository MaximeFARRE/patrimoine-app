# Plan global - Patrimoine App

Derniere mise a jour: 2026-08-02

## Decision structurante

Le pivot est acte: l'application principale est une app locale Next.js + SQLite. L'ancien projet PyQt/Python reste une reference metier et une source de comparaison, mais il n'est plus l'interface produit.

Objectif: garder une application locale, maintenable, centree sur React/Next.js, sans service heberge et sans monorepo complexe.

Principes:

- Une seule app principale: Next.js App Router.
- Une seule base locale: SQLite dans `data/patrimoine.db`.
- Les calculs metier critiques vivent en TypeScript dans `lib/domain/`.
- Les acces SQLite vivent dans `lib/db/` et les requetes serveur dans `features/*/queries.ts`.
- Les server actions restent dans `features/*/actions.ts`.
- Les scripts Python ne sont appeles que via `lib/legacy/`.

## Vision produit

L'app doit aider a piloter le patrimoine familial au quotidien:

- comprendre le patrimoine net et sa repartition;
- mesurer automatiquement la capacite d'investissement observee;
- suivre la progression patrimoniale mensuelle sans historique reconstruit;
- suivre les comptes, transactions et flux;
- controler la qualite des donnees locales;
- importer des donnees Bankin et pouvoir annuler un import;
- suivre le portefeuille, les prix et les devises;
- projeter des trajectoires deterministes, probabilistes et de stress;
- naviguer entre une vue famille et une vue personne.

Le premier ecran reste l'app utilisable, pas une page marketing.

## Architecture actuelle

```text
patrimoine-app/
  app/                    Routes Next.js dynamiques
  components/             Shell, navigation, dialog, chart frame, scope switcher
  features/
    accounts/             Comptes, detail compte, actions CRUD
    cashflow/             Flux et indicateurs revenus/depenses/epargne
    dashboard/            Vue d'ensemble
    data-quality/         Diagnostics et score qualite
    imports/              Bankin, rollback, mapping categories, sync marche
    backups/              Sauvegardes locales, restauration et exports CSV
    people/               Membres du foyer et scopes
    portfolio/            Actifs, operations, prix, FX, valorisation
    private-assets/       Actifs prives, quote-parts et valorisations
    projections/          Trajectoire, Monte Carlo, stress, presets, credits
    search/               Recherche globale multi-domaines
    scope/                Donnees du selecteur famille/personne
    settings/             Page Parametres et onglets d'administration locale
    transactions/         Liste, filtres et actions CRUD
  lib/
    db/                   Client SQLite, migrations, schema SQL
    domain/               Calculs metier testes
    legacy/               Adaptateurs explicites vers Python
  scripts/                Migration, seed demo, sync marche Python
  src-tauri/              Boilerplate optionnel pour packaging futur
```

Le sens de dependance attendu reste:

```text
app/ and components/ -> features/ -> lib/domain/ -> lib/db/
```

## Routes produit

| Route                     | Etat actuel | Role                                                                                             |
| ------------------------- | ----------- | ------------------------------------------------------------------------------------------------ |
| `/`                       | livre       | Dashboard patrimoine, capacite d'investissement, historique, allocation et alertes qualite       |
| `/comptes`                | livre       | Liste des comptes, creation, edition, suppression                                                |
| `/comptes/[id]`           | livre       | Detail compte, solde et operations recentes                                                      |
| `/transactions`           | livre       | Transactions filtrables, creation, edition, suppression                                          |
| `/flux`                   | livre       | Revenus, depenses, epargne, categories et visualisations sur 12/24 mois                          |
| `/portefeuille`           | livre       | Positions, transactions boursieres, prix, FX, diagnostics                                        |
| `/patrimoine`             | livre       | Actifs prives, quote-parts, valorisations immobilier/entreprise/private equity                   |
| `/projections`            | livre       | Deterministe, Monte Carlo, stress tests, credits, objectifs, scenarios et presets                |
| `/parametres`             | livre       | Membres du foyer                                                                                 |
| `/parametres?tab=donnees` | livre       | Qualite, sauvegardes, exports CSV, imports Bankin/Trade Republic, rollback, mapping, sync marche |
| `/recherche`              | livre       | Recherche globale comptes, transactions et elements importes                                     |

Toutes les routes lisent le scope actif via `scope` dans l'URL.

## Modele de donnees

Tables principales:

- `persons`
- `accounts`
- `transactions`
- `import_batches`
- `import_rows`
- `category_mappings`
- `external_account_mappings`
- `credits`
- `simulation_preset_settings`
- `financial_goals`
- `projection_scenarios`
- `wealth_snapshots`
- `assets`
- `prices`
- `asset_splits`
- `fx_rates`
- `private_assets`
- `private_asset_owners`
- `private_asset_valuations`

Les montants sont stockes en centimes. Les transactions portent un `direction` (`inflow` ou `outflow`) et peuvent aussi porter des champs de portefeuille (`transaction_type`, `asset_id`, `quantity`, `unit_price_cents`, `fees_cents`).

Une base sans donnees est supportee. Les membres du foyer sont crees depuis les parametres avant
la creation des comptes ou les imports. Le seed de demonstration est destructif et ne doit pas etre
utilise sur une base personnelle.

## Strategie Python

Python n'est plus un runtime applicatif general. Il est conserve uniquement pour les integrations legacy qui ne justifient pas encore un port TypeScript.

Etat actuel:

- `scripts/sync_market_data.py` synchronise les prix et FX vers SQLite.
- `lib/legacy/sync-market-data.ts` execute ce script depuis une server action.
- Les projections, le cashflow, le dashboard, la qualite de donnees et le portefeuille sont calcules en TypeScript.

## Connexion bancaire

La strategie court terme reste l'import Bankin:

- preview CSV cote UI;
- parsing TypeScript avec `csv-parse`;
- dedoublonnage par empreinte normalisee;
- batch d'import historise;
- rollback des transactions d'un batch;
- mapping editable des categories Bankin vers categories internes.

Un import Trade Republic est aussi present:

- import CSV Trade Republic avec preview, mapping d'actifs et detection de doublons;
- integration locale `pytr` avec login 2FA, reset de session et synchronisation;
- dependances Python et session locale a documenter/verifier avant une release grand public.

Une API bancaire directe reste hors scope tant que l'app doit rester locale-first.

## Roadmap

### Livre

- Socle Next.js + SQLite.
- Shell applicatif et navigation dense.
- Dashboard patrimoine.
- Cockpit de capacite d'investissement avec comparaisons trimestrielles neutres.
- Snapshots patrimoniaux automatiques et historique 12/24 mois par scope.
- Import Bankin avec rollback.
- Mapping categories Bankin.
- Diagnostics de qualite transverses.
- Comptes et transactions CRUD.
- Detail compte.
- Recherche globale.
- Sauvegardes/restauration locales et exports CSV comptes/transactions.
- Portefeuille avec valorisation, prix, FX et alertes de calcul.
- Actifs prives avec quote-parts et valorisations.
- Projections deterministes, Monte Carlo et stress en euros constants avec croissance des revenus
  et depenses.
- Credits, objectifs, scenarios sauvegardes et presets de simulation.
- Scopes famille/personne.
- Sync marche via adaptateur legacy Python.
- Checks locaux: format, lint, knip, tests, build.

### A stabiliser

- Ameliorer les workflows mobile/tablette des grands ecrans data.
- Ajouter plus de tests autour des queries portfolio/projections et des server actions restantes.
- Documenter plus finement le format CSV Bankin accepte.
- Decider si `src-tauri/` reste un prototype ou devient une cible de packaging maintenue.
- Valider l'import Trade Republic et la sync marche sur une machine propre avec les dependances Python installees.
- Valider les aggregations et projections avec un historique financier personnel complet.

### Plus tard

- Archive portable complete avec import et export de toutes les donnees.
- Sauvegarde locale chiffree.
- Regles de categorisation plus riches.
- Analyse de performance portefeuille plus avancee.
- Packaging desktop complet si le wrapper Chrome App ne suffit plus.

## Risques principaux

### Complexite excessive

Risque: transformer l'app locale en plateforme trop large.

Garde-fou: chaque nouvelle fonctionnalite doit s'ancrer dans un workflow existant et respecter les frontieres `features/`, `lib/domain/`, `lib/db/`.

### Donnees personnelles

Risque: commit accidentel de base locale, imports ou exports financiers.

Garde-fou: garder les donnees locales ignorees par Git et verifier le diff avant chaque commit.

### Perte de fiabilite metier

Risque: diverger silencieusement du legacy sur les metriques importantes.

Garde-fou: maintenir `docs/legacy-parity-checklist.md` et ajouter des tests `lib/domain`.

### UI dense mais fragile

Risque: ecrans riches difficiles a maintenir.

Garde-fou: extraire les sections lourdes en composants locaux et verifier les grands ecrans apres chaque evolution.

## Definition of done du pivot

Le pivot est considere effectif tant que:

- l'app se lance avec `npm run dev`;
- la base locale se migre avec `npm run db:migrate`;
- le seed demo fonctionne avec `npm run db:seed`;
- les ecrans principaux sont utilisables sans donnees externes;
- les calculs critiques sont testes en TypeScript;
- les checks projet passent avant livraison.
