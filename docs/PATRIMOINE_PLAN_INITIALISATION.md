# Plan d'initialisation - Nouveau repo Patrimoine

## Objectif

Initialiser proprement le nouveau repo de l'app Patrimoine, avec une base simple, locale, moderne et maintenable.

Ce plan ne cherche pas encore à reconstruire toutes les fonctionnalités. Il sert à poser le socle pour éviter de créer une app confuse dès le départ.

## Stack proposée

Choix initial:

- Next.js
- React
- TypeScript
- SQLite
- better-sqlite3
- Tailwind CSS
- shadcn/ui ou composants maison inspirés shadcn
- Recharts ou Tremor/Recharts pour les graphiques simples
- Vitest pour tests unitaires TypeScript
- Playwright plus tard pour tests UI

Choix explicitement reportés:

- FastAPI
- Tauri
- Electron
- connexion bancaire API
- réécriture complète des projections

## Nom et emplacement du repo

Nom proposé:

```text
patrimoine-app
```

Emplacement:

```text
/Users/macbook/Documents/Projet perso/patrimoine-app
```

L'ancien projet reste disponible ici:

```text
/Users/macbook/Documents/Projet perso/portfolio-tracker
```

## Etape 1 - Créer le repo

Commandes prévues:

```bash
cd "/Users/macbook/Documents/Projet perso"
npx create-next-app@latest patrimoine-app
cd patrimoine-app
git init
```

Options recommandées pendant `create-next-app`:

- TypeScript: yes
- ESLint: yes
- Tailwind: yes
- App Router: yes
- src directory: no, pour garder une structure simple
- import alias: yes
- alias: `@/*`

## Etape 2 - Installer les dépendances utiles

Dépendances runtime:

```bash
npm install better-sqlite3 zod recharts lucide-react clsx tailwind-merge
```

Dépendances dev:

```bash
npm install -D @types/better-sqlite3 vitest
```

Option UI:

```bash
npx shadcn@latest init
```

Composants à ajouter seulement quand nécessaires:

```bash
npx shadcn@latest add button card table tabs dialog input select badge dropdown-menu separator
```

Règle: ne pas installer une grosse librairie UI complète si quelques composants suffisent.

## Etape 3 - Créer la structure minimale

Structure initiale:

```text
patrimoine-app/
  app/
    layout.tsx
    page.tsx
    globals.css
  components/
    app-shell.tsx
    nav.tsx
    ui/
  features/
    dashboard/
    imports/
  lib/
    db/
      client.ts
      migrations.ts
      schema.sql
    domain/
    legacy/
    format.ts
  data/
    .gitkeep
  docs/
    decisions.md
    legacy-mapping.md
```

Ne pas créer tous les domaines tout de suite. Ajouter les dossiers quand une vraie fonctionnalité arrive.

## Etape 4 - Configurer Git proprement

Créer `.gitignore` ou compléter celui généré:

```gitignore
.env
.env.local
data/*.db
data/*.sqlite
data/*.sqlite3
data/*.db-wal
data/*.db-shm
data/imports/
node_modules/
.next/
out/
coverage/
.DS_Store
```

Premier commit:

```bash
git add .
git commit -m "chore: initialize next app"
```

Créer une branche de dev si le repo utilise `main` comme branche stable:

```bash
git switch -c feat/app-foundation
```

## Etape 5 - Initialiser le repo GitHub

Créer un nouveau repo GitHub vide.

Nom recommandé:

```text
patrimoine-app
```

Réglages recommandés:

- repo privé au départ
- branche par défaut: `main`
- pas de README généré par GitHub si le README local existe déjà
- pas de `.gitignore` généré par GitHub si le `.gitignore` local existe déjà
- pas de licence générée automatiquement tant que le choix n'est pas confirmé

Commandes avec GitHub CLI:

```bash
cd "/Users/macbook/Documents/Projet perso/patrimoine-app"
gh repo create patrimoine-app --private --source=. --remote=origin --push
```

Alternative manuelle:

```bash
git remote add origin git@github.com:MaximeFARRE/patrimoine-app.git
git push -u origin main
```

Créer ensuite la branche de travail:

```bash
git switch -c feat/app-foundation
git push -u origin feat/app-foundation
```

Réglages GitHub à faire après création:

- activer la protection de `main`
- interdire les commits directs sur `main`
- exiger une PR avant merge
- activer Dependabot si le projet devient durable
- ajouter les secrets seulement quand nécessaires
- ne jamais pousser de DB, `.env`, exports Bankin ou fichiers personnels

Premier objectif GitHub:

- `main` contient uniquement le socle initial stable
- le développement se fait sur `feat/app-foundation`
- les gros jalons passent par PR, même si tu es seul au début

## Etape 6 - Poser les règles projet

Créer `AGENTS.md` dans le nouveau repo.

Contenu à inclure:

- app locale Next.js
- pas de logique métier dans les composants React
- accès DB uniquement dans `lib/db`
- logique métier dans `lib/domain` ou `features/*/server`
- pas de FastAPI/Tauri sans décision documentée
- données locales ignorées par Git
- tests pour toute logique financière
- commits conventionnels

But: éviter que le nouveau projet reproduise le flou de l'ancien.

## Etape 7 - Initialiser SQLite

