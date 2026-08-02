# Guide de maintenance

Derniere mise a jour: 2026-08-02

Ce guide complete `AGENTS.md`. Il sert de reference rapide pour modifier l'application sans
regrossir les fichiers deja sensibles.

## Regle directrice

Respecter le sens de dependance:

```text
app/ and components/ -> features/ -> lib/domain/ -> lib/db/
```

- `app/`: routage, scope, assemblage du shell.
- `components/`: UI transverse, sans logique metier specifique.
- `features/*`: pages produit, composants locaux, queries et server actions.
- `lib/domain/`: calculs metier purs, testes, sans SQLite.
- `lib/db/`: client SQLite, migrations, schema.
- `lib/legacy/`: adaptateurs explicites vers Python ou integrations fragiles.

## Regles 80/20

- Une page assemble des sections; elle ne doit pas contenir tous les formulaires et tableaux.
- Extraire un composant client des qu'un workflow porte `useState`, `useTransition`, une modale,
  un feedback utilisateur ou un `router.refresh()`.
- Extraire les formulaires et tableaux metier importants dans des composants locaux.
- Toute action destructive passe par `ConfirmDialog` ou une confirmation forte equivalente.
- Les validations UI aident l'utilisateur; les server actions restent l'autorite.
- Les calculs financiers restent dans `lib/domain`, jamais dans un composant React.
- Les requetes SQLite restent dans `features/*/queries.ts`, `features/*/actions.ts` ou `lib/db`.

## Ou Modifier Quoi

| Domaine               | Fichiers principaux                                                                                        |
| --------------------- | ---------------------------------------------------------------------------------------------------------- |
| Comptes               | `app/comptes/*`, `features/accounts/*`, `features/accounts/queries.ts`, `features/accounts/actions.ts`     |
| Transactions          | `app/transactions/page.tsx`, `features/transactions/*`, `lib/domain/cashflow.ts`                           |
| Flux                  | `app/flux/page.tsx`, `features/cashflow/*`, `lib/domain/cashflow.ts`                                       |
| Portefeuille          | `app/portefeuille/page.tsx`, `features/portfolio/*`, `lib/domain/portfolio.ts`                             |
| Bankin                | `features/imports/bankin-*`, `features/imports/import-history.tsx`, `app/api/imports/bankin/*`             |
| Trade Republic        | `features/imports/tr-*`, `lib/legacy/trade-republic.ts`, `app/api/imports/tr/*`                            |
| Actifs prives         | `app/patrimoine/page.tsx`, `features/private-assets/*`, `lib/domain/private-assets.ts`                     |
| Projections           | `app/projections/page.tsx`, `features/projections/*`, `lib/domain/projections.ts`, `lib/domain/credits.ts` |
| Parametres et qualite | `app/parametres/page.tsx`, `features/settings/*`, `features/data-quality/*`, `features/backups/*`          |
| Recherche             | `app/recherche/page.tsx`, `features/search/*`                                                              |
| Dashboard             | `features/dashboard/*`, `lib/domain/dashboard.ts`, `lib/domain/investment-capacity.ts`                     |

## Cibles De Refactor Prioritaires

### Portefeuille

Deja extrait: onglets, alertes qualite, KPI, historique de marche, formulaire actif et formatters.

Prochaines extractions rentables dans `portfolio-page.tsx`:

- formulaires operations, prix et FX;
- table des positions;
- table des operations;
- orchestration des modales et feedbacks.

### Trade Republic

Les types, helpers UI, onglets, entete et maintenance `pytr` ont ete extraits. Les prochains blocs
rentables dans `tr-import-client.tsx` sont:

- statut/session;
- login 2FA;
- import CSV;
- preview et mapping actifs;
- commit en base.

### Actifs Prives

Le chrome de page, le resume, les dialogues de confirmation, l'etat vide et les helpers
d'affichage sont deja separes. Il reste surtout a isoler:

- formulaire actif;
- edition des quote-parts;
- ajout/suppression de valorisation;
- liste/cartes d'actifs.

## Securite Des Donnees Locales

- `npm run db:migrate` met a jour le schema sans effacer les donnees.
- `npm run db:seed` efface les donnees courantes avant de charger la demo.
- Creer une sauvegarde depuis `/parametres?tab=donnees` avant une migration sensible ou un import
  important.
- Ne jamais utiliser une base personnelle dans un test automatise; definir `PATRIMOINE_DB_PATH`
  vers un dossier temporaire.
- Ne jamais stage les bases, sauvegardes, imports, exports ou donnees financieres.

## Pattern Server Action

Une server action doit:

1. parser et valider les inputs;
2. verifier les references en base;
3. utiliser une transaction si plusieurs tables sont touchees;
4. revalider toutes les routes impactees;
5. lever une erreur lisible pour l'UI.

Routes souvent impactees:

- transactions: `/`, `/comptes`, `/transactions`, `/flux`, `/recherche`;
- portefeuille: `/`, `/portefeuille`, `/comptes`, `/projections`;
- imports: `/`, `/parametres`, `/transactions`, `/flux`, `/portefeuille`, `/projections`, `/recherche`;
- actifs prives: `/`, `/patrimoine`, `/projections`;
- personnes/scopes: `/`, `/parametres` et routes metier principales.

## Pattern Composant Client

Un composant client de workflow garde ensemble:

- etat pending;
- erreur inline;
- message succes si utile;
- ouverture/fermeture de dialogue;
- appel a la server action;
- refresh de la route courante si necessaire.

Si trois composants repetent exactement le meme pattern, extraire un petit helper local ou un hook.
Ne pas introduire d'abstraction globale avant d'avoir plusieurs usages reels.

## Tests Rentables

Priorite:

1. `lib/domain/*`: calculs financiers.
2. `features/*/queries.ts`: scopes, aggregations, cas limites.
3. `features/*/actions.ts`: validation, transactions DB, erreurs.
4. Services d'import: parsing, preview, dedoublonnage, rollback, mapping.
5. Smoke tests E2E pour les workflows critiques seulement.

Smoke tests recommandes avant release:

- creer un compte puis une transaction;
- preview, commit puis rollback Bankin;
- creer un actif cote, une operation, un prix et un taux FX;
- creer un actif prive avec quote-parts et valorisation;
- sauvegarder un scenario ou objectif de projection.

Reference au 2026-08-01: 36 fichiers de tests et 160 tests. Ce nombre est un repere, pas un objectif
de couverture; chaque changement doit executer les tests du domaine touche.

## Anti-Patterns

- Ajouter un store global pour compenser un composant trop gros.
- Mettre des calculs financiers dans React.
- Appeler SQLite depuis un composant client.
- Dupliquer une requete SQL proche d'une query existante.
- Refactorer plusieurs domaines dans le meme commit.
- Ajouter une abstraction generique avant trois usages reels.
- Masquer une incoherence de donnees par un fallback silencieux.

## Checklist Avant Commit

- Frontieres `app/components/features/lib` respectees.
- Actions destructives confirmees.
- Routes impactees revalidees.
- Donnees locales, imports et exports non stages.
- Tests pertinents lances.
- `npx tsc --noEmit` passe pour une modification TypeScript.
