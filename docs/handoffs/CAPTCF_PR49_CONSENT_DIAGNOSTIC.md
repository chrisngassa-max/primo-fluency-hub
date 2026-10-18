# PR49 — diagnostic du consentement avant correctif

Date : 2026-10-02. Lecture locale uniquement pour cette mission.
HEAD local : 2a21aac131b573150b72825d46b8fb6d4957a77d ; parent 6a8444d23618cbf03933673a331a0d6879bc9985. Le seul ajout local est le rapport Phase B. Aucun changement produit préalable.

## Chaîne du blocage

Dans les deux arbres de routes (normal et sandbox), /eleve/devoirs/:devoirId est rendu sous ProtectedRoute(requiredRole=eleve), EleveLayout, puis AIConsentRequiredRoute et enfin DevoirPassation. /eleve/devoirs est également protégé par le garde de consentement.

ProtectedRoute contrôle session, rôle et statut du profil. Le blocage de consentement est distinct : useAIConsent calcule isFullyGranted avec consent_ai && consent_biometric && !revoked_at. Si cette expression est fausse, AIConsentRequiredRoute ne rend jamais DevoirPassation : il affiche AIConsentModal ou redirige vers /eleve/acces-limite lorsqu'une réponse existe déjà.

## Intention constatée

Le garde est volontairement global aux routes pédagogiques, et non spécifique aux appels IA ou vocaux. Il existe depuis le commit 0ea7a78a (30 avril 2026), avec le hook et la modale. Les commentaires de App.tsx et du garde annoncent explicitement ce périmètre.

La page Legal.tsx, sections 3 et 9, déclare que la formation entière exige IA et voix et que le retrait désactive notamment les devoirs. AIConsentSettings et AIConsentModal répètent cette règle. Ce constat porte sur la politique déclarée dans le produit ; il ne constitue pas une conclusion sur l'existence ou la validité d'une obligation légale externe.

Le couplage dépasse le routage : useAIConsent.accept() renseigne revoked_at dès que l'un des deux booléens est faux. Ainsi accepter IA seule reste interprété comme une révocation par le contrôle serveur existant.

## Capacités réellement utilisées

- Devoir écrit à correction déterministe : la remise principale utilise submit-devoir-result ; la précédente recette a déjà confirmé une remise sans consentement. Pas de nécessité technique universelle démontrée pour la voix.
- Bilan annexe : DevoirPassation appelle generate-post-devoir-bilan après la remise. Le code de cette Edge vérifie le consentement IA et revoked_at avant callAI (Gemini). Un refus est actuellement traité comme absence de bilan côté client.
- Voix/audio : DevoirPassation inclut microphone, transcription via tcf-process-audio, lecteurs CO et TTS (consignes, options, corrections). Retirer simplement le garde laisserait ces contrôles visibles sans la protection préalable globale.
- Aides : traduction, SmartText et lecteur d'intervention sont également présents ; ils doivent être considérés dans toute réduction du périmètre.
- Les tests existants trouvés sur le consentement portent notamment sur l'assistant ; aucun test ciblé AIConsentRequiredRoute/AIConsentModal/useAIConsent n'a été trouvé dans src/test.

## Décision avant modification

Application de la clause de diagnostic §6 de la mission : arrêt avant correctif face à la règle fonctionnelle globale explicitement déclarée dans le produit et sa politique de confidentialité. La nouvelle règle cible contredit cette règle historique. Le diagnostic ne doit pas être présenté comme une preuve d'obligation légale.

Une simple suppression du wrapper ne serait pas un correctif cohérent. Le périmètre proposé pour une reprise explicite est : autoriser l'exception des devoirs écrits dans la politique produit et ses textes, limiter l'exception de routage à ces devoirs, empêcher les branches IA/voix sans leur consentement, omettre le bilan IA absent, préserver Auth/RLS et les autres parcours protégés. La séparation de la collecte des consentements doit tenir compte de revoked_at ; aucune donnée existante ne doit être réinterprétée ou réécrite automatiquement.

Risques : contradiction des informations affichées, révocation partielle mal interprétée, exposition de boutons TTS/microphone et d'aides IA auparavant couverts par le garde global. Les protections serveur restent nécessaires et inchangées.

## Résultat de cette mission

Aucun code, SQL, migration, RLS, RPC, Edge, secret ou consentement modifié. Aucun test/build lancé, puisque le correctif est arrêté avant implémentation. Aucun commit, push ou fusion. Le présent diagnostic est un fichier local non commité.

Recette de reprise et de remise : NON TESTÉES dans cette mission. Aucune donnée synthétique créée, aucun reliquat à nettoyer. Aucun appel Edge/Gemini, microphone, STT ou TTS effectué par cette mission. Critères finaux PR49 non satisfaits ; aucune fusion.
