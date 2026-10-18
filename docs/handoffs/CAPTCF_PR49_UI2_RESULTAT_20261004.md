# PR49 — Recette UI2 terminée le 4 octobre 2026

## Résultat

L’ouverture du devoir, la conservation de la réponse après vrai rechargement et la remise déterministe ont réussi sans consentement IA ni voix. Des anomalies de suivi serveur subsistent : ne pas déclarer tous les critères techniques satisfaits et ne pas fusionner automatiquement.

Branche codex/p0-5-pr49-publication ; HEAD a0b5ad5790437692956fd799c76de2ae2e27314e. Correctifs locaux précédents : 5799cf02 (consentements) et a0b5ad57 (19 jointures qualifiées dans 15 fichiers frontend). Validation acquise : 9 tests rouges sur jointures avant correctif, puis 128 tests verts ; build Vite et diff --check réussis. Aucun nouveau correctif pendant cette recette.

## Identité et consentement

Le propriétaire a explicitement confirmé le compte et autorisé la consultation de son profil après le refus initial du contrôle automatique. Profil affiché : E2E_PR49 Recette_UI2_20261002, élève c250c999-e032-405e-b354-2018756031c8. Aucun secret lu, copié ou stocké durant cette reprise. Aucun enregistrement ai_processing_consents pour cet élève avant et après remise. Aucune case IA/voix acceptée par l’agent.

## Avant → après rechargement

Devoir 36a820ac-2b36-4be0-bcaa-29a0693fa312 ; exercice c922860d-b9b3-4310-a5cb-89ba7ed773f0 ; séance ac8503bc-0336-4b11-89f0-1b34d8e7ab9f.
Avant : première réponse Mardi cochée ; seconde question vide ; bouton Soumettre mes réponses disponible. Deux questions sur la même page, aucune pagination ni progression chiffrée visible.
Vrai reload navigateur exécuté. Après : même URL, même titre, Mardi toujours coché, seconde question toujours vide ; poursuite possible sans nouvelle tentative. Conservation du brouillon UI : PASS.
Tentative unique b177251f-30cf-421e-bb8c-41fa3991bde1 avant/après. Cependant answers={} et item_results.answered=0 dans exercise_attempts malgré la sélection UI : anomalie du suivi live, sans perte du brouillon local. Aucun correctif non autorisé.

## Remise

Après reprise, Midi coché pour la seconde question. Un seul déclenchement du bouton normal Soumettre mes réponses. Aucun appel manuel d’Edge, aucun retry demandé. submit-devoir-result contrôlée ACTIVE v19 et verify_jwt=true avant soumission.
Résultat UI visible : deux réussites. Résultat métier unique d1aa6056-18be-4441-ac63-ea50b64b217d ; score 100.00 ; eleve_id et devoir_id exacts ; devoir fait. Remise et rattachement : PASS ; doublon résultat : NON.
Les logs disponibles ne contiennent pas la trace HTTP function_edge_logs permettant de certifier le nombre exact de POST ou le statut HTTP. Deux événements Boot puis deux Shutdown de submit-devoir-result sont observés ; ce nombre de démarrages ne vaut pas nombre d’appels métier. Un seul résultat et une seule action UI prouvés. Aucun WORKER_ERROR observé dans la fenêtre 05:39–05:45 UTC.

## IA et suivi — réserves

Aucun bilan_post_devoirs ni notification pour l’élève. Le seul ai_processing_log est classifyAndEmitErrors / blocked_no_consent, provider et model nuls. Aucun appel Gemini observé ; aucun appel volontaire ; aucun microphone, STT/TTS ou capture audio. Les logs disponibles ne montrent pas de generate-post-devoir-bilan.
Après remise, exercise_attempts demeure in_progress avec score_normalized et completed_at nuls : anomalie de finalisation du suivi malgré devoir fait et résultat à 100 %. Ne pas assimiler cela à un doublon ou une perte du résultat principal.
Le nettoyage a identifié une entrée homework_generation_queue pending, b5d1a061-d521-4561-acb2-37d9f5503f1b, liée à l’élève et à la séance synthétiques. Elle a été supprimée avant exécution. Origine et garde de consentement à examiner séparément ; aucun worker déclenché volontairement.

## Nettoyage

Déconnexion UI réussie. Révocation/suppression des refresh_tokens et sessions avant suppression des comptes.
Le propriétaire a explicitement autorisé le 4 octobre la suppression des deux comptes ff dd : 338a3a2d-0ac8-49d8-92d9-f6613ff29c9e et bba5d207-6f16-4bef-ba1a-dc1fbf3167e7.
Les trois comptes, profils, rôles et appartenances, le groupe f8383f86-6e6a-4c29-b25e-562f4fc788c3, séance, exercice, lien de séance, devoir, résultat, tentative, événements et logs synthétiques ont été supprimés. La file pending a été supprimée séparément. Vérification globale des colonnes UUID public : aucune référence restante ; auth.users/sessions/refresh_tokens contrôlés vides pour ces comptes.

Empreintes métier exactement revenues au baseline du 2 octobre :
| Table | Nombre | Empreinte |
|---|---:|---|
| exercices | 815 | 46ede716a95c3865a55c8c7886cf447e |
| devoirs | 1856 | 1c4b1740ccf6ae3251d4c2be5cce7cfe |
| exercise_assignments | 1799 | 77840e66744280bad7027316ef7f503c |
| resultats | 1117 | ccba160478930b8fbc357daa0127aa6c |

Les mutations Supabase ont exclusivement concerné les fixtures autorisées, leur parcours normal et leur nettoyage. Aucune migration, modification SQL/RLS/Edge, secret, push, fusion ou déploiement. État distant actuel de PR49 non revérifié dans cette passe ; aucune opération de fusion effectuée. Rapport local non commité.

Preuves : .local-security-evidence/pr49-consent-ui-20261002/ui2-before-reload.png, ui2-after-reload.png, ui2-result.png ; détails des fixtures dans ui2-progress.md. Fichiers privés/préexistants non suivis préservés.