Créer `lib/db/schema.sql` avec un schéma minimal.

Tables MVP:

- persons
- accounts
- transactions
- import_batches
- import_rows
- monthly_cashflow_snapshots ou vues calculées plus tard

Ne pas importer tout le schéma historique au début.

Objectif:

- démarrer petit
- pouvoir mapper progressivement l'ancien schéma
- éviter de figer trop tôt un modèle imparfait

## Etape 8 - Créer le client DB

Créer `lib/db/client.ts`.

Responsabilités:

- ouvrir `data/patrimoine.db`
- créer le dossier `data` si absent
- appliquer les migrations simples
- exposer une connexion unique côté serveur

Règles:

- jamais d'accès SQLite direct depuis les composants UI
- jamais de chemin DB dispersé
- jamais de DB dans Git

## Etape 9 - Ajouter les premières routes serveur

Avec Next.js, utiliser des Server Components ou Route Handlers.

Premiers endpoints ou fonctions serveur:

- `getDashboardSummary()`
- `listPersons()`
- `listAccounts()`
- `listRecentTransactions()`

Préférence initiale:

- utiliser des fonctions serveur appelées par les pages
- éviter une API HTTP interne tant qu'elle n'est pas nécessaire

## Etape 10 - Construire le layout d'app

Premier écran:

- sidebar compacte
- barre haute avec période et statut données
- contenu principal
- navigation:
  - Vue d'ensemble
  - Comptes
  - Flux
  - Portefeuille
  - Projections
  - Données

Important:

- pas de landing page
- pas de hero marketing
- écran directement utile
- densité raisonnable
- design sobre, pas décoratif

## Etape 11 - Créer une DB de démonstration

Créer un script:

```text
scripts/seed-demo.ts
```

Objectif:

- une personne
- quelques comptes
- transactions mensuelles
- positions simples
- crédits simples

Le seed doit être artificiel ou anonymisé.

Commande cible:

```bash
npm run db:seed
```

## Etape 12 - Premier dashboard MVP

Créer:

```text
features/dashboard/
  queries.ts
  metrics.ts
  dashboard-page.tsx
```

Métriques initiales:

- patrimoine net
- liquidités
- actifs investis
- dettes
- flux du mois
- épargne 12 mois
- allocation simple
- dernière activité

Tests à écrire:

- calcul patrimoine net
- calcul épargne
- mois manquants
- transactions positives/négatives selon type

## Etape 13 - Mapping avec l'ancien projet

Créer `docs/legacy-mapping.md`.

Contenu:

- ancienne table -> nouvelle table
- ancien service -> nouveau module
- métrique ancienne -> métrique nouvelle
- statut:
  - conservé en Python
  - porté en TypeScript
  - reporté
  - supprimé

Ce fichier sert de garde-fou pour ne pas perdre de fonctionnalités.

## Etape 14 - Import Bankin MVP

Après le dashboard seulement.

Fonctionnalités:

- upload CSV
- parsing
- preview
- validation
- mapping compte/catégorie
- import
- rollback

Structure:

```text
features/imports/
  bankin-parser.ts
  bankin-normalizer.ts
  import-service.ts
  import-page.tsx
```

Tests prioritaires:

- parsing CSV
- montants
- dates
- doublons
- rollback

## Etape 15 - Pont legacy Python minimal

Ne le créer que quand nécessaire.

Structure possible:

```text
lib/legacy/
  python-runner.ts
  projections.ts
```

Règles:

- un seul point d'entrée
- entrées/sorties JSON
- timeouts
- erreurs lisibles
- tests de contrat

Ne pas appeler des scripts Python directement depuis les composants.

## Etape 16 - Scripts npm

Scripts cibles:

```json
{
  "dev": "next dev",
  "build": "next build",
  "start": "next start",
  "lint": "next lint",
  "test": "vitest",
  "db:seed": "tsx scripts/seed-demo.ts"
}
```

Ajouter `tsx` si besoin:

```bash
npm install -D tsx
```

## Etape 17 - Vérifications initiales

Avant de considérer le socle terminé:

```bash
npm run lint
npm run test
npm run build
```

Puis lancer:

```bash
npm run dev
```

Valider dans le navigateur:

- app accessible
- navigation OK
- dashboard non vide
- DB locale créée
- aucune donnée sensible commitée

## Ordre de réalisation recommandé

1. Créer le repo Next.js.
2. Configurer Git, TypeScript, lint, Tailwind.
3. Ajouter SQLite et le client DB.
4. Créer le layout.
5. Ajouter seed demo.
6. Construire dashboard MVP.
7. Ajouter tests sur métriques.
8. Documenter le mapping legacy.
9. Committer le socle.
10. Attaquer l'import Bankin.

## Definition of done de l'initialisation

Le nouveau repo est correctement initialisé quand:

- l'app se lance avec `npm run dev`
- une DB SQLite locale est créée dans `data/`
- le dashboard affiche des données de démonstration
- les premières métriques ont des tests
- `npm run build` passe
- `npm run test` passe
- `npm run lint` passe
- `AGENTS.md` existe
- `docs/legacy-mapping.md` existe
- aucun fichier sensible ou DB n'est suivi par Git
- le projet reste lisible sans backend séparé
