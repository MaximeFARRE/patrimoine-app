# Audit de simplification - complément critique

Date : 2026-11-11
Référence : ce document complète `AUDIT_APPLICATION.md`; il n'annule aucun constat de sécurité ou de fiabilité déjà confirmé.

## Résultat

Le meilleur levier n'est pas une réarchitecture technique. L'application doit surtout choisir ce qui est **essentiel au premier niveau** et reléguer, ou éventuellement retirer après validation métier, le reste. La complexité est concentrée : imports (8 876 lignes / 38 fichiers), portefeuille (5 063 / 34) et projections (3 761 / 13). Unifier artificiellement ces domaines créerait plus de code qu'elle n'en supprimerait.

Verdict : **simplifier l'offre visible et les points d'entrée avant de refactorer les internals**. Les dix interventions ci-dessous sont classées par rapport bénéfice / effort. Les suppressions proposées ne sont jamais des décisions automatiques : les hypothèses fonctionnelles exigent une validation explicite.

## Méthode et limites

- Lecture ciblée du dépôt et du premier audit, sans modification applicative.
- Parcours navigateur sur une base de démonstration jetable, lancée sur `127.0.0.1`; aucune donnée personnelle, import, synchronisation, mise à jour `pytr`, sauvegarde ou suppression n'a été déclenché.
- Écrans observés : tableau de bord, Comptes, Transactions, Portefeuille, Projections et les deux onglets Paramètres. Les constats UI reposent sur cette base desktop ; mobile, accessibilité, données volumineuses et flux d'import réels ne sont pas vérifiés.
- Les chiffres de taille proviennent des fichiers TypeScript suivis à l'instant de l'audit. Ils mesurent un coût de contexte, pas la valeur métier d'une fonction.

## Constats fonctionnels vérifiés et hypothèses à valider

| Sujet                         | Évidence vérifiée                                                                                                                                              | Conclusion                                                                                                                                                 |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dashboard et Comptes          | Les mêmes quatre KPI (patrimoine net, liquidités, investi, dette) et les dernières opérations sont présents sur les deux écrans lors du parcours démo.         | Redondance visible confirmée. Garder le pilotage sur l'accueil et la liste sur Comptes est le découpage le plus simple.                                    |
| Qualité des données           | Score et compteurs sont visibles sur l'accueil puis de nouveau dans `Paramètres > Données & Imports`.                                                          | La synthèse d'accueil est utile ; la répétition détaillée dans Paramètres mérite d'être réduite ou liée.                                                   |
| Centre de données             | Un seul onglet réunit qualité, cours/FX, sauvegardes, exports, diagnostics, Bankin, Trade Republic, Linxea, mapping et historique.                             | Workflow trop hétérogène confirmé. Il n'offre pas de premier geste évident.                                                                                |
| Portefeuille                  | La synthèse affiche simultanément 5 KPI, 2 allocations, analyses TWR/volatilité/Sharpe/drawdown, benchmark, deux graphiques de performance et quatre onglets.  | Densité excessive confirmée ; l'utilité de chaque analyse avancée n'est pas mesurée.                                                                       |
| Projections                   | Épargne/cible/scénario, trajectoire, Monte Carlo, stress-tests, objectifs et paramètres/crédits partagent l'écran.                                             | La coexistence est confirmée ; retirer Monte Carlo ou stress-tests reste une hypothèse métier.                                                             |
| Trade Republic automatique    | Le flux comprend connexion, WAF, 2FA, sync, vérification, résultat, maintenance `pytr`, client de 1 138 lignes, service de 1 257 lignes et routes API dédiées. | C'est le meilleur candidat à une simplification radicale **si** l'import CSV manuel couvre l'usage réel. Rien ne prouve aujourd'hui qu'il est supprimable. |
| Flux et Transactions          | Transactions est le registre filtrable ; Flux est l'analyse agrégée.                                                                                           | Ne pas fusionner : les intentions utilisateur sont distinctes.                                                                                             |
| Portefeuille et actifs privés | Les actifs cotés et privés portent des valorisations et workflows différents.                                                                                  | Ne pas fusionner sans étude métier : une page unique augmenterait la complexité.                                                                           |

## Les dix interventions au meilleur rapport bénéfice / effort

