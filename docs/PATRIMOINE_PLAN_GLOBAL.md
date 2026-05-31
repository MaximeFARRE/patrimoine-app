# Plan global - Pivot Patrimoine

## Decision structurante

Créer un nouveau repo propre pour la nouvelle application, en utilisant l'app PyQt actuelle comme référence métier et comme moteur legacy temporaire.

Objectif: construire une app locale moderne, simple à maintenir, centrée sur React/Next.js, sans transformer le projet en monorepo complexe.

Principes:

- Une seule app principale: Next.js.
- Une seule base locale: SQLite.
- Une seule source de vérité pour les flux: la table `transactions`. Aucune table d'agrégation de budget (`depenses`, `revenus`).
- Un suivi mensuel (fin de mois) plutôt qu'hebdomadaire pour éliminer le bruit visuel et simplifier les calculs historiques.
- Calcul dynamique à la volée des tableaux d'amortissement de crédit en TypeScript (pas de table d'amortissement volumineuse en DB).
- Un moteur de projection unifié 100% TypeScript (finis les deux moteurs Python).
- Python restreint uniquement à un script de synchronisation automatique (cours de bourse `yfinance` et import Trade Republic `pytr`) écrivant directement dans la DB SQLite commune.

## Vision produit

L'app doit devenir un cockpit patrimonial familial clair, local et fiable.

Elle doit répondre rapidement à quatre questions:

- Combien vaut mon patrimoine aujourd'hui ?
- Qu'est-ce qui a changé depuis la dernière période ?
- Quelles données doivent être corrigées ou mises à jour ?
- Où vais-je si ma trajectoire continue ?

L'objectif n'est pas d'ajouter plus de KPI, mais de rendre les KPI existants plus lisibles, plus actionnables et plus faciles à maintenir.

## Architecture cible

Repo cible proposé:

```text
patrimoine-app/
  app/                      Routes Next.js
  components/               UI réutilisable
  features/                 Domaines produit
    dashboard/
    accounts/
    cashflow/
    portfolio/
    imports/
    projections/
    data-quality/
  lib/
    db/                     SQLite, migrations, repositories
    domain/                 Logique métier TypeScript (ex: projections)
    utils/
  scripts/                  Outils locaux (script Python de synchronisation yfinance/pytr)
  data/                     DB locale ignorée par Git
  docs/                     Décisions, specs, mapping legacy
```

La structure doit rester volontairement plate. Si un dossier ne sert pas tout de suite, il n'est pas créé.

## Stratégie Python

Python est conservé de manière très ciblée pour ce qu'il fait le mieux et ce qui est difficile à réécrire en TypeScript : la récupération automatique de données externes (web-scraping Yahoo Finance, WebSocket privé Trade Republic).

Rôle exclusif de Python :

- Un script de synchronisation local (`scripts/sync_market_data.py`) qui utilise `yfinance` pour les cours de marché/FX et `pytr` pour l'authentification/import Trade Republic.
- Ce script écrit directement les prix, taux et transactions TR dans la base SQLite commune `patrimoine.db`.
- Next.js lance ce script en arrière-plan à la demande (via un processus enfant) sans avoir besoin d'API web intermédiaire ou de serveur FastAPI.

Porté à 100% en TypeScript :

- Le moteur de projection (déterministe et Monte Carlo).
- Tous les calculs d'indicateurs de performance et de risque de portefeuille.
- La génération des tableaux d'amortissement de crédit.

## Domaines produit à reconstruire

### 1. Vue d'ensemble

Premier écran de l'app.

Contenu prioritaire:

- patrimoine net
- variation récente
- allocation par grande classe d'actifs
- liquidités
- crédits restants
- cashflow récent
- alertes de données
- dernière mise à jour

But: comprendre la situation en moins de 10 secondes.

### 2. Comptes

Remplace la dispersion actuelle des panels.

Regroupe:

- comptes bancaires
- bourse
- immobilier
- crédits
- private equity
- entreprises

Chaque compte doit avoir:

- solde ou valorisation
- historique
- transactions ou événements
- données manquantes
- actions disponibles

### 3. Flux

Regroupe revenus, dépenses, épargne, Sankey et tendances, calculés 100% dynamiquement à la volée à partir de la table `transactions`. Aucune table d'agrégation `depenses` ou `revenus`.

Priorité:

- évolution mensuelle
- taux d'épargne historique
- revenus passifs (dividendes/intérêts)
- répartition catégorielle et diagramme Sankey
- anomalies (transactions non catégorisées)
- anomalies ou mois incomplets

### 4. Portefeuille

Vue dédiée aux actifs de marché.

Contenu:

- positions
- allocation
- performance
- devises
- historiques de prix
- analyses avancées dans un onglet secondaire

