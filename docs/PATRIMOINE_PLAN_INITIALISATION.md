# Plan d'initialisation - Nouveau repo Patrimoine

Derniere mise a jour: 2026-05-31

Ce document est conserve comme trace historique de l'initialisation du repo. Le socle decrit ici est maintenant livre; pour l'etat courant, lire aussi `PATRIMOINE_PLAN_GLOBAL.md` et `PATRIMOINE_PLAN_FINALISATION.md`.

## Objectif initial

Creer un nouveau repo propre pour remplacer progressivement l'application PyQt/Python par une application locale Next.js + SQLite, sans introduire de service heberge ni de second runtime applicatif.

## Resultat obtenu

Le repo `patrimoine-app` contient maintenant:

- une app Next.js 16 avec App Router;
- une base SQLite locale dans `data/patrimoine.db`;
- des migrations TypeScript;
- un seed demo;
- un shell applicatif dense;
- des domaines produit separes dans `features/`;
- des calculs metier testes dans `lib/domain/`;
- un adaptateur legacy Python limite a la sync marche;
- des checks locaux et hooks Git.

## Stack retenue

- Next.js 16.2.6
- React 19.2
- TypeScript
- SQLite avec `better-sqlite3`
- Tailwind CSS 4
- Recharts
- Vitest
- ESLint, Prettier, Knip, Husky, Commitlint

## Emplacement

```text
/Users/macbook/Documents/Projet perso/patrimoine-app
```

Projet legacy de reference:

```text
/Users/macbook/Documents/Projet perso/portfolio-tracker
```

## Structure livree

```text
app/
components/
features/
lib/
  db/
  domain/
  legacy/
scripts/
docs/
data/
src-tauri/
```

Le sens de dependance reste:

```text
app/ and components/ -> features/ -> lib/domain/ -> lib/db/
```

## Etapes initiales et statut

| Etape | Sujet                         | Statut        | Etat actuel                                                        |
| ----: | ----------------------------- | ------------- | ------------------------------------------------------------------ |
|     1 | Creer le repo                 | fait          | Repo local initialise et versionne.                                |
|     2 | Installer les dependances     | fait          | Dependances applicatives et outils qualite installes.              |
|     3 | Creer la structure minimale   | fait          | Structure et domaines produit en place.                            |
|     4 | Configurer Git proprement     | fait          | Husky, Commitlint et conventions actives.                          |
|     5 | Initialiser GitHub            | partiel connu | Le repo a un remote; la publication depend du contexte de branche. |
|     6 | Poser les regles projet       | fait          | `AGENTS.md` est la source locale d'instructions.                   |
|     7 | Initialiser SQLite            | fait          | Schema et migrations dans `lib/db/`.                               |
|     8 | Creer le client DB            | fait          | `lib/db/client.ts`.                                                |
|     9 | Ajouter les premieres routes  | fait          | Routes principales livrees dans `app/`.                            |
|    10 | Construire le layout d'app    | fait          | `AppShell`, `Nav`, `ScopeSwitcher`.                                |
|    11 | Creer une DB de demonstration | fait          | `npm run db:seed`.                                                 |
|    12 | Premier dashboard MVP         | fait          | Dashboard branche aux queries et calculs domaine.                  |
|    13 | Mapping avec l'ancien projet  | fait          | `legacy-mapping.md` et checklist de parite.                        |
|    14 | Import Bankin MVP             | fait          | Preview, import, dedoublonnage, rollback, mapping.                 |
|    15 | Pont legacy Python minimal    | fait          | Sync marche via `lib/legacy/sync-market-data.ts`.                  |
|    16 | Scripts npm                   | fait          | Scripts dev, build, lint, test, format, knip, migrate, seed.       |
|    17 | Verifications initiales       | fait          | Checks de reference documentes dans l'audit phase 1.               |

## Scripts actuels

```bash
npm run dev
npm run build
npm run start
npm run lint
npm run test
npm run db:migrate
npm run db:seed
npm run format
npm run format:check
npm run knip
```

## Base locale

La base est creee et migree localement:

```text
data/patrimoine.db
```

Tables principales:

- `persons`
- `accounts`
- `transactions`
- `import_batches`
- `import_rows`
- `category_mappings`
- `credits`
- `simulation_preset_settings`
- `assets`
- `prices`
- `fx_rates`

## Definition of done de l'initialisation

L'initialisation est terminee lorsque:

- `npm install` installe le projet;
- `npm run db:migrate` prepare la base;
- `npm run db:seed` charge une demo coherente;
- `npm run dev` ouvre l'app;
- les routes principales sont reliees au shell;
- `AGENTS.md` documente les regles locales;
- les checks projet sont disponibles.

Etat 2026-05-31: cette definition est satisfaite.

## Suite

Les prochains travaux ne relevent plus de l'initialisation. Ils sont suivis dans:

- `docs/PATRIMOINE_PLAN_FINALISATION.md`;
- `docs/PATRIMOINE_PLAN_GLOBAL.md`;
- `docs/legacy-parity-checklist.md`.
