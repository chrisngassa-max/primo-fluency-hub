# CapTCF — audit fonctionnel rapide professeur

Date : nuit du 30 septembre au 1er octobre 2026 (Europe/Paris).

## Verdict et portée

**Exercices multi-niveaux : partiels. Quantité des devoirs : non mesurable en production pendant cet audit. Carnet : partiel pour le suivi pédagogique, utile comme carnet de vocabulaire. Assistant : orientation utile, aide pédagogique conditionnée au contexte et aux contenus validés.**

Ce document est une revue fonctionnelle du code accompagnée d'une observation limitée de production. Ce n'est pas une recette connectée complète. L'écran Studio Éclipse déjà ouvert a été observé ; aucune création, attribution, publication, correction ou génération n'a été exécutée. Le caractère « compte de recette » de la session affichée a été demandé mais n'a pas été confirmé au moment de cette rédaction. Aucun dossier d'élève réel n'a été ouvert pour tester les parcours.

Les conclusions de code ne prouvent ni le stock disponible dans un compte ni la réussite des opérations distantes. « Non vérifié » ne signifie pas « absent ».

## Préservation et versions

- Dépôt : `D:\SITES\CAPTCF`.
- Branche : `captcf-lot-02b-assistant-help-packs`.
- HEAD fonctionnel audité : `a162574ca588d28b7be68c55319e7954b78dce96`.
- Référence locale `origin/main` : `67c48e3e70872f895b926048067832bd767ce273` ; pas de fetch ni de preuve nouvelle du commit déployé.
- La branche contient le Lot 2B assistant local. Les fiches d'aide, leur éditeur et leurs RPC ne sont donc pas présentés ici comme disponibles en production. Le transport antérieur a aussi été lu via `git show origin/main:...`.
- Fichiers non suivis préexistants préservés : archive et répertoire `20260812-b1-eclipse`, MP3 à la racine, `docs/fichiers oral/`, `docs/handoffs/CAPTCF_AUDIT_STUDIO_AUDIO_EXISTANT.md`, `supabase/.temp/linked-project.json`.
- Seul le présent rapport entre dans le commit documentaire. Une capture locale est conservée dans le répertoire déjà ignoré `.local-security-evidence/`.
- Aucune mutation Supabase demandée/exécutée, aucun appel Gemini, aucun import audio, aucun push, PR, déploiement ou migration. Aucun compte créé. Aucun secret lu ou modifié.

## Preuves et méthode

**UI-1** — production, source Éclipse déjà ouverte : `https://captcf.fr/#/formateur/studio-audio/abddcf10-a426-4701-88eb-aaf05d9fc707`.

Capture enregistrée et relue : `D:\SITES\CAPTCF\.local-security-evidence\audit-professeur-20260930\01-studio-faits.png` (704 × 764 px). Elle montre l'étape 4, les faits, l'action suivante, le hash et une barre d'étapes à défilement horizontal. Aucun formulaire n'a été soumis. Deux tentatives d'activation de l'étape 5, par les contrôles du navigateur, ont laissé l'étape 4 affichée. Aucune erreur console n'a été remontée. Cause non établie : ne pas transformer cette observation isolée en panne générale.

**CODE** — revue des composants reliés aux routes et de leurs appels, pas seulement recherche de noms de fichiers. Les fichiers cités ci-dessous sont relatifs au dépôt ; les repères sont ceux du HEAD audité.

**TEST** — exécution locale de :

```text
node node_modules/vitest/vitest.mjs run
  src/test/lot-02a4-assistant-global-eleve.test.ts
  src/test/avatar-assistant-contextual.test.ts
  src/test/avatar-assistant-faq.test.ts
  src/test/studio-audio-guided-workflow.test.tsx
Résultat : 4 fichiers, 56 tests réussis.
```

Ces tests emploient des fixtures et vérifient des comportements locaux ; ils ne valident pas la production. Une tentative complémentaire d'exécution ad hoc des huit formulations exactes n'a pas abouti (runtime `tsx` : `uv_os_get_passwd ENOMEM`, puis module `esbuild` non résolu). Aucun résultat n'en est revendiqué. Aucun nouveau test ou code produit n'a été ajouté.

