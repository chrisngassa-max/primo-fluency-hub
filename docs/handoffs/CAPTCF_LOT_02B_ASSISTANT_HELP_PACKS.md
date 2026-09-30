# Lot 2B — proposition de stockage des fiches d'aide

Date : 30 septembre 2026. **STOP demandé : migration indispensable.**
Branche locale : `captcf-lot-02b-assistant-help-packs`.
Base après fetch : `origin/main`, `67c48e3e70872f895b926048067832bd767ce273`.
Projet consulté en lecture seule : `gudcenhmzlcvhgbgklzw`.

## Décision et périmètre réalisé

La consigne « Si une migration est indispensable : STOP ; produire seulement la proposition SQL et le rollback ; ne créer aucun chemin partiellement activable » s'applique.

Les JSON d'exercices sont accessibles aux élèves autorisés à lire la ligne entière. Y stocker une fiche complète exposerait simultanément les trois indices, les interdits et l'explication avant remise. Les JSON privés des sources/familles ne couvrent pas tous les exercices et n'apportent pas de progression atomique. Les tentatives et événements que l'élève peut écrire ne sont pas des compteurs de confiance. Le niveau demandé est actuellement fourni par le client.

Stockage proposé : deux tables dédiées, `assistant_help_packs` (révisions privées) et `assistant_help_progress` (progression serveur). Aucun droit client direct. Les métadonnées d'exercice existantes restent les références source/hash, pas le stockage de la fiche.

Livrables :

- [Proposition SQL](../proposals/assistant-help-v1-storage-proposal.sql).
- [Rollback proposé](../proposals/assistant-help-v1-storage-rollback-proposal.sql).
- Ce handoff.

Les SQL sont hors `supabase/migrations`, bloqués par une exception explicite et **non exécutés**, même localement. Ce sont des propositions de stockage, pas une migration prête à appliquer : les RPC, l'immuabilité, la validation détaillée du JSON, l'idempotence et les tests SQL doivent être conçus ensemble avant activation. Le rollback refuse des tables non vides et n'utilise pas CASCADE. Il devra être complété si la migration finale ajoute des fonctions.

Aucun code produit, adaptateur Louise, panneau, interface Gemini ou nouveau test fonctionnel Lot 2B ajouté. Les deux commits demandés sont adaptés au point d'arrêt : proposition SQL/rollback, puis documentation. Aucun commit « code et tests » ne prétend implémenter une fonctionnalité absente.

## Cartographie ciblée

Handoffs consultés : Lots 02A/A2C (contexte rôles), 02A1 Assistant devoir, 02A2 Louise, 02A3 exercices publiés, 02A4 assistant global et 05B-C Facts Editor. L'état distant lu aujourd'hui prévaut sur les anciennes mentions de versions dans ces documents.

| Sujet | Référence et constat |
| --- | --- |
| Exercice | `public.exercices` : `consigne`, `competence`, `format`, `niveau_vise`, `contenu` (items, choix et correction). `formateur_id` définit le propriétaire. |
| JSON existants | `contenu`, `animation_guide`, variantes et aides publiées ne constituent pas un coffre privé. `pedagogical_sources.metadata` et `differentiation_families.payload` ont une portée source/famille, pas universelle. |
| Relecture professeur | `src/pages/formateur/ExercicesPage.tsx`, aperçu `src/components/ExerciseStudentPreviewDialog.tsx` ; aucun nouveau panneau ajouté. |
| Chargement serveur | `supabase/functions/_shared/assistant-pedagogique/load.ts` vérifie rattachement devoir/séance, mode, publication famille, source/hash et items scellés. Un exercice hors famille publiée reste actuellement refusé. |
| Louise | `banks/registry.ts` → `banks/louise-hints-v1.ts` → `banks/deliver-hint.ts` et validation anti-fuite. |
| Distribution | `assistant-pedagogique/index.ts` reçoit encore `args.level` ; pas de progression persistante imposant 1→2→3. |
| UI élève | `src/components/eleve/AvatarAssistantPanel.tsx`, intégré dans `src/layouts/EleveLayout.tsx`. |
| Remise/libération | Devoir : `resultats` ; séance : `exercise_attempts`. Vérification côté serveur, pas par indicateur client. |

## Contrat proposé assistant-help-v1

Contrat documentaire uniquement, aucune exportation/importation applicative.