### 5. Projections

Moteur de calcul unifié écrit en TypeScript (`lib/domain/projections.ts`), offrant deux modes de simulation exécutés instantanément dans le serveur/navigateur Next.js :

- **Trajectoire** : Projection déterministe linéaire (scénario principal).
- **Simulation** : Simulation stochastique Monte Carlo et stress-tests paramétrables.

### 6. Données

Espace de confiance.

Contenu:

- imports Bankin
- historique des imports
- rollback
- mapping des catégories
- qualité des données
- prix/tickers manquants
- FX manquants
- snapshots

## Connexion bancaire

Ce n'est pas la première brique.

Avant de brancher un agrégateur bancaire, il faut isoler le concept de source de données.

Connecteurs cibles:

- Bankin CSV manuel
- Trade Republic
- saisie manuelle
- futur connecteur bancaire API

Interface conceptuelle:

```text
DataSource
  preview()
  normalize()
  validate()
  import()
  rollback()
```

Quand la connexion bancaire arrive, elle remplace ou complète Bankin sans casser le reste.

## Roadmap globale

### Phase 0 - Cadrage

Livrables:

- choix du nom du nouveau repo
- choix exact de la stack
- mapping des fonctionnalités existantes
- priorisation MVP
- décision sur la conservation temporaire de Python

Résultat attendu: on sait ce qu'on construit en premier et ce qu'on reporte.

### Phase 1 - Socle technique

Livrables:

- nouveau repo Next.js
- TypeScript strict
- SQLite local
- migrations
- design system minimal
- layout principal
- données de démonstration ou copie anonymisée
- scripts de lancement

Résultat attendu: app locale lancée en une commande, avec une page vide mais structurée.

### Phase 2 - Dashboard MVP

Livrables:

- lecture DB
- synthèse patrimoine
- allocation
- cashflow 12 mois
- variation récente
- alertes de données basiques

Résultat attendu: la nouvelle app apporte déjà plus de clarté que l'ancienne UI.

### Phase 3 - Import Bankin propre

Livrables:

- upload CSV
- preview
- validation
- mapping
- commit en DB
- historique import
- rollback

Résultat attendu: l'import manuel devient fluide et fiable, même avant connexion bancaire.

### Phase 4 - Comptes et transactions

Livrables:

- liste des comptes
- détail compte
- transactions
- édition simple
- catégories
- filtres
- recherche

Résultat attendu: l'app devient utilisable au quotidien.

### Phase 5 - Projections

Livrables:

- Implémentation du moteur de projection unifié en TypeScript (`lib/domain/projections.ts`) gérant le déterministe et le Monte Carlo.
- Écran Trajectoire (scénario principal).
- Écran Simulation (Monte Carlo & scénarios).
- Formulaires de sauvegarde des hypothèses de rendement et d'inflation en base.

Résultat attendu: Des simulations interactives instantanées s'exécutant entièrement en TypeScript sans dépendance runtime Python.

### Phase 6 - Portefeuille et analytics

Livrables:

- positions
- performance
- prix
- FX
- analyses avancées
- diagnostics des données de marché

Résultat attendu: les capacités bourse existantes sont réintégrées proprement.

### Phase 7 - Desktop optionnel

Livrables:

- évaluation Tauri
- build macOS
- gestion du lancement local
- choix packaging

Résultat attendu: seulement si l'app navigateur locale est validée.

## Risques principaux

### Usine à gaz

Risque: multiplier les runtimes et les couches.

Garde-fous:

- pas de FastAPI au départ
- pas de Tauri au départ
- pas d'API externe avant le pipeline d'import propre
- pas de migration totale Python dès le début

### Rewrite infini

Risque: vouloir tout refaire avant d'avoir un écran utile.

Garde-fous:

- dashboard en premier
- imports ensuite
- projections plus tard
- garder l'ancien projet comme référence tant que nécessaire

### Perte de fiabilité métier

Risque: casser des calculs déjà validés.

Garde-fous:

- tests de parité sur les métriques clés
- comparaison ancien/nouveau sur une même DB
- portage progressif

### UI jolie mais superficielle

Risque: faire une belle interface qui ne résout pas le vrai usage.

Garde-fous:

- prioriser les workflows quotidiens
- afficher les incertitudes de données
- réduire le bruit
- faire des écrans denses mais lisibles

## Definition of done du pivot

Le pivot est réussi quand:

- la nouvelle app se lance en une commande
- le dashboard est plus clair que l'ancienne app
- l'import Bankin est plus simple qu'avant
- les données restent locales
- les métriques clés correspondent à l'ancien moteur
- le code reste compréhensible
- Python n'est plus un passage obligé pour les fonctionnalités simples
- le projet peut évoluer vers Tauri sans réécriture majeure