## Tableau fonctionnel

Légende « Testée » : UI = observée en production sans soumission ; local = tests existants ; code = revue uniquement ; non = pas de preuve d'exécution. La colonne utilisable indique l'existence d'un parcours graphique, pas une certification de son succès distant.

| Fonction | Présente | Utilisable sans outil technique | Testée | Défaut | Priorité |
|---|---:|---:|---:|---|---|
| Banque et filtres A1/A2/B1/B2, CE/CO/EE/EO | Oui, code | Oui, prévu | Code | Stock par niveau/compétence non compté | P1 |
| Création manuelle d'un exercice vierge | Non repérée dans les entrées examinées | Non démontré | Code | Générer, coller et importer dominent ; « créer un document » n'est pas un éditeur d'exercice vierge | P1 |
| Génération depuis thème / texte / source | Oui | Oui, prévu | Code | Aucun appel exécuté ; qualité et débit non certifiés | P1 |
| Nombre minimum/maximum de questions | Partiel | Pas de réglage commun repéré | Code | Ne pas confondre nombre d'exercices et questions par exercice | P1 |
| Durée d'un exercice | Partiel | Oui si métadonnée présente | Code | `duree_estimee_secondes` facultative | P1 |
| Modification d'un exercice existant | Oui | Oui, prévu | Code | Édition des items ; sauvegarde non testée | P1 |
| Duplication à l'identique | Non établie | Partiel | Code | La duplication individuelle observée dans le code régénère via Edge | P1 |
| Brouillon → validation → publication | Oui, Studio | Oui, prévu | UI partielle + local | Cycle non exécuté ; états techniques exposés | P2 |
| Rattacher plusieurs exercices à une séance | Oui | Oui, prévu | Code | Séance nécessaire pour « Envoyer aux élèves » depuis la banque | P1 |
| Aperçu élève | Oui | Oui, prévu | Code | Pas de recette de passation connectée | P1 |
| Import et droits audio | Oui | Oui, prévu | UI : étapes terminées | Aucun nouvel import ni enregistrement | — |
| Transcription et analyse | Oui | Oui, prévu | UI : étape terminée | Aucun traitement relancé | — |
| Vérification/reprise des faits | Oui | Oui | UI | Hash, UUID et vocabulaire technique occupent l'écran | P2 |
| Génération audio A1–B2 | Oui | Oui, prévu | Code + local | Aucune nouvelle variante produite ni qualité validée | P1 |
| Relecture/publication/ajout séance audio | Oui | Oui, prévu | UI : états + code | Ajout séance bloqué tant qu'aucune variante n'est publiée ; garde-fou normal | — |
| Devoir manuel avec plusieurs exercices | Oui | Oui, prévu | Code | Banque chargée limitée aux 100 derniers exercices du formateur | P1 |
| Retirer avant envoi | Oui | Oui, prévu | Code | Décocher en manuel ; retirer dans la prévisualisation automatique | — |
| Réordonner un devoir composé | Non repéré dans les parcours étudiés | Non démontré | Code | Ordre de séance disponible, pas de composeur équivalent trouvé pour devoirs | P1 |
| Quantité et durée du devoir | Partiel | Oui, indicatif | Code | Plusieurs conventions de calcul incompatibles avec une garantie de durée | P1 |
| Séries automatiques | Oui, reliées au tableau de bord/pilote | Oui, prévu | Code | Options 3/5/8 exercices ; exécution non testée | P1 |
| AutoHomeworkPreviewDialog | Oui, relié à la fin de séance | Graphique mais contenu invalide identifié | Code | Contenus `{}` et envoi possible dès l'ouverture en mode automatique mémorisé | P0 |
| Réutiliser un ancien devoir | Partiel | Oui, prévu | Code | « Renvoyer » génère un nouvel exercice ; réemploi identique non démontré | P1 |
| Différenciation par niveau | Partiel | Oui, plusieurs parcours | Code | Niveau, difficulté et variante sont des notions distinctes ; recette A1–B2 non faite | P1 |
| Attribution individuelle / groupe | Oui | Oui, prévu | Code | Sélection de membres et produit exercices × destinataires | — |
| Échéance | Oui | Oui, prévu | Code | Date dans l'envoi manuel/automatique et cible de série | — |
| Correction immédiate / différée | Oui, logique de passation | Choix uniforme professeur non établi | Code | Politiques immediate/manual_release/scheduled ; vérifier l'entrée de configuration par parcours | P1 |
| Suivi rendus/non rendus | Oui | Oui, prévu | Code | Statuts et filtres présents ; aucune donnée réelle testée | — |
| Reprise d'un devoir | Oui, brouillon local | Oui, prévu | Code | Réponses/audio restaurés localement ; pas de preuve de reprise sur un autre appareil | P1 |
| Carnet de mots | Oui | Oui, prévu | Code | Vocabulaire enregistré, définition, traduction, contexte ; pas un carnet de progression | P2 |
| Progression / historique / bilans | Oui, écrans distincts | Oui, prévu | Code | Synthèse « réussi → retravailler → prochain travail » dispersée | P2 |
| Observation professeur / validation / correction de niveau | Oui, modules distincts | Oui, prévu | Code | Bilan, observations par élève, niveaux et base de référence séparés | P2 |
| Orientation vers remédiation | Oui | Oui, prévu | Code | Plusieurs points d'entrée ; résultat non testé | P1 |
| Assistant sur les routes élève | Oui, montage commun | Oui, prévu | Local + code | Couverture structurelle, pas observation visuelle de chaque route | — |
| Assistant consigne / indice en devoir | Partiel | Oui si contexte autorisé | Local + code | Aide validée limitée ; refus/fallback à distinguer d'une panne | P2 |
| Éditeur générique de fiches d'aide Lot 2B | Local uniquement | Non établi en production | Code | Ne pas compter le travail local comme livré | — |

