# Lot 2B — Phase A2 : fiches d’aide pédagogiques

30 septembre 2026. **Implémentation locale terminée et testée ; aucune activation distante.**

Branche : `captcf-lot-02b-assistant-help-packs`.
Base confirmée par fetch : `origin/main = 67c48e3e70872f895b926048067832bd767ce273`.
HEAD initial : `e832fa90cbdadce85b19a617243429a386dc04c6`, précédé de `c33d9494`, sans autre divergence. Propositions SQL, rollback et handoff Phase A relus ; cartographie conservée.

L’autorisation A2 lève uniquement le STOP local de Phase A. Le projet `gudcenhmzlcvhgbgklzw` n’a reçu aucune mutation ni requête de recette pendant A2.

## Commits et livrables

1. `e2365dec` : migration, RPC SQL, tests SQL et rollback.
2. `bc0eeff0` : intégration Edge/UI, adaptateur Louise et tests applicatifs.
3. Commit de documentation contenant ce handoff ; SHA consultable avec `git log -1`.

Les RPC SQL sont dans le premier commit avec la migration afin de conserver son atomicité.

- [Migration exécutable](../../supabase/migrations/20260930190810_assistant_help_v1_private_storage.sql).
- [Rollback](../../supabase/secours/20260930190810_assistant_help_v1_rollback.sql).
- [Runner PostgreSQL](../../supabase/tests/test_assistant_help_local.py).
- [Contrat et validations](../../supabase/functions/_shared/assistant-help/contract.ts).
- [Distribution Edge](../../supabase/functions/_shared/assistant-help/deliver.ts).
- [Éditeur professeur](../../src/components/formateur/AssistantHelpEditor.tsx).
- [Pilote navigateur](../../supabase/tests/test-assistant-help-browser.mjs).

Les deux fichiers sous docs/proposals restent des propositions historiques bloquées à l’exécution. La migration ci-dessus les remplace. CLI officielle 2.118.0 : version et aide vérifiées, fichier créé avec `supabase migration new assistant_help_v1_private_storage`.

## Stockage, contrat et droits

Schéma dédié `assistant_private` :

- `assistant_help_packs` : révisions, statut, source/hash facultatifs, empreinte serveur, body et audit.
- `assistant_help_progress` : élève, exercice, révision, activité canonique, item, niveau consommé et reçus minimaux. Aucun texte de conversation ni copie des réponses.

Aucun accès direct aux tables pour anon, authenticated ou service_role. RLS activée et forcée ; schéma sans USAGE client et tables sans grants client. La fiche complète est retournée uniquement par la RPC de relecture au formateur propriétaire.

Le contrat assistant-help-v1 contient objectif élève, consigne simplifiée, règles audio et items avec trois indices ordonnés, erreurs fréquentes, explication après remise et éléments interdits. SQL refuse les champs inconnus, longueurs excessives, mauvaise couverture des items et niveaux absents/dupliqués. TypeScript donne les erreurs près des champs ; SQL demeure autoritaire. Identités, dates, révision, source/hash et empreinte ne sont jamais acceptés comme preuves du navigateur.

L’empreinte SHA-256 porte sur un JSONB canonique PostgreSQL : titre, consigne, compétence, format, niveau, contenu complet, règles audio, verrou transcription, outils d’aide et guide d’animation. Les champs d’audit sont exclus. Source/famille et items scellés sont aussi contrôlés. Aucune version calculée par le client.

Une révision validée est immuable, sauf archivage conservant son contenu et son audit. Une nouvelle édition crée un brouillon. Validation explicite uniquement ; archivage de l’ancienne révision et activation de la nouvelle atomiques, avec index unique sur la fiche validée active.

## RPC exposées

Cinq fonctions publiques, search_path fixe pg_catalog, objets qualifiés, auth.uid obligatoire. EXECUTE révoqué à PUBLIC, anon et service_role ; authenticated uniquement. SECURITY DEFINER est nécessaire pour accéder aux tables privées sans ouvrir leurs grants. Les helpers internes n’ont aucun droit d’exécution client.

| RPC | Entrées client | Autorisation |
| --- | --- | --- |
| assistant_help_save_draft | exercice, body, révision précédente facultative | rôle formateur et propriété exercices.formateur_id |
| assistant_help_validate | exercice et révision | même propriétaire ; brouillon courant ; remplacement atomique |
| assistant_help_archive | exercice et révision | même propriétaire ; contenu conservé |
| assistant_help_read | exercice | même propriétaire ; historique, obsolescence, items et règles audio |
| assistant_help_deliver | exercice, devoir OU séance, index item, action et request_id | rôle élève, rattachement réel et contrôles pédagogiques |

Aucun user_metadata pour les droits. Aucun user_id, rôle, niveau d’indice, mode, preuve de remise, facts_hash ou version de contenu fourni comme autorité par le client.

## Distribution et concurrence