| Rang | Intervention                                                                              | Gain probable de maintenance                                                                                                     | Effort                       | Risque       | À valider avant décision                                                                                         |
| ---- | ----------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- | ------------ | ---------------------------------------------------------------------------------------------------------------- |
| 1    | Donner un seul rôle à chaque écran de pilotage                                            | Évite les modifications en miroir dans Dashboard/Comptes et réduit la charge visuelle.                                           | S                            | Faible       | Le tableau de bord conserve les KPI et dernières opérations ; Comptes conserve liste, recherche et accès détail. |
| 2    | Transformer `Données & Imports` en parcours court avec options avancées repliées          | Réduit le plus gros écran opérationnel à 3 choix lisibles : importer, sauvegarder/exporter, maintenance avancée.                 | M                            | Moyen        | Quel import est réellement principal ? Qui utilise cours/FX, diagnostics et mapping ?                            |
| 3    | Passer Portefeuille en mode « essentiel » puis « analyses »                               | Réduit le composant mental et le contexte initial sans enlever les calculs.                                                      | M                            | Faible-moyen | Les indicateurs réellement consultés : valeur, allocation, positions, benchmark, TWR, Sharpe, transparisation.   |
| 4    | Rendre Projections progressive plutôt qu'encyclopédique                                   | Le parcours courant devient scénario -> épargne/cible -> trajectoire ; les modèles avancés restent optionnels.                   | S-M                          | Faible       | Fréquence et valeur de Monte Carlo, stress-tests, objectifs et réglages crédit.                                  |
| 5    | Décider explicitement du devenir de la synchronisation Trade Republic                     | Si CSV manuel suffit, plusieurs centaines de lignes, routes, Python, 2FA/WAF et maintenance disparaissent.                       | L si retrait, S pour mesurer | Élevé        | Nombre d'utilisations, temps économisé, fiabilité réelle, et besoin d'une synchronisation automatisée.           |
| 6    | Ne pas créer d'« importeur générique »                                                    | Évite une abstraction qui cacherait des règles Bankin/Linxea/TR incompatibles. Réduit le risque d'un futur monolithe plus grand. | S                            | Faible       | Aucun : décision technique de ne rien mutualiser hors primitives réellement identiques.                          |
| 7    | Exécuter la migration existante une fois, hors des lectures                               | Supprime 28 points de connaissance et des écritures au rendu, sans introduire un framework de migrations.                        | M                            | Moyen        | Parcours d'installation et mise à jour sur une base ancienne ; sauvegarde de test obligatoire.                   |
| 8    | Charger les quote-parts de comptes en lot                                                 | Réduit des requêtes répétées et simplifie la lecture des queries de scope.                                                       | S                            | Moyen        | Cas de copropriété, quotes-parts implicites et vues famille/personne.                                            |
| 9    | Découper uniquement les workflows déjà identifiés, colocés dans leur feature              | Une modification Trade Republic ou Portefeuille cible 1 à 3 fichiers au lieu de lire un écran/service entier.                    | M                            | Moyen        | Ne pas déplacer de logique métier ni créer de store global ; extraction par workflow testable seulement.         |
| 10   | Mesurer trois tâches avant/après, puis arrêter les refactors qui ne réduisent pas le coût | Évite d'investir dans une élégance sans gain pour Codex.                                                                         | S                            | Faible       | Disponibilité d'une métrique de tokens dans l'outil utilisé ; sinon noter `inconnu`.                             |

### 1. Écrans de pilotage : supprimer la répétition, pas l'information

**Problème.** Le parcours de démonstration montre les quatre KPI patrimoniaux et une liste d'opérations tant sur l'accueil que sur Comptes. Cela impose deux endroits à relire et à garder cohérents.

**Simplification.** L'accueil devient le cockpit : KPI, alertes, évolution et une courte liste d'opérations. La page Comptes devient la gestion : liste de comptes, création, navigation vers le détail. Les KPI globaux et les transactions récentes y disparaissent ou deviennent un lien vers les écrans propriétaires.

**Gain / effort / risque.** Faible effort, risque fonctionnel faible, gain durable de lisibilité et de contexte. Il faut vérifier que les utilisateurs n'ouvrent pas Comptes comme écran d'accueil; dans ce cas, conserver seulement le solde net en en-tête.

### 2. Centre Données & Imports : trois actions, le reste en avancé

**Problème.** L'onglet `Paramètres > Données & Imports` juxtapose dix préoccupations différentes. Bankin, Trade Republic et Linxea sont des entrées de données; sauvegarde/export est une sécurité; marché, diagnostics et mapping sont de la maintenance.