## 1. Parcours exercices — partiel

`src/pages/formateur/ExercicesPage.tsx` expose les filtres (lignes 37–38), la génération à partir d'un thème, l'import de texte, l'édition d'items (autour de 499 et 1027), les aperçus et l'envoi groupé. La durée affichée dépend d'une métadonnée facultative (autour de 968).

Le formulaire thème propose A1, A2, B1, B2 et les compétences ; cela ne démontre pas que la génération respecte tous ces choix. Aucun réglage commun du minimum/maximum de questions n'a été identifié dans les formulaires étudiés. La source Éclipse expose les références à six questions A2 dans ses faits ; ce n'est ni une mesure du stock publiable ni une recette de ces questions.

`DocumentGenerationDialog.tsx` compose un document depuis les exercices sélectionnés, ou un gabarit avec items vides. Son bouton « Créer un document » ne doit pas être compté comme création manuelle d'un exercice interactif.

`SendExercisesToStudentsDialog.tsx` exige une séance disponible, puis appelle `sendLibraryExercisesToStudents`. C'est un chemin réel relié à la banque. Son résultat n'a pas été testé. La playlist de séance possède un réordonnancement (`SessionPlaylistPanel.tsx`), avec verrouillage des activités déjà commencées ; il ne faut pas en déduire une fonction identique dans les devoirs.

## 2. Studio audio — guidé mais dense

Les huit étapes sont présentes dans l'interface. Sur la source observée : import, droits et transcription terminés ; faits en cours ; génération et relecture indiquées terminées ; publication disponible ; ajout séance bloqué. L'action suivante recommande la confirmation des faits. Cette confirmation est restée décochée et le bouton désactivé.

La reprise est implémentée avec `resolveStudioSteps(...).recommendedStep` à l'ouverture du wizard. La reprise effective observée arrive à l'étape 4. Les faits réels, leur hash et la famille A2 n'ont pas été modifiés.

À 704 px de largeur, l'écran reste lisible mais les étapes finales demandent un défilement horizontal ; les identifiants techniques et les 18 faits allongent fortement la lecture. Ce constat ne démontre pas une inutilisabilité sur portable : aucune matrice 1366 × 768/mobile n'a été réalisée. La recommandation de prochaine action est un point positif.