Le contexte est recalculé en transaction : devoir/exercice/élève ; appartenance au groupe ; exercice envoyé ou lien de parcours visible ; niveau individuel/groupe pour un lien commun. Une épreuve active impose l’évaluation. Publication générique : statut published ; pour une famille source, famille publiée et références scellées. Le statut draft historique des exercices Louise ne remplace pas leur preuve de publication familiale.

La progression est liée au devoir ou à la séance, à la révision et à l’item. Le mode n’est pas dans la clé. Créer une nouvelle tentative côté élève ne remet pas le budget de séance à zéro. Un verrou transactionnel par élève protège les request_id entre opérations ; la ligne de progression est également verrouillée.

Deux connexions avec des request_id distincts reçoivent les niveaux suivants distincts. Deux retries du même identifiant restituent le même résultat sans double consommation. Le transport navigateur conserve cet identifiant pour son retry réseau. Une réutilisation pour une autre opération est refusée.

Les reçus ne stockent que sélecteurs, décision, niveau et identifiant ; le texte vient de la révision immuable. Les droits courants sont revérifiés avant replay : une archive, une version obsolète ou l’évaluation peuvent donc refuser un ancien reçu. Plafond défensif de 1 000 reçus par ligne, sans purge silencieuse.

Exercice, source, famille et rattachements sont verrouillés pendant les vérifications. Un verrou SHARE court sur test_sessions empêche une insertion d’épreuve active entre ce contrôle et la projection ; mesurer sa contention avant un élargissement de charge.

| Mode | Indices | Explication |
| --- | --- | --- |
| Entraînement | 1 puis 2 puis 3 | après remise et libération |
| Devoir | 1 seulement | après remise et libération |
| Évaluation | aucun | aucune ; technique/navigation seulement |

Le contrôle existant de libération en séance est conservé. L’assistant ne déclenche pas l’audio et n’accorde aucune écoute supplémentaire.

Projection élève : uniquement texte autorisé, décision et reçu minimal ; aucun body, choix scellé, liste d’interdits ou autre item. Sans fiche validée utilisable :
« Cette aide pédagogique n’a pas encore été validée par votre professeur. »

## Interfaces et Louise

Dans Exercices, ouvrir le test/relecture (« Tester »). Le dialogue existant affiche « Aide de l’assistant » uniquement quand son parent professeur l’active. La sécurité des RPC reste indépendante de cette visibilité.

Fonctions : statut/historique, objectif, consigne, trois indices par item, erreurs fréquentes, explication, interdits, règles audio, sauvegarde, validation distincte, nouvelle révision et archivage avec confirmation. Une nouvelle révision est préparée localement, puis créée en base par Enregistrer. Les fiches validées restent en lecture seule ; nouveaux items à compléter avant sauvegarde.

Labels visibles, erreurs liées aux champs, focus sur le premier champ invalide, états chargement/sauvegarde, boutons ≥44 px et focus visible. Prévisualisation locale des modes, remise et libération sans distribution ni création d’activité réelle.

AvatarAssistantPanel ajoute Objectif/Erreurs fréquentes. Dans captcf-assistant-qa, les questions pédagogiques passent d’abord par la RPC. Une erreur RPC ou migration absente ne retombe jamais sur l’ancien distributeur acceptant un niveau client. Navigation, signalement et lecteur conservent leurs chemins existants.

L’adaptateur lit directement les constantes Louise : **21 items, 63 indices**, aucun texte recopié manuellement. Attribution « propriétaire » et date historique préservées avec une portée hints_only. SQL alloue seulement l’ordinal legacy pour les quatre exercices/source/hash connus et encore scellés ; l’Edge vérifie et projette le texte existant.

Aucune validation fictive des champs Louise absents : objectif, consigne simplifiée et explication restent indisponibles jusqu’à validation explicite. Une fiche rédigée sur cet exercice désactive le fallback historique implicite. Aucune donnée Louise ou Éclipse distante modifiée. Dernier état distant relevé en Phase A : captcf-assistant-qa v11 ACTIVE/JWT true ; pas de requalification distante en A2.

## TDD et résultats

Tranches rouges puis vertes observées : sauvegarde professeur (RPC absente), distribution (RPC absente), rollback (fichier absent), contrat/adaptateur, frontière Edge, puis panneau professeur. Cas complémentaires ajoutés au fil des tranches.

**PostgreSQL local : PASS.** Conteneur temporaire PostgreSQL 17, Docker desktop-linux vérifié via endpoint local npipe, réseau runtime désactivé, aucun port publié, aucun dossier hôte monté, stockage temporaire. Conteneur supprimé après chaque campagne.