| Champ | Règle proposée |
| --- | --- |
| `contract_version` | Littéral `assistant-help-v1`. |
| `id`, `exercise_id`, `revision` | Identité de révision ; exercice réel ; numéro alloué côté serveur. |
| `source_id`, `facts_hash` | Optionnels selon l'exercice, lus depuis les références autoritaires. Si présents : correspondance exacte à chaque service. Un hash sans source est refusé. |
| `status` | `draft`, `validated`, `archived`. Sauvegarder n'est jamais valider. |
| `exercise_content_version` | SHA-256 d'un instantané canonique calculé côté serveur ; jamais un hash fourni comme preuve par le client. |
| `body.student_objective` | Texte validé expliquant l'objectif à l'élève. |
| `body.simplified_instruction` | Consigne simplifiée validée, également contrôlée contre les fuites. |
| `body.items[]` | Identifiant stable de chaque item ; trois indices ordonnés `{level: 1|2|3, text}` ; erreurs fréquentes ; explication après remise ; éléments interdits à révéler. Un exercice mono-consigne reçoit un identifiant stable explicite. |
| `body.audio_rules` | Politique de replay et limite d'écoutes alignées sur l'exercice ; ne peut jamais augmenter les droits du lecteur ni ceux du mode. |
| `validated_by`, `validated_at` | UID du formateur propriétaire et date serveur, absents du brouillon. Aucune valeur autoritaire acceptée du client. |
| `created_by`, dates, archivage | Audit serveur ; conserver la validation antérieure lors d'un archivage. |

Les types/longueurs, champs inconnus, couverture exacte des items, niveaux uniques et textes non vides seront vérifiés par un validateur strict. Le `CHECK` JSON de la proposition n'assure que la forme objet : **il ne suffit pas à valider le contrat**.

L'empreinte doit couvrir titre, consigne, compétence, format, niveau, contenu pédagogique complet (items, options, correction), règles audio et références source/hash ; exclure les champs d'audit et les fiches elles-mêmes. La canonisation doit être spécifiée et testée entre les composants. Toute divergence bloque le service, même si le statut reste `validated`. `updated_at` seul ne suffit pas. Revalidation explicite requise ; jamais de report automatique de validation.

## Conditions de la future implémentation

1. RPC professeur : `auth.uid()` obligatoire, rôle formateur serveur et propriété `exercices.formateur_id`. Créer/modifier un brouillon, valider et archiver par actions distinctes. Une révision validée est immuable ; une nouvelle édition ouvre une révision brouillon. Remplacer la fiche active et archiver l'ancienne dans une transaction.
2. RPC de distribution : identité issue du JWT, rattachement réel vérifié, publication autoritaire, mode recalculé, fiche validée et version/source/hash exacts. Verrouiller progression et révision avant de servir le prochain indice. Revalider le contenu dans cette transaction ; traiter les courses avec l'édition, l'archivage et les retries. Le client n'impose ni niveau ni utilisateur ni preuve de remise.
3. Portée de progression canonique par élève, révision, activité et item. Le mode ne fait pas partie de la clé : un changement de mode ne doit pas remettre le compteur à zéro. Le passage devoir→séance ne doit pas permettre de contourner les plafonds ; les règles de rattachement font autorité.
4. Entraînement : 1→2→3 ; devoir : 1 seulement ; évaluation : navigation/technique uniquement, aucun indice, correction, explication ou replay additionnel. Explication après remise, avec libération requise en devoir ; conserver le contrôle existant de libération en séance jusqu'à décision explicite sur sa sémantique.
5. Projeter seulement le champ autorisé ; ne jamais retourner le JSON complet à l'élève, ni corrections, interdits, choix scellés ou justification. Tous les textes pédagogiques pré-remise passent les contrôles anti-fuite, pas seulement les indices. Erreurs fréquentes et consigne simplifiée sont également concernées.
6. Absence, obsolescence, brouillon ou archivage : « Cette aide pédagogique n’a pas encore été validée par votre professeur. » Aucun indice inventé. Ce nouveau message **n'est pas encore implémenté** ; le fallback existant reste inchangé.
7. Réutiliser `captcf-assistant-qa`, sans nouvelle Edge. Fonctions SQL à chemin fixe et objets qualifiés, EXECUTE révoqué à PUBLIC/anon, privilèges minimaux revus. Aucun service_role côté frontend. L'interface professeur future doit avoir labels visibles, clavier, boutons ≥44 px, erreurs près des champs et aucun débordement horizontal.
8. Gemini : éventuelle interface de proposition de brouillon, désactivée ; aucun client IA initialisé ni appel ; validation toujours humaine. Rien de cela n'est activé dans ce lot arrêté.