Nombre de clics complet import→publication : **non mesuré**, puisque les actions distantes sont interdites. Deux tentatives de navigation vers l'étape 5 sans changement observé ; pas de confirmation, publication ou contournement du garde-fou. Les étapes 6 et 7 réutilisent le même composant de relecture dans le code : leur différenciation visuelle mérite une recette dédiée, pas une conclusion d'échec ici.

## 3. Devoirs — plusieurs chemins, une anomalie bloquante

### Manuel et séries

`EndOfSessionSection.tsx` permet de sélectionner plusieurs exercices et plusieurs membres, retirer une sélection et fixer une échéance. La requête de banque comporte `limit(100)` ; ce n'est pas un maximum métier garanti, mais une limite de ce sélecteur. Aucune limite globale d'exercices par devoir n'est établie. L'envoi produit une ligne par couple exercice/élève ; un devoir composé réordonnable n'est pas démontré par ce flux.

`GenerateHomeworkSeriesDialog.tsx` propose 3 (~15 min), 5 (~30 min) ou 8 (~45 min) exercices par série, avec séance/date cible. Il est appelé depuis `Dashboard.tsx` et `SessionPilot.tsx`. Il s'agit d'une fonctionnalité reliée, non d'un composant isolé, mais la génération n'a pas été lancée.

`SessionBilan.tsx` propose aussi des devoirs à partir d'exercices non traités et un autre dialogue basé sur les observations. Ces parcours expliquent la dispersion des actions ; ils ne doivent pas être additionnés comme une seule expérience cohérente et testée.

### AutoHomeworkPreviewDialog : défaut confirmé par code, non reproduit en production

Aux lignes 195–225, les séries « remédiation » et « consolidation » sont construites avec une consigne générique et `contenu: {}`. Le contenu de l'exercice de référence est chargé mais n'est pas copié. Aux lignes 307–346, ces objets peuvent être insérés dans `exercices`, puis attribués via `devoirs`. Aucun remplissage intermédiaire des questions n'apparaît dans ce chemin.

Aux lignes 377–389, si le groupe a mémorisé le mode `automatic`, l'ouverture et le chargement peuvent appeler `handleSendAll()` sans clic final. Le dialogue n'a donc pas été ouvert pendant l'audit. La combinaison « contenu vide + envoi automatique » est le défaut P0 principal.

### Réemploi, suivi et reprise

`DevoirsFormateur.tsx:179–252` : « Renvoyer » appelle `generate-exercises`, crée un nouvel exercice et un nouveau devoir. `SessionPilot.tsx:1043–1107` fait de même pour la duplication individuelle. Ce n'est pas une copie fidèle gratuite. Aucun de ces boutons n'a été activé.

Le suivi possède les états terminé, non commencé, expiré et arrêté. `DevoirPassation.tsx` charge un résultat existant et restaure les réponses/audio du brouillon local ; la correction respecte une politique immédiate, manuelle ou planifiée. Ces mécanismes n'ont pas été exercés avec un élève réel, ni validés entre deux appareils.

## 4. Quantité — scénarios et limites

**Aucun inventaire distant par niveau/compétence n'a été effectué. Le stock réellement utilisable est donc inconnu, pas nul.** Ni la durée promise ni les besoins de quatre niveaux ne peuvent être validés à partir du seul nombre de lignes d'exercices.

Les estimations suivantes sont des budgets de préparation, pas des chronométrages. Hypothèse : exercices déjà disponibles, adaptés et relus. Une « action » est un choix ou clic significatif, hors saisie, navigation initiale et validation finale non exécutée. Depuis une fin de séance ouverte, le chemin manuel nécessite approximativement `N sélections + ouverture + échéance + envoi`, soit N+3 actions, auxquelles s'ajoutent les destinataires non présélectionnés et la relecture.

