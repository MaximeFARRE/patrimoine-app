# Patrimoine App

Application locale Next.js pour piloter un patrimoine familial: comptes, transactions, flux, portefeuille, projections et qualite des donnees.

Le projet est une reecriture propre de l'ancienne application PyQt/Python. Le code legacy reste une reference metier, mais l'experience principale est maintenant une app Next.js locale avec SQLite.

## Stack

- Next.js 16.2.6 avec App Router
- React 19.2
- TypeScript
- SQLite via `better-sqlite3`
- Tailwind CSS 4
- Recharts
- Vitest
- ESLint, Prettier, Knip, Husky et Commitlint

## Demarrage

Installer les dependances:

```bash
npm install
```

Creer ou mettre a jour la base SQLite locale. Cette commande conserve les donnees existantes:

```bash
npm run db:migrate
```

Lancer l'app:

```bash
npm run dev
```

Ouvrir [http://localhost:3000](http://localhost:3000).

Deux lanceurs macOS peuvent etre utilises: `patrimoine.command`, version portable du projet qui
lance le build de production sur le port 3001, et `lancer-app.command`, raccourci local simplifie
qui lance le serveur de developpement sur le port 3000 avec un chemin propre a ce Mac.

### Donnees de demonstration

Le seed est reserve aux essais avec des donnees fictives:

```bash
npm run db:seed
```

Attention: cette commande efface le contenu courant de la base avant de charger la demo. Ne pas
l'executer apres avoir commence a utiliser des donnees personnelles.

## Premier Chargement De Donnees Reelles

Une base vide est un etat normal. Le parcours recommande est:

1. Creer les membres du foyer dans `/parametres?tab=membres`.
2. Selectionner la personne concernee dans le selecteur de scope.
3. Creer manuellement les comptes necessaires ou ouvrir `/parametres?tab=donnees` pour importer.
4. Creer une sauvegarde locale avant chaque import important.
5. Previsualiser le fichier Bankin ou Trade Republic, verifier les comptes cibles, puis confirmer.
6. Controler les transactions, les soldes et les alertes de qualite avant d'ajouter une autre source.

Pour Bankin, un import lance depuis un scope personne ne peut utiliser que les comptes de cette
personne. Chaque import est historise et peut etre annule apres confirmation depuis l'historique.

## Experience actuelle

Les routes principales sont:

- `/`: vue d'ensemble avec patrimoine, capacite d'investissement observee, historique mensuel,
  allocation et alertes de qualite.
- `/comptes`: liste des comptes, creation, edition, suppression et totaux par type.
- `/comptes/[id]`: detail d'un compte avec solde, transactions recentes et navigation transactionnelle.
- `/transactions`: liste filtrable des transactions, creation, edition et suppression.
- `/flux`: analyse revenus, depenses, epargne, reste a vivre et categories sur 12 ou 24 mois.
- `/portefeuille`: actifs, operations, prix, FX, valorisation, PnL et diagnostics de valorisation.
- `/patrimoine`: actifs prives, quote-parts, valorisations et suivi immobilier/entreprise/PE.
- `/projections`: trajectoire deterministe en euros constants, simulation Monte Carlo, stress
  tests, presets et credits.
- `/parametres`: membres du foyer et onglet `Données & Imports` (`/parametres?tab=donnees`) pour imports Bankin/Trade Republic, rollback, sauvegardes, exports, mapping de categories, sync marche et score qualite.
- `/recherche`: recherche globale comptes, transactions et elements importes.

Chaque ecran passe par le selecteur de scope `Famille` / personne. Les routes Next.js restent dynamiques pour lire la base locale a chaque affichage.

## Pilotage Automatique

Le dashboard calcule la capacite d'investissement observee a partir des revenus et depenses, hors
transferts et placements. Il affiche des constats mathematiques neutres, sans strategie, seuil de
reserve ou recommandation personnelle.

Un snapshot patrimonial est enregistre automatiquement pour chaque scope et periode active. La
courbe 12/24 mois commence au premier snapshot reel et ne reconstruit pas les mois anterieurs.

Les projections font evoluer les revenus et depenses avec les hypotheses des scenarios, apres
correction de l'inflation. Les montants projetes sont exprimes en euros constants d'aujourd'hui.

## Donnees Locales

La base locale par defaut est:

```text
data/patrimoine.db
```

Les sauvegardes manuelles sont stockees dans `data/backups/`. Elles peuvent etre creees et
restaurees depuis `/parametres?tab=donnees`; une restauration remplace toute la base active et
demande une confirmation explicite.

Les exports CSV couvrent les comptes et les transactions. Les snapshots patrimoniaux restent dans
la base et ses sauvegardes, mais ne sont pas inclus dans ces exports CSV.

Les bases SQLite, imports, exports, fichiers d'environnement et donnees financieres personnelles ne doivent pas etre commits.

## Architecture

Le sens de dependance attendu est:

```text
app/ and components/ -> features/ -> lib/domain/ -> lib/db/
```

- `app/` ne fait que le routage Next.js et l'assemblage de shell.
- `components/` contient les composants UI transverses.
- `features/*` regroupe les pages, requetes serveur et server actions par domaine produit.
- `lib/domain/` contient les calculs metier testes.
- `lib/db/` centralise l'acces SQLite et les migrations.
- `lib/legacy/` contient les adaptateurs explicites vers Python quand ils sont encore necessaires.

## Imports et Sync Marche

L'import Bankin accepte les exports CSV et JSON pris en charge par l'assistant. Il sait
previsualiser, dedoublonner, inserer, historiser et annuler un batch. Les categories Bankin peuvent
etre mappees vers des categories internes via `/parametres?tab=donnees`.

L'import Trade Republic couvre le CSV exporte et une integration locale via `pytr`. Cette integration depend de la session locale, du 2FA et des pre-requis Python; elle reste a valider sur une machine propre avant release.

La synchronisation de marche passe par `lib/legacy/sync-market-data.ts`, qui execute `scripts/sync_market_data.py` contre la base locale. Cette integration reste volontairement derriere un adaptateur legacy.

## Checks

Les checks projet attendus avant de declarer un travail termine sont:

```bash
npm run format:check
npm run lint
npm run knip
npm run test
npm run build
```

Pour TypeScript pur:

```bash
npx tsc --noEmit
```

## Documentation

- [docs/PATRIMOINE_PLAN_GLOBAL.md](docs/PATRIMOINE_PLAN_GLOBAL.md): vision produit et architecture courante.
- [docs/PATRIMOINE_PLAN_FINALISATION.md](docs/PATRIMOINE_PLAN_FINALISATION.md): etat des phases et prochaines finitions.
- [docs/maintenance-guide.md](docs/maintenance-guide.md): conventions de maintenance et guide "ou modifier quoi".
- [docs/pilotage-capacite-investissement.md](docs/pilotage-capacite-investissement.md): definitions
  du cockpit, des snapshots et des projections en euros constants.
- [docs/legacy-mapping.md](docs/legacy-mapping.md): correspondance legacy PyQt/Python vers V2.
- [docs/legacy-parity-checklist.md](docs/legacy-parity-checklist.md): parite des metriques metier.
- [docs/decisions.md](docs/decisions.md): decisions d'architecture.