| Exigences SQL de la mission | Couverture locale |
| --- | --- |
| 1–4 | anon/UID absent refusés ; élève et tiers refusés sur les RPC professeur ; propriétaire autorisé |
| 5–10 | draft, archived, stale, exercice étranger et absence de rattachement refusés ; validated servi |
| 11–13 | entraînement 1→2→3 ; devoir 1 ; évaluation 0 ; mode changé sans nouveau budget |
| 14–16 | explication refusée avant remise/sans libération ; projection après autorisation |
| 17–19 | retry identique ; request_id détourné refusé ; deux connexions et retry concurrent |
| 20 | remplacement atomique ; validation obsolète échouée laissant l’ancienne fiche active |
| 21 | accès direct au body refusé ; projection sans body |
| 22 | rollback refuse les tables non vides ; rollback vide sans CASCADE préservant les exercices |

Compléments : grants/search_path, immuabilité, JSON strict, anti-fuite pré-remise, ancien QCM options/bonne_reponse, séances/niveaux, changement de tentative, publication Louise synthétique, source/hash/item modifiés refusés.

**Applicatif : 145 tests réussis, 12 fichiers.** Contrat, adaptateur, frontière RPC/Edge, panneau professeur, panneau élève, suites existantes assistant/Louise/accueil/Lot 2A4.

**Navigateur local : PASS.** Chrome headless, données fictives, vrai client remplacé par une fixture, envDir désactivé, requêtes externes bloquées. Clavier, sauvegarde distincte de validation, 390 px sans débordement, boutons ≥44 px, modes et libération. Capture relue visuellement.

**Build Vite : PASS.** Avertissements Browserslist, imports mixtes et chunks volumineux. TypeScript ciblé nouveaux modules : PASS. TypeScript global non vert, diagnostics hors du lot (SessionPlaylistPanel, SourceDifferentiationFamilyActions, TTSAudioPlayer, modules MCP, etc.) ; ce contrôle global n’est pas présenté comme réussi.

**git diff --check : PASS.**

Preuves locales ignorées par Git :
- .local-security-evidence/captcf-help-test-c5f4593849b1/resultat.txt
- .local-security-evidence/assistant-help-ui/mobile.png
- .local-security-evidence/assistant-help-tsconfig.json

Reproduction :
- `python -X utf8 supabase/tests/test_assistant_help_local.py` (Docker Desktop).
- `node supabase/tests/test-assistant-help-browser.mjs` (Chrome local).
- Vitest : assistant-help, assistant-pedagogique, accueil-navigation, tests src assistant/help/panneaux/accueil ciblés.
- `npm run build` et `git diff --check`.

Trois pilotes : Louise (banque + ordinal SQL synthétique + projection Edge), publié sans fiche (fallback exact), non-Louise validé (trois modes et explication conditionnée).

## Limites et périmètre préservé

Le schéma PostgreSQL de test est ciblé, sans replay complet du projet Supabase. Rôles, transactions et verrous réels ; claims JWT simulés. Le navigateur utilise une API fictive. Ce n’est pas une recette HTTP/JWT Supabase bout en bout. Compatibilité complète du schéma distant, CI, preview et recette HTTP restent à vérifier avant activation.

L’anti-fuite est déterministe et lexical, complété par la validation humaine. Il ne prouve pas l’absence de toute paraphrase sémantique révélatrice. Aucune IA pour lever un refus.

Le rollback refuse toute perte après usage. Une récupération après mise en service nécessitera sauvegarde et décision explicite, sans suppression automatique.

Archives/MP3 Éclipse, docs/fichiers oral/, audit Studio, supabase/.temp/linked-project.json et preuves préexistantes préservés et exclus des commits. La CLI avait rafraîchi le cache suivi supabase/.temp/cli-latest ; seul ce changement a été remis à sa valeur initiale. Aucun fichier privé, MP3, .env, secret ou élément .temp ajouté.

**Gemini : 0. Mutations distantes : 0. Push : 0. PR : 0. Déploiement : 0. Migration distante : 0. Exercice réel modifié : 0.** Aucune nouvelle Edge ni interface IA active.

## Autorisation suivante

Demande immédiate proposée : autoriser uniquement le push de cette branche et l’ouverture d’une PR vers main, puis vérifier diff, CI et preview Vercel. **Aucune fusion ou mutation Supabase implicite.**

Après revue, une autorisation distincte devra nommer le commit exact et :
1. le projet unique gudcenhmzlcvhgbgklzw ;
2. la seule migration 20260930190810, après sauvegarde, comparaison du schéma et dry-run excluant toute autre migration ;
3. la seule Edge captcf-assistant-qa, JWT requis ;
4. une recette sur données temporaires explicitement autorisées, puis éventuelle fusion/frontend Vercel si tous les contrôles passent.

Aucune correction, confirmation, génération ou publication Éclipse/Louise, aucun Gemini et aucune modification de secret ne découlent de cette proposition.

Références consultées : [fonctions Supabase](https://supabase.com/docs/guides/database/functions), [changelog PostgreSQL septembre 2026](https://supabase.com/changelog/postgres-15-19-17-11-breaking-changes). SHA-256 natif PostgreSQL utilisé, sans chiffrement pgcrypto legacy.