| Scénario | Stock utilisable observé | Volume de planification, à vérifier | Actions estimées | Préparation estimée | Répétitions / blocages / risque |
|---|---|---|---|---|---|
| Devoir 10 min | Inconnu | 2–3 exercices courts, sans garantie | 5–6 + relecture/destinataires | 3–8 min | Aucun préréglage 10 min dans les options 15/30/45/60 de fin de séance ; choisir et chronométrer réellement |
| Devoir 20–30 min | Inconnu | 4–6 courts ; série proposée de 5 (~30 min) | 7–9 en manuel | 5–12 min | Durées variables, quantité de questions non normalisée ; risque trop court malgré 5 exercices |
| Séance 45–60 min | Inconnu | 6–10 activités courtes avec temps collectif ; hypothèse pédagogique | 9–13 + organisation et ordre | 10–25 min | Construction et relecture du déroulé ; compte d'exercices insuffisant pour mesurer oral, consignes et correction |
| Ensemble A1–B2 | Inconnu pour les 16 couples niveau × compétence | Au moins 4 variantes pour une même activité ; pas couverture des 16 couples | 4× sélection/relecture ; total non mesurable sans stock | 15–40 min si variantes existantes ; génération exclue | Vérifier chaque niveau, les supports et l'aide ; risque de volume égal mais durée inégale |

Dans la prévisualisation automatique, le défaut est plus fondamental : `round(durationMinutes / 4)` détermine le volume initial, puis des durées par format sont additionnées, alors que le contenu est vide. Le volume peut être réglé entre 1 et 30 dans ce dialogue. Cela n'en fait pas 1 à 30 exercices pédagogiquement prêts.

Conclusion quantité : **non mesurable globalement ; chemin automatique identifié insuffisant qualitativement**. La banque peut être abondante sans contenir assez d'exercices relus, affectables et correctement calibrés par niveau.

## 5. Carnet et suivi — partiels, pas une coquille

`CarnetMots.tsx` est un véritable carnet lexical : mots sauvegardés, traduction, définition, phrase de contexte, regroupement par date, lecture vocale et suppression. Aucune de ces actions de modification/audio n'a été déclenchée. Il ne répond pas à lui seul aux questions « ce que j'ai fait/réussi/retravaillé ».

`Progression.tsx` fournit un autre écran de niveau et compétences, avec vue formateur et réglage de base de référence. `BilanSeance.tsx` et `BilanDevoirs.tsx` sont des bilans distincts ; le second comprend un lien « Voir mes prochains devoirs ». Côté professeur, `SessionBilan.tsx` contient des notes complémentaires, `SessionStudentOutcomesTable`, une validation et des propositions de remédiation. La validation d'une compétence n'a pas été exécutée ni confondue avec une simple note de séance.

| Question utilisateur | Réponse dans le produit selon le code | Limite de preuve |
|---|---|---|
| Ce que j'ai fait | Séances, devoirs, résultats/bilans | Historique réel non consulté |
| Ce que j'ai réussi | Résultats et progression | Aucune cohérence inter-écrans testée |
| Ce que je dois retravailler | Bilans et recommandations/remédiation | Dépend des bilans disponibles ; pas une synthèse dans le carnet |
| Ce que je dois faire maintenant | Accueil, devoirs, séance, assistant | Pas de parcours connecté de test |
| Où est le prochain devoir | Mes devoirs, lien depuis bilan | Présence code, pas attribution testée |
| Quand demander de l'aide | Assistant et sollicitation professeur | Signalement pouvant écrire une donnée, non exécuté |
| Professeur : observer / corriger / valider | Observations de séance, notes, profil/niveaux | Opérations dispersées, sauvegardes non testées |

## 6. Assistant — distinguer orientation, aide et refus

Le montage commun dans `EleveLayout.tsx:95` et le catalogue `eleveRouteCatalog.ts` couvrent les routes élève, y compris devoirs, séances, carnet, progression, bilan et évaluation. Les tests vérifient cette couverture structurelle ; **aucune affirmation de présence visuelle testée sur toutes les routes**.

Les huit formulations demandées sont analysées ci-dessous ; les comportements connexes sont couverts par les tests existants, mais les huit chaînes exactes n'ont pas toutes été exécutées. Aucune question n'a été soumise à une Edge pendant cet audit.

