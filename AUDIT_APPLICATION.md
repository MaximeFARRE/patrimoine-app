# Audit de l'application Patrimoine

Date : 2026-11-11
Périmètre : dépôt complet Next.js/SQLite, analyse statique, checks déclarés et audit des dépendances. Aucun code applicatif, schéma, dépendance ou donnée locale n'a été modifié.

## 1. Résumé exécutif

Verdict : **FIX avant d'ajouter des fonctionnalités transverses**. L'application est fonctionnelle et ses garde-fous de base sont sains : les 219 tests, lint, Knip, TypeScript et le build passent. Son problème n'est pas un mauvais choix de stack ; c'est une accumulation localisée de responsabilités et de démarrages de base de données répétés qui rend toute évolution plus coûteuse pour un agent.

Les deux priorités sont :

1. mettre à niveau les dépendances vulnérables, en particulier Next.js ;
2. dissocier le bootstrap/migration SQLite des lectures d'écran.

Ensuite, la réduction la plus rentable consiste à découper les cinq fichiers-centres déjà identifiés par le guide de maintenance, sans réécrire les domaines financiers. L'architecture par features et le noyau `lib/domain` doivent être conservés.

## 2. Cartographie

```text
Routes app/ -> pages et shell
                 -> features/<domaine>/{page, queries, actions, composants}
                      -> lib/domain/ (calculs purs) -> lib/db/ (SQLite)
                      -> lib/legacy/ (Python Trade Republic / données de marché)

features/* -> components/* (dialogues, graphiques, erreurs partagés)
features/imports/* -> app/api/imports/* -> lib/legacy/ ou SQLite
```

Le produit couvre comptes, transactions, flux, portefeuille, actifs privés, projections, importations et partage familial. Il compte 245 fichiers TypeScript/TSX suivis, 50 fichiers de tests et 15 routes API. Les domaines financiers purs sont dans `lib/domain`; l'accès SQLite est majoritairement contenu dans les queries/actions de feature, ce qui est la bonne frontière à conserver.

L'incohérence importante est documentaire : `README.md:121`, `AGENTS.md:31` et `docs/maintenance-guide.md:12` indiquent `app/components -> features`, alors que 28 imports non-test de `features` vers `components` existent (par exemple `features/portfolio/portfolio-page.tsx:35-37`). Le graphe ci-dessus décrit la réalité à documenter.

## 3. Skills installés et utilisés