## Louise et état distant vérifié

Lecture du 30 septembre : `captcf-assistant-qa` **v11 ACTIVE**, `verify_jwt=true`. Le fichier déployé de banque Louise correspond au fichier local après normalisation des fins de ligne. 21 items, 63 indices ; quatre familles `review_status=published`, source `4a0e8321-9ece-42d7-bf76-8825b1e65e79`. Les lignes `exercices` ont encore `statut=draft` : ne pas remplacer la preuve de publication familiale par ce seul champ.

Exercices : `62b06150-7942-4c41-bab9-fdba0a4d852c`, `972e14a8-9fe1-4f3d-93d1-9a8280028c91`, `bcbcef25-7dcf-4e35-97dd-1fb641ab9815`, `cb06e39a-e914-4729-8ce4-893e7f8faeaf`.

Hash commun : `sha256:4fd8d5565ba8cedeb8fa0d9bbf20451dece02b4c83157f4303433398ba03f5a5`.

L'adaptateur futur lira les constantes existantes sans copie manuelle. Il conservera l'attribution historique « propriétaire » et la date de validation ; il ne fabriquera pas d'UID ni une validation des nouveaux champs absents. L'approbation des 63 indices n'est pas une validation rétroactive d'une fiche complète. Les champs absents devront rester indisponibles jusqu'à validation explicite. Aucune donnée Louise distante modifiée.

## Vérifications locales et limites

- **122 tests existants réussis, 9 fichiers** : `pedagogique.test.ts`, `lot-02a3-published-exercises.test.ts`, `louise-hints-v1.test.ts`, `accueil-navigation.test.ts`, `assistant-pedagogique-panel.test.tsx`, `avatar-assistant-contextual.test.ts`, `avatar-assistant-faq.test.ts`, `avatar-assistant-preflight-3b3.test.ts`, `lot-02a4-assistant-global-eleve.test.ts`.
- Build Vite réussi. Avertissements : données Browserslist anciennes, imports statiques/dynamiques mixtes, taille du bundle. Aucun changement de dépendance entrepris.
- `git diff --check` et contrôle de l'index SQL réussis ; fichiers SQL relus statiquement, non exécutés.
- Les 20 tests Lot 2B demandés et les trois pilotes du nouveau parcours ne sont **pas réalisés** : ils nécessitent l'implémentation interdite par le point d'arrêt. Les 122 tests ne prouvent pas la sécurité des futures RPC, leur concurrence ou l'accessibilité d'un panneau absent.

La future campagne rouge/verte couvrira les 20 cas de la demande : draft/validated/archived/obsolète ; exercice étranger et absence de rattachement ; entraînement/devoir/évaluation ; remise/libération ; réponse ou élimination révélée ; autre formateur et écriture élève ; fallback ; Louise ; zéro Gemini ; clavier. Ajouter une course de deux requêtes et un retry idempotent pour vérifier réellement la progression atomique. Pilotes locaux seulement : Louise, publié sans fiche, fixture non-Louise validée.

## Clôture et prochaine autorisation

Fonctions professeur et comportement élève : existant conservé, aucune nouvelle capacité Lot 2B disponible. Stockage retenu au stade proposition : tables dédiées privées ; **migration nécessaire : oui**.

Premier commit local : `c33d9494` (proposition SQL et rollback). Le second commit contient ce handoff ; son SHA est disponible dans `git log -2`.

Fichiers préexistants non suivis préservés et exclus des commits : archive/dossier Éclipse, MP3, `docs/fichiers oral/`, audit Studio Audio, `supabase/.temp/linked-project.json`. Aucun fichier privé ou secret ajouté.

**Gemini : 0. Mutations distantes : 0. Push : 0. PR : 0. Déploiement : 0. Migration appliquée : 0.** Les seuls accès Supabase sont des lectures de métadonnées, politiques, colonnes, état Edge/banque et publication Louise. Aucun appel fonctionnel distant de l'assistant.

Prochaine autorisation nécessaire : poursuivre localement la migration complète, les RPC et leurs tests en base isolée, puis l'intégration professeur/élève et les pilotes. Cela devra préciser l'autorisation d'appliquer cette migration en environnement local isolé ; aucune application distante, aucun déploiement et aucun push ne sont couverts.