| Question | Comportement identifié | Classification / limite |
|---|---|---|
| Où suis-je ? | Orientation à partir du catalogue et de la route | Fondée sur la page ; test local d'orientation réussi |
| Que dois-je faire ? | Orientation « maintenant », selon les faits disponibles | Réponse conditionnelle, pas invention d'un travail absent |
| Où sont mes devoirs ? | Lien Mes devoirs et contexte de devoirs de l'utilisateur | Orientation fondée ; cas local avec fixtures testé |
| Explique la consigne | Avec contexte pédagogique : résolution serveur ; sinon orientation/FAQ | Ne pas confondre explication réelle d'item et conseil générique |
| Donne-moi un indice | Banque d'indices validés et autorisation ; absence possible | Aide indisponible hors couverture ≠ panne ; en évaluation, refus normal |
| Je suis bloqué | Peut orienter ou déclencher le signalement selon l'intention et le contexte | Formulation exacte non exécutée ; chemin signalement écrit des événements, exclu ici |
| Que dois-je retravailler ? | Orientation « next_work » ; données disponibles limitées | Pas de preuve d'un diagnostic personnel issu de tous les scores |
| Quelle est ma prochaine activité ? | Dépend de la reconnaissance par l'orchestrateur et du contexte | Formulation exacte non validée ; ne pas promettre une activité inventée |

Le transport pédagogique antérieur au Lot 2B produit un fallback explicite si le serveur est indisponible. L'aide par indices repose sur des banques validées, dont la banque pilote Louise ; ce n'est pas une couverture générale automatique de tous les exercices. L'éditeur de fiches Lot 2B élargit cette architecture **localement**, mais sa disponibilité distante n'est pas établie ici.

Un refus d'indice en évaluation est normal. Une fiche/banque absente est une limite de contenu. Une erreur réseau est un défaut technique/fallback. Une réponse générique de navigation peut être utile, sans devenir un conseil pédagogique fondé sur les résultats. Ces quatre situations doivent être distinguées dans la recette suivante.

## Cinq défauts prioritaires maximum

1. **P0 — Devoirs automatiques vides, potentiellement envoyés dès l'ouverture.** Preuve de code forte dans `AutoHomeworkPreviewDialog.tsx:195–225,307–346,377–389`, relié à `EndOfSessionSection.tsx:469`. Aucun incident utilisateur ou envoi réel reproduit. Empêcher l'envoi de contenus incomplets et rendre l'acte d'envoi explicite.
2. **P1 — Quantité annoncée sans garantie de contenu ni durée.** Plusieurs estimations et sélecteurs ; durée facultative, limite de 100 résultats dans le sélecteur manuel, pas de composeur commun avec questions/durée/ordre démontré. Ajouter un récapitulatif fiable et un inventaire exploitable par niveau.
3. **P1 — Réutilisation ambiguë et coûteuse.** « Renvoyer »/duplication individuelle régénèrent plutôt que copier. Créer un réemploi à l'identique explicite et distinguer l'adaptation générée ; faciliter la création/édition manuelle.
4. **P2 — Suivi pédagogique dispersé.** Carnet lexical, progression, bilans et devoirs ne constituent pas une synthèse unique « fait → réussi → à retravailler → prochaine activité ». Améliorer les liens et la synthèse, sans refonte globale.
5. **P2 — Studio dense et technique sur petite largeur.** UI-1 : hash, UUID, chunks et barre horizontale concurrencent l'action principale ; états de génération/revue exposés. Conserver les preuves détaillées dans un panneau secondaire et clarifier les étapes. Le comportement de navigation sans effet reste à reproduire sur compte de recette.

## Plan limité à trois lots proposés, non exécutés

### Lot P0 — Empêcher les devoirs inutilisables

- Professeur : prévisualisation sans envoi implicite, alerte si contenu incomplet, validation explicite de l'envoi.
- Élève : uniquement des activités complètes et exécutables ; aucun faux devoir vide.
- Modules : `AutoHomeworkPreviewDialog.tsx`, `EndOfSessionSection.tsx`, validation partagée des contenus et chemin serveur d'attribution à identifier avant implémentation.
- Migration : non pour le premier garde-fou UI ; protection serveur à concevoir avant de décider d'une éventuelle migration. Aucune migration autorisée par cet audit.
- Tests minimaux : ouvrir un groupe configuré automatique ne crée rien ; contenu vide rejeté ; exercice valide sélectionné puis envoyé seulement sur confirmation ; échec d'une création sans attribution partielle ; recette sur données temporaires autorisées.
- Durée relative : petit à moyen, priorité immédiate (ordre de grandeur 1–3 jours selon protection serveur et traitement des échecs).
- Retour arrière : garder le chemin manuel disponible ; désactiver le chemin automatique si le correctif doit être retiré. Ne pas restaurer silencieusement l'envoi de contenus vides.