Les skills proviennent de [`khasky/awesome-agent-skills`](https://github.com/khasky/awesome-agent-skills), dépôt MIT au format Agent Skills, dont le README annonce la compatibilité Codex. Ils ont été examinés avant installation, puis installés dans l'environnement dédié `/Users/macbook/.codex/audit-sessions/patrimoine-app-2026-11-11/skills`, hors dépôt pour ne pas perturber Prettier ni le code applicatif.

| Skill                                        | Usage dans cet audit                                   | Apport                                                                                             |
| -------------------------------------------- | ------------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| `awesome-architecture-audit`                 | Cartographie des couches, documentation et frontières  | a révélé le graphe de dépendances documenté à l'envers et les fichiers-centres.                    |
| `awesome-slop-audit` + `awesome-humanize-en` | Recherche de duplication et d'abstraction accidentelle | a orienté vers les doublons de migration, sans qualifier un style comme défaut sans preuve.        |
| `awesome-security-audit`                     | Revue passive des routes, processus et entrées         | a identifié l'action locale sensible sans protection d'origine et les limites d'entrée manquantes. |
| `awesome-dependency-audit`                   | `npm audit --omit=dev`                                 | a établi le niveau critique de Next.js et les mises à jour disponibles.                            |
| `awesome-performance-audit`                  | Lecture des requêtes et des écritures au rendu         | a confirmé les migrations répétées et le N+1 des quote-parts.                                      |
| `awesome-database-audit`                     | Schéma, migrations et chemins de requêtes              | a confirmé l'absence de registre de migration et les blocs SQL dupliqués.                          |
| `awesome-test-gap-audit`                     | Cartographie source/tests/routes                       | a confirmé l'absence de tests de routes API et de migrations.                                      |

Les skills sont des guides de méthode, non des scanners : chaque constat ci-dessous est relié à une preuve locale. Les vérifications dynamiques sur données patrimoniales réelles, les performances avec une vraie base et un pentest sont hors périmètre.

## 4. Problèmes identifiés

| ID  | Gravité         | Constat et preuves                                                                                                                                                                                                                                                                                                                                                                                                | Conséquence                                                                                                                                            |
| --- | --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| F1  | Critique        | `npm audit --omit=dev` retourne 8 vulnérabilités : 1 critique, 5 élevées, 2 modérées. `next@16.2.6` est dans la plage vulnérable `9.3.4-canary.0 - 16.4.0`; le correctif proposé est `16.4.6`.                                                                                                                                                                                                                    | Exposition aux avis Next.js, dont plusieurs concernent App Router et Server Actions.                                                                   |
| F2  | Haute           | 28 appels non-test à `migrateDatabase()`, dont au début des lectures d'écran : `features/dashboard/queries.ts:75`, `features/accounts/queries.ts:100`, `features/portfolio/queries.ts:45`, `features/projections/queries.ts:149`. La migration exécute le schéma et trois normalisations qui écrivent (`lib/db/migrations.ts:98,154-156`).                                                                        | Une navigation peut faire des DDL/DML, augmenter la latence et rendre les lectures difficiles à raisonner ou à tester.                                 |
| F3  | Moyenne         | `lib/db/migrations.ts:82-93` et `133-151` répètent les mêmes migrations de colonnes. La création de `asset_splits` et de son index est répétée dans `lib/db/migrations.ts:102-114` alors que le schéma les contient déjà (`lib/db/schema.sql:270,290`).                                                                                                                                                           | La logique de migration est plus longue que son comportement, donc plus fragile à modifier.                                                            |
| F4  | Moyenne         | Composants orchestrateurs : `features/portfolio/portfolio-page.tsx` (1 563 lignes), `features/imports/tr-import-client.tsx` (1 138), `features/private-assets/private-assets-page.tsx` (814), `features/projections/projections-page.tsx` (737). Par exemple le portefeuille concentre état, tri, formulaires, modales et actions à `portfolio-page.tsx:80-227`.                                                  | Un changement UI local exige de charger beaucoup de contexte sans rapport direct.                                                                      |
| F5  | Moyenne         | `features/imports/tr-import-service.ts` fait 1 257 lignes et mêle preview, persistance, création d'actifs, rapprochement du portefeuille et comptes. Ses frontières commencent à `:96`, `:634`, `:848`, `:923`.                                                                                                                                                                                                   | Le chemin d'import le plus sensible est coûteux à comprendre et à modifier sans régression.                                                            |
| F6  | Moyenne         | La documentation de dépendances est contradictoire (section 2). `docs/maintenance-guide.md:144` annonce encore 36 fichiers/160 tests, alors que le dépôt contient 50 fichiers de test et Vitest exécute 219 tests.                                                                                                                                                                                                | Les agents doivent vérifier les documents au lieu de pouvoir les utiliser comme raccourci fiable.                                                      |
| F7  | Moyenne         | La route `app/api/imports/tr/update-pytr/route.ts:13-19` lance un `pip install --upgrade pytr` sur un POST sans contrôle d'origine ni confirmation. `reset` suit la même forme à `app/api/imports/tr/reset/route.ts:5-7`. Les routes Bankin et TR lisent des fichiers sans limite de taille (`app/api/imports/bankin/commit/route.ts:10-23`, `app/api/imports/tr/commit/route.ts:7-43`); seule Linxea fixe 10 Mo. | Une page web hostile peut déclencher les POST simples sur `localhost` (CSRF local) ; des entrées disproportionnées peuvent saturer le processus local. |
| F8  | Moyenne         | Les 15 fichiers `app/api/**/route.ts` ne sont importés par aucun test (`rg` sur tous les `*.test.ts` : 0) ; aucun test de migration n'existe. Il n'y a pas de configuration de test navigateur.                                                                                                                                                                                                                   | Les contrats HTTP, les plafonds de fichiers et les évolutions de schéma peuvent régresser sans test rouge.                                             |
| F9  | Basse à moyenne | Pour un scope personne, `getAccountScopeOwnershipPctWithDb()` appelle `getAccountOwnershipsWithDb()` (`features/sharing/ownership.ts:50-59`), qui exécute deux requêtes par compte (`:15`, `:20-32`). Il est appelé dans des boucles à `features/accounts/queries.ts:164-169`, `:542-544` et `features/portfolio/queries.ts:126-132`, `:366-372`.                                                                 | Coût N+1, qui augmente avec le nombre de comptes et se répète sur les écrans les plus consultés.                                                       |

### Analyse détaillée des recommandations importantes

#### F1 - Mettre à niveau l'arbre de dépendances

- Problème constaté : 8 vulnérabilités de production. Next.js, PostCSS et Sharp sont corrigibles via la mise à jour Next proposée ; `csv-parse` demande une montée majeure vers 7.x ; Zod est vulnérable sous 4.6.6.
- Preuves : sortie horodatée de `npm audit --omit=dev`; `package.json:17` épingle Next 16.2.6.
- Solution : créer une branche dédiée de mise à jour, appliquer d'abord le correctif non majeur Next 16.4.6, puis vérifier les CVE restantes et traiter les montées majeures séparément avec les tests d'import.
- Bénéfice : enlève une exposition critique et rétablit un socle maintenable.
- Effort : faible à moyen. Risque : moyen, car Next est au centre de l'exécution. Priorité : P0.

#### F2/F3 - Faire de la migration une étape explicite et idempotente

- Problème constaté : les lectures d'écran peuvent migrer et normaliser des données ; le fichier contient des chemins dupliqués.
- Preuves : appels listés ci-dessus et DDL/DML de `lib/db/migrations.ts`.
- Solution : conserver `npm run db:migrate` comme unique point de migration, ajouter un petit registre de versions appliquées et des migrations datées/transactionnelles. Retirer ensuite les appels des queries/services ; garder une initialisation unique et explicite pour la première ouverture si nécessaire. Supprimer les doublons seulement après un test de migration d'une copie de base existante.
- Bénéfice : les lectures redeviennent des lectures ; le coût cognitif, les écritures inattendues et le risque de migration partielle baissent fortement.
- Effort : moyen. Risque : élevé sur les données personnelles, donc sauvegarde et test de bases représentatives obligatoires. Priorité : P1.

#### F4/F5 - Extraire par workflow, pas par couche abstraite

- Problème constaté : cinq fichiers portent trop de responsabilités, mais les composants et fonctions extraits existent déjà dans plusieurs cas.
- Preuves : tailles et frontières listées dans F4/F5 ; `docs/maintenance-guide.md:55-70` liste déjà précisément les extractions rentables.
- Solution : une extraction par commit, dans l'ordre Trade Republic (session/2FA, CSV, preview/mapping, commit), portefeuille (formulaires puis tableaux), puis actifs privés et projections. Les nouvelles unités restent colocées dans leur feature et reçoivent des props simples. Ne pas créer de store global ni de framework de formulaires.
- Bénéfice : une modification demandera de lire un seul workflow au lieu d'un écran entier, sans modifier les calculs métier.
- Effort : moyen à élevé, fractionnable. Risque : moyen. Priorité : P1.

#### F7/F8 - Durcir les frontières HTTP et les prouver

- Problème constaté : routes mutantes locales sans garde d'origine, entrées déclarées par casts TypeScript au lieu de schémas, et aucun test de route.
- Preuves : `update-pytr` et `reset` ci-dessus ; aucun usage de Zod dans `app/api`, contrairement aux actions de projections et actifs privés.
- Solution : centraliser un garde minimal pour les POST API locaux (origine `localhost` attendue), exiger une confirmation explicite supplémentaire avant une mise à jour `pip`, plafonner uniformément les tailles/volumes Bankin/TR et valider les payloads au runtime. Ajouter des tests de route sans navigateur pour la garde, le plafond et la réponse d'erreur.
- Bénéfice : empêche les actions locales déclenchées à l'insu de l'utilisateur et rend les contrats d'import stables.
- Effort : moyen. Risque : moyen (le workflow local doit rester fluide). Priorité : P1.

#### F9 - Charger les quote-parts en lot

- Problème constaté : deux requêtes par compte en scope individuel dans plusieurs lectures.
- Preuves : trace source-vers-requêtes de F9.
- Solution : ajouter une query de scope qui produit une map `{ accountId -> ownershipPct }` par jointure, puis la passer aux calculs de page. Conserver `getAccountScopeOwnershipPctWithDb` pour un besoin unitaire seulement, si un appel subsiste.
- Bénéfice : supprime le N+1 et rend le filtrage des scopes plus simple à expliquer.
- Effort : faible à moyen. Risque : moyen, car la règle de quote-part est financière. Priorité : P2.

## 5. Simplifications possibles

| Action                                                | Justification                                                                                                                                                                                           | Décision recommandée                                                                     |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Supprimer les migrations SQL dupliquées               | Même comportement garanti par `schema.sql` et par le second bloc conditionnel.                                                                                                                          | Oui, avec test de migration préalable.                                                   |
| Centraliser les listes identiques de `revalidatePath` | Les mêmes huit routes sont répétées dans backups et imports (`features/backups/actions.ts:24-31`, `features/imports/actions.ts:19-26`) et sept routes dans people (`features/people/actions.ts:92-99`). | Oui, une constante/fonction explicite et locale aux vues de données, seulement après F2. |
| Remplacer les casts API par des schémas runtime       | `JSON.parse(...) as Type` ne valide rien.                                                                                                                                                               | Oui, dans le lot F7, sans appliquer Zod aux simples champs déjà validés correctement.    |
| Fractionner les pages-centres                         | La documentation connaît déjà les sous-workflows ; ils ont des frontières naturelles.                                                                                                                   | Oui, progressivement, sans extraire une abstraction générique.                           |
| Changer Next/SQLite/React ou réécrire l'application   | Aucun fait observé ne le justifie.                                                                                                                                                                      | Non. La complexité est concentrée, pas systémique.                                       |
| Supprimer une fonctionnalité                          | L'audit de code ne mesure pas la valeur métier des imports, projections, partage ou transparence.                                                                                                       | Non sans validation produit.                                                             |

## 6. Fiabilité, sécurité et performances

### Checks exécutés

| Commande               | Résultat                       |
| ---------------------- | ------------------------------ |
| `npm run format:check` | passe                          |
| `npm run lint`         | passe                          |
| `npm run knip`         | passe                          |
| `npm run test`         | passe : 50 fichiers, 219 tests |
| `npx tsc --noEmit`     | passe                          |
| `npm run build`        | passe                          |
| `npm audit --omit=dev` | échoue : 8 vulnérabilités (F1) |

La CI GitHub exécute format, lint, Knip, Vitest et build (`.github/workflows/ci.yml:21-39`) et un workflow Gitleaks existe. C'est une base utile, mais `actions/checkout@v4` et `actions/setup-node@v4` sont taguées plutôt qu'épinglées par SHA ; c'est une note de durcissement de chaîne CI, pas une vulnérabilité confirmée de l'application.

L'audit statique n'a pas trouvé de chaîne confirmée d'injection SQL : les requêtes applicatives examinées sont paramétrées, et les rares identifiants interpolés par `addColumnIfMissing` sont tous des constantes d'appel internes. Aucune conclusion n'est tirée sur les performances à volume réel : aucun `EXPLAIN` ni base personnelle n'a été utilisé.

## 7. Maintenabilité par IA

Les causes concrètes de consommation de contexte sont :

1. les écrans-centres de 700 à 1 563 lignes qui mélangent état, rendu, validation et actions ;
2. Trade Republic réparti entre client, service, routes API et adaptateur Python, sans carte de flux courte à l'entrée du module ;
3. un même effet technique (`migrateDatabase`) dispersé dans 28 points de lecture ;
4. des documents d'orientation décalés des imports et du volume réel des tests ;
5. des listes de revalidation dupliquées, qui imposent de rechercher plusieurs actions pour un seul changement de donnée.

`AGENTS.md` est déjà concis et contient les contraintes les plus importantes. Le remplacer par un gros manuel serait contre-productif. Le gain vient plutôt de trois ajouts très courts : le graphe réel des couches, une carte « modification -> fichiers » actualisée, et une fiche locale `features/imports/AGENTS.md` décrivant les flux Bankin/Linxea/TR et les commandes de test ciblées. Cette dernière ne doit être créée qu'en même temps que le premier découpage Trade Republic ; elle doit tenir sur une page.

## 8. Architecture cible proposée

L'architecture cible est une consolidation, pas une réécriture :

```text
app/ routes (assemblage uniquement)
  -> features/<domaine>/page + composants de workflow
     -> features/<domaine>/queries | actions | services
        -> lib/domain (pur, testé) | lib/db (client + migrations versionnées)
     -> components/ (UI réellement transverse, sans métier)
  -> lib/legacy (seulement les ponts Python)
```

Règles proposées :

- migration au démarrage/commande, jamais au rendu ni dans une preview ;
- une feature possède ses composants de workflow ; `components/` ne contient que la présentation transversale ;
- chaque route API mutante valide le runtime, la taille et l'origine avant d'appeler un service ;
- une query de page charge les données nécessaires en lots, puis appelle le domaine pur ;
- les services d'import sont découpés par étapes déjà présentes : parser, preview, persistance, réconciliation.

## 9. Plan d'action priorisé

| Étape | Action                                                                                                    | Impact        | Effort       | Risque       | Précondition                           |
| ----- | --------------------------------------------------------------------------------------------------------- | ------------- | ------------ | ------------ | -------------------------------------- |
| 0     | Sauvegarder une base de démonstration et une copie anonymisée représentative.                             | élevé         | faible       | faible       | avant toute migration.                 |
| 1     | Mettre Next à 16.4.6, relancer les checks et réexaminer `npm audit`.                                      | critique      | faible-moyen | moyen        | branche dédiée.                        |
| 2     | Ajouter garde d'origine, plafonds et schémas runtime aux routes d'import ; tester les erreurs.            | élevé         | moyen        | moyen        | définir la politique localhost.        |
| 3     | Ajouter tests de migration, puis remplacer les migrations dispersées par une exécution versionnée unique. | élevé         | moyen        | élevé        | étape 0.                               |
| 4     | Éliminer les doublons de `migrations.ts` et centraliser les revalidations identiques.                     | moyen         | faible       | faible-moyen | étape 3 pour les migrations.           |
| 5     | Précharger les quote-parts pour supprimer le N+1 ; ajouter les tests de scope associés.                   | moyen         | faible-moyen | moyen        | jeu de cas copropriété.                |
| 6     | Découper Trade Republic et portefeuille par workflow, un commit/test ciblé à la fois.                     | élevé pour IA | moyen-élevé  | moyen        | carte de module courte.                |
| 7     | Corriger le graphe documentaire et les compteurs périmés ; maintenir la carte de modules.                 | moyen         | faible       | faible       | après les découpages réellement faits. |

## 10. Quick wins

1. Corriger `README.md`, `AGENTS.md` et le guide de maintenance pour décrire `features -> components` et retirer le compteur de tests figé. Effort faible, risque nul.
2. Dédupliquer les blocs `import_rows`, `category_mappings` et `asset_splits` de `lib/db/migrations.ts`, avec un test de migration. Effort faible, risque moyen lié aux données.
3. Introduire un plafond uniforme de fichiers pour Bankin/TR et un test unitaire par route. Effort faible, risque faible.
4. Centraliser la liste des routes à revalider après une restauration/import total. Effort faible, risque faible.
5. Ajouter une fiche de flux de moins de 80 lignes dans `features/imports/` lors du prochain changement Trade Republic. Effort faible, risque nul.

## Feuille de route de modernisation

**Phase A - Sécuriser (1 à 2 sessions).** Mettre à jour les dépendances, encadrer les routes locales mutantes et ajouter les premiers tests HTTP.

**Phase B - Rendre la persistance prévisible (2 à 3 sessions).** Mettre les migrations sous version et test, retirer les appels au rendu, puis supprimer les doublons.

**Phase C - Réduire le contexte (itératif).** Traiter un workflow Trade Republic, puis un bloc portefeuille à la fois ; ne fusionner aucun changement de comportement financier avec un découpage UI.

**Phase D - Stabiliser l'entretien.** Actualiser la carte de modules et conserver les checks actuels. N'ajouter de test navigateur que pour les cinq parcours critiques déjà listés dans `docs/maintenance-guide.md:135-142`, après avoir stabilisé les frontières HTTP.

Les points à valider métier avant toute suppression sont : la valeur réelle de la synchronisation Trade Republic/pytr, les écrans de transparence du portefeuille, les projections Monte Carlo et les fonctions de partage familial. Leur faible appel dans le code ne permet pas de conclure qu'ils sont inutiles.
