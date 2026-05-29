# Plan global - Pivot Patrimoine

## Decision structurante

Créer un nouveau repo propre pour la nouvelle application, en utilisant l'app PyQt actuelle comme référence métier et comme moteur legacy temporaire.

Objectif: construire une app locale moderne, simple à maintenir, centrée sur React/Next.js, sans transformer le projet en monorepo complexe.

Principes:

- Une seule app principale: Next.js.
- Une seule base locale: SQLite.
- Une seule commande de lancement en dev.
- Python reste une référence ou un moteur legacy ciblé, pas un deuxième produit.
- Toute nouvelle logique simple est écrite en TypeScript.
- Les calculs complexes déjà fiables peuvent rester temporairement en Python.
- On garde les fonctionnalités existantes, mais on réduit la surface visible et on réorganise l'expérience.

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
    domain/                 Logique métier TypeScript
    legacy-python/          Adaptateurs temporaires vers l'ancien moteur
    utils/
  scripts/                  Outils locaux
  data/                     DB locale ignorée par Git
  docs/                     Décisions, specs, mapping legacy
```

La structure doit rester volontairement plate. Si un dossier ne sert pas tout de suite, il n'est pas créé.

## Stratégie Python

Python n'est pas supprimé brutalement.

On migre progressivement:

À porter rapidement vers TypeScript:

- personnes, comptes, catégories
- transactions simples
- imports Bankin
- cashflow standard
- dashboard de synthèse
- qualité des données

À conserver temporairement en Python:

- projections avancées
- Monte Carlo
- stress tests
- efficient frontier
- analytics bourse complexes
- export PDF si utile

Règle: quand une logique Python est appelée depuis la nouvelle app, elle passe par un adaptateur explicite et documenté. Pas d'appels dispersés.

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

Regroupe revenus, dépenses, épargne, Sankey et tendances.

Priorité:

- évolution mensuelle
- taux d'épargne
- revenus passifs
- catégories principales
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

On garde les deux moteurs, mais on les renomme côté produit.

Noms proposés:

- Trajectoire: projection simple, lisible, scénario principal.
- Simulation: Monte Carlo, stress tests, hypothèses avancées.

But: masquer la complexité V1/V2 sans supprimer la puissance.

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

- écran Trajectoire
- écran Simulation
- adaptateur vers anciens moteurs Python si nécessaire
- sauvegarde des hypothèses
- comparaison de scénarios

Résultat attendu: les fonctionnalités puissantes reviennent dans une UX plus lisible.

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