### Lot P1 — Produire et assembler suffisamment de travail

- Professeur : banque lisible par niveau/compétence, création manuelle, copie fidèle distincte de génération, sélection multiple, ordre, nombre de questions et durée cumulée, réemploi d'un ensemble.
- Élève : volume annoncé compréhensible, ordre stable, reprise conservée, variantes adaptées au niveau.
- Modules : `ExercicesPage.tsx`, `SendExercisesToStudentsDialog.tsx`, `EndOfSessionSection.tsx`, `GenerateHomeworkSeriesDialog.tsx`, `DevoirsFormateur.tsx`, `SessionPilot.tsx`, `SessionPlaylistPanel.tsx`, `DevoirPassation.tsx` et utilitaires de distribution/durée.
- Migration : probablement oui si l'on persiste un modèle de devoir composé réutilisable avec ordre ; non nécessaire pour un premier récapitulatif et des copies. Modèle à vérifier avant proposition SQL.
- Tests minimaux : stocks publiables pour les 16 couples A1–B2 × CE/CO/EE/EO ; copie sans appel IA ; ajouter/retirer/réordonner ; 10/25/60 minutes avec contenus réels de recette ; individuel/groupe ; échéance/correction ; reprise même appareil et politique inter-appareils explicitée.
- Durée relative : le plus grand des trois lots (environ 1–2 semaines, à découper après inventaire réel).
- Retour arrière : fonctionnalité activable séparément ; maintenir l'attribution manuelle existante ; évolution de schéma additive et conservation des devoirs déjà attribués.

### Lot P2 — Rendre le parcours lisible et l'aide prévisible

- Professeur : Studio simplifié visuellement, étapes cohérentes, observations et bilans mieux reliés ; disponibilité des fiches d'aide clairement annoncée.
- Élève : synthèse de progression avec prochain travail et raccourcis ; carnet de mots nommé sans ambiguïté ; distinction aide contextualisée/FAQ/aide indisponible/refus d'évaluation.
- Modules : `StudioAudioWizardPage.tsx`, composants Studio et `SourceDifferentiationFamilyActions.tsx`, `CarnetMots.tsx`, `Progression.tsx`, `BilanSeance.tsx`, `BilanDevoirs.tsx`, `SessionBilan.tsx`, `EleveLayout.tsx`, `AvatarAssistantPanel.tsx`, catalogue et orientation de l'assistant. Dépendance explicite au statut de livraison du Lot 2B, sans l'inclure silencieusement dans ce lot.
- Migration : non pour les liens, libellés et regroupements fondés sur les données existantes ; tout nouveau journal pédagogique serait un périmètre séparé à approuver.
- Tests minimaux : parcours complet sur compte de recette ; largeur portable 1366 × 768 et étroite ; reprise Studio ; huit questions exactes sur fixtures, puis compte test sans Gemini ; aide absente et évaluation ; absence d'action distante lors de simple consultation.
- Durée relative : moyen (environ 3–5 jours hors livraison du Lot 2B).
- Retour arrière : retour des composants/présentations précédents, sans suppression de données ; conserver les routes existantes.

## Conditions pour terminer la recette produit

Identifier un compte formateur de recette existant et un élève fictif déjà provisionné, avec des séances/devoirs de test clairement identifiés. Dans le cadre actuel sans mutation, compléter l'observation de la banque, des formulaires, du carnet et des parcours élève autorisés. Pour valider sauvegarde/envoi/reprise/correction de bout en bout, une autorisation distincte de données temporaires sera nécessaire ; elle n'est pas présumée ici.

La recette visuelle complète, les comptes exacts d'exercices disponibles et les temps de préparation chronométrés restent ouverts. Le rapport et son commit documentaire ne doivent pas être interprétés comme un feu vert à une publication ou à un envoi automatique.