**Simplification.** Garder une page, mais la structurer autour de :

1. `Importer des données` - fournisseur choisi puis assistant correspondant ;
2. `Sauvegarder ou exporter` ;
3. `Maintenance avancée` - cours/FX, diagnostics, mapping, historique et `pytr` repliés par défaut.

Ne pas créer un wizard générique ni une route par outil. Cette réorganisation réemploie les fonctions présentes et réduit la décision initiale.

**Gain / effort / risque.** Moyen, car le fichier d'import reste dense mais l'expérience et les interventions UI deviennent plus localisées. Risque faible si les sections avancées restent accessibles. Valider la priorité des trois sources et le besoin de voir le score de qualité dans ce contexte.

### 3. Portefeuille : valeur et positions d'abord

**Problème.** Le premier onglet combine une synthèse complète et une station d'analyse : valeur, PnL, revenus, benchmark, allocations, TWR, volatilité, drawdown, Sharpe et comparaisons d'actifs.

**Simplification.** Définir un premier niveau limité à valeur, allocation, positions et une alerte de fraîcheur. Conserver le benchmark, le graphique historique, la comparaison par actif et la transparisation dans `Analyses`, déjà proche des onglets existants. Les calculs n'ont pas besoin d'être supprimés pour réduire le contexte UI.

**Gain / effort / risque.** Moyen : `portfolio-page.tsx` peut être découpé selon ces sections existantes et la page initiale est plus calme. Risque faible sur les données, moyen sur les habitudes. Valider quelles mesures influencent réellement une décision et si la transparisation doit rester une destination propre.

### 4. Projections : séparer la décision des modèles

**Problème.** Le même écran fait coexister objectif, épargne, trois scénarios, trajectoire déterministe, Monte Carlo, stress, crédits et réglages détaillés.

**Simplification.** L'écran par défaut ne montre que : objectif, épargne mensuelle, scénario et trajectoire. Les onglets « simulation », « stress-tests » et « paramètres & crédits » deviennent une zone avancée, sans supprimer leur code à ce stade.

**Gain / effort / risque.** Faible à moyen pour un fort gain de compréhension. Risque faible si aucune fonction n'est retirée. La suppression éventuelle de Monte Carlo ou stress-tests doit attendre une validation d'usage et une décision explicite sur le niveau de conseil que le produit veut fournir.

### 5. Trade Republic : le seul candidat crédible à une suppression radicale

**Problème.** La synchronisation automatique porte la complexité essentielle d'un système externe hostile : Python, `pytr`, identifiants, WAF, 2FA, sessions, maintenance de package et huit routes TR. Cette complexité est justifiée seulement si elle évite assez de travail régulier.

**Option A - conserver.** Isoler les quatre workflows déjà visibles dans le code : connexion, sync, preview/mapping, commit. C'est le choix si la synchronisation est utilisée régulièrement et fonctionne de façon fiable.

**Option B - simplifier fortement.** Retirer synchronisation automatique, login/WAF/2FA et mise à jour `pytr`; garder l'import CSV Trade Republic, déjà exposé dans l'UI. Cela remplace plusieurs centaines de lignes et un sous-système de sécurité par un flux local connu.

**Recommandation.** Ne rien retirer avant une mesure de trois mois : nombre de synchronisations réussies, temps par CSV, erreurs de `pytr` et nombre d'interventions de maintenance. Si le CSV est majoritaire ou acceptable, l'option B est la plus grosse réduction possible du projet.

**Gain / effort / risque.** Gain très élevé si l'option B est validée; risque métier élevé, effort moyen à élevé pour un retrait propre. C'est une hypothèse à valider, pas un défaut prouvé.

### 6. Refuser l'abstraction d'import générique

Bankin (CSV/JSON bancaire, dédoublonnage et rollback), Linxea (PDF/relevé) et Trade Republic (titres, CSV, éventuel pont Python) n'ont pas le même modèle. Les placer derrière un unique « provider » ou une pipeline générique déplacerait les branches dans une couche commune et augmenterait le contexte obligatoire.

La seule mutualisation acceptable est celle qui a déjà au moins trois usages identiques et sans option : limites de fichier, erreurs HTTP, garde d'origine, historique d'import. C'est une intervention de simplification par **non-création**.

### 7. Révision critique : la migration SQLite la plus simple

Le premier audit proposait un registre de versions et des migrations datées. C'est une bonne solution pour une équipe multi-environnements ou des transformations irréversibles, mais c'est prématuré ici : le projet est local, SQLite, mono-utilisateur, et les migrations actuelles sont surtout des `CREATE IF NOT EXISTS`/ajouts conditionnels.

**Option à écarter pour l'instant :** un framework maison de migrations, des dizaines de fichiers datés, une table de ledger et un orchestrateur asynchrone. Il ajouterait des conventions, fichiers et tests avant de résoudre un besoin démontré.

**Option recommandée :** conserver une unique fonction idempotente `migrateDatabase`, la lancer explicitement avant le serveur via `npm run db:migrate` (et dans le lanceur de production), puis retirer ses 28 appels des queries et previews. Ajouter seulement un test d'une base ancienne et un test de base vide. Si une future migration ne peut pas être rendue idempotente, introduire alors un historique minimal, justifié par ce cas concret.

**Gain / effort / risque.** Gain élevé de simplicité de raisonnement; effort moyen; risque moyen sur les données, atténué par sauvegarde + deux tests de migration. Cette recommandation remplace, pour le moment, la partie la plus ambitieuse de F2 du premier audit.

### 8. Simplifier les scopes individuels sans nouvelle couche

Les pages Comptes et Portefeuille calculent les quote-parts compte par compte. Une seule query SQL chargée au début de chaque page peut produire la map de pourcentages utilisée ensuite par les deux fonctions. Ne pas créer de repository, cache ou service de scope : une query nommée et un test de copropriété suffisent.

**Gain / effort / risque.** Faible à moyen, mais le changement réduit à la fois les requêtes et le nombre d'appels que Codex doit suivre. Risque moyen : les règles de propriété sont financières. Valider famille, personne propriétaire implicite et propriété explicite partagée.

### 9. Optimisation Codex : découper les workflows, puis documenter uniquement les frontières

Les composants/fichiers-centres ne doivent pas être éclatés par type technique (« hooks », « helpers », « UI ») : cela force à ouvrir davantage de fichiers. Les unités doivent refléter un geste utilisateur complet.

| Zone           | Découpage qui réduit le contexte                 | Cible de lecture pour une modification locale                                   |
| -------------- | ------------------------------------------------ | ------------------------------------------------------------------------------- |
| Trade Republic | session/2FA, import CSV, preview-mapping, commit | 1 composant de workflow + 1 service + 1 test au lieu de client/service entiers. |
| Portefeuille   | positions, opérations, cours/devises, analyses   | 1 section + `queries.ts` seulement, sauf changement de calcul.                  |
| Projections    | trajectoire, simulation, objectifs, crédits      | 1 onglet + action/queries correspondant.                                        |
| Actifs privés  | formulaire, propriétaires, valorisations, liste  | 1 workflow + action/queries correspondant.                                      |

Créer un court `features/imports/AGENTS.md` seulement quand Trade Republic est effectivement séparé : carte des quatre flux, fichiers d'entrée et commande de test associée. Éviter un catalogue exhaustif : le premier `AGENTS.md` et `docs/maintenance-guide.md` couvrent déjà les règles globales.

**Gain / effort / risque.** Moyen à élevé pour Codex, effort moyen et risque moyen de régression UI. Chaque extraction doit tenir dans un commit avec un test ciblé; si une extraction ne réduit pas la surface lue pour une tâche réelle, l'arrêter.

### 10. Mesurer avant de déclarer un refactor « réussi »

Une simplification pour IA ne se prouve pas par le nombre de fichiers créés ou supprimés. Elle se prouve par le coût d'une même modification avant et après.

## Protocole de mesure de performance de développement

### Trois tâches de référence

| Tâche                                                                  | Nature          | État de départ attendu                                                                          |
| ---------------------------------------------------------------------- | --------------- | ----------------------------------------------------------------------------------------------- |
| T1 - ajuster une carte de synthèse Portefeuille                        | UI locale       | nécessite aujourd'hui de se repérer dans `portfolio-page.tsx` (1 563 lignes) et ses composants. |
| T2 - étendre la prévisualisation/validation d'une ligne Trade Republic | intégration     | traverse parser, service, client, route et tests.                                               |
| T3 - modifier une règle de scope de compte                             | donnée + calcul | traverse ownership, queries Comptes/Portefeuille et tests.                                      |

Les briefs, critères d'acceptation et tests attendus doivent être figés dans un ticket court avant la première mesure. Les rejouer strictement sur le même commit de départ, puis sur le commit contenant la simplification; ne pas comparer deux demandes différentes.

### Mesures à relever pour chaque essai

1. heure de départ, premier commit vérifié et durée murale ;
2. tokens d'entrée, sortie et cache affichés par Codex, si le produit les expose; sinon inscrire `inconnu`, ne jamais les estimer ;
3. fichiers dont le contenu a réellement été consulté, dédupliqués; les recherches de nom seules sont comptées séparément ;
4. fichiers modifiés, lignes modifiées, commandes et appels outils ;
5. nombre d'itérations : échec de check, correction, relance ;
6. checks demandés, durée et résultat ;
7. correction humaine/revue nécessaire après la première solution.

Utiliser une fiche de mesure hors du code applicatif ou un commentaire de ticket : le protocole n'impose aucune télémétrie nouvelle dans le produit. Exécuter chaque tâche trois fois dans un contexte neuf, même modèle et mêmes instructions, puis comparer la médiane. La qualité est une contrainte : un gain de tokens qui augmente les régressions n'est pas un gain.

### Seuil de décision

Conserver un refactor seulement s'il diminue au moins deux métriques significatives (durée, fichiers lus, itérations ou tokens disponibles) sans faire augmenter les corrections/revues. Si T1 devient plus coûteuse après l'extraction d'un composant, fusionner ou ne pas reproduire le schéma.

## Architecture de maintenance IA cible

```text
route app/ -> page de feature (assemblage)
           -> workflow utilisateur colocalisé
              -> query/action/service de cette feature
                 -> calcul pur lib/domain ou SQLite lib/db

components/ = uniquement UI transverse
lib/legacy/ = intégrations externes explicitement isolées
```

Principes opérationnels :

- une intervention normale commence par la carte de feature, pas par un scan du dépôt ;
- une modification de workflow ne traverse pas une abstraction d'import ou de formulaire générique ;
- un fichier de plus de 500 lignes n'est pas automatiquement mauvais, mais doit correspondre à un seul workflow que l'on peut nommer ;
- une nouvelle documentation n'est acceptée que si elle évite d'ouvrir au moins deux fichiers lors d'une tâche répétée ;
- un refactor qui ajoute plus de fichiers à consulter qu'il n'en retire échoue le protocole ci-dessus.

## Recommandations du premier audit à nuancer

| Recommandation initiale                             | Risque de sur-complexité                                                          | Position après revue critique                                                                                          |
| --------------------------------------------------- | --------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Registre de migrations versionnées                  | Nouveau sous-système, conventions et fichiers pour un besoin non encore prouvé.   | Remplacé par une migration idempotente unique, explicitement lancée; ledger seulement si une migration future l'exige. |
| Centraliser toutes les revalidations                | Un helper générique peut cacher quelles vues dépendent réellement d'une mutation. | Limiter à la liste exactement identique de restauration/import global; garder les listes spécifiques explicites.       |
| Ajouter des tests navigateur aux parcours critiques | Infrastructure, lenteur et fixtures peuvent coûter plus que le risque actuel.     | Commencer par tests de route et services; un seul smoke browser seulement après stabilisation du flux d'import choisi. |
| Créer un `AGENTS.md` par module                     | Trop de documentation devient du contexte obligatoire et périme vite.             | Seulement `features/imports/AGENTS.md`, court, après le découpage correspondant.                                       |
| Extraire tous les gros composants                   | Peut créer une navigation de fichiers pire que le fichier long.                   | Extraire uniquement les workflows nommables du tableau de la section 9 et mesurer T1-T3.                               |

## Feuille de décision proposée

1. Valider les choix produit : rôle de Comptes, fonctionnalités avancées Portefeuille/Projections, et avenir de la sync automatique Trade Republic.
2. Réorganiser visuellement les écrans sans supprimer de calcul ni créer d'abstraction.
3. Appliquer la migration unique hors des lectures, avec tests de base vide et ancienne.
4. Mesurer T1-T3 avant le premier découpage, puis après chaque lot de simplification.
5. Retirer uniquement les fonctions dont la décision métier et la mesure d'usage confirment le faible bénéfice.

Les questions bloquantes ne sont donc pas techniques : la synchronisation Trade Republic automatique, les analyses avancées de portefeuille et les simulations/stress-tests ont-elles une valeur récurrente suffisante pour justifier leur coût de maintenance ?
