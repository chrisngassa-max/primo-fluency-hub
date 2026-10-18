# PR49 — Consentements et recette UI : rapport d’arrêt du 2 octobre 2026

## État du correctif local

Branche : codex/p0-5-pr49-publication.
HEAD : 5799cf021bd869f8fb94c9bcc4674b7d1e9e87dd.
Base distante de la mission : 6a8444d23618cbf03933673a331a0d6879bc9985.
Rapport historique préservé : 2a21aac131b573150b72825d46b8fb6d4957a77d.
Commit ciblé : fix(consent): allow written homework without AI or voice consent.

Le garde global exigeait IA et voix avant de monter tout devoir. Le correctif réserve l’exception aux devoirs écrits déterministes CE/Structures, conserve un refus par défaut pour les autres formats et protège séparément les composants IA/voix. Le TTS conserve les deux consentements, faute de décision produit distincte. Sans IA, aucun bilan IA n’est déclenché par la remise. Les nouveaux choix partiels ne sont plus assimilés à une révocation globale ; une ancienne révocation globale reste respectée.

14 fichiers frontend/tests modifiés dans le commit. Aucun SQL, RLS, migration, Edge ou schéma modifié.
Tests précédemment exécutés : 12 tests consentement, 116 tests P0 verts ; build Vite réussi ; git diff --check réussi. Les tests du composant utilisent un backend simulé : ils ne prouvent pas la compatibilité PostgREST réelle. Le typecheck global demeure en échec sur des erreurs préexistantes ; ne pas le présenter comme vert.

## Recette UI réelle

Frontend local http://127.0.0.1:5186, build du commit ci-dessus.
Authentifications formateur puis élève réalisées par l’utilisateur, sans lecture ni copie des mots de passe/JWT.
Groupe et compte temporaires préparés dans l’UI. Exercice de lecture à deux questions et séance sans génération automatique préparés comme fixtures autorisées. Une tentative initiale transactionnelle exercice+devoir via MCP a été intégralement annulée par homework_student_forbidden, sans contournement. Le devoir a ensuite été attribué avec succès par le bouton Envoyer du pilote de séance au seul élève synthétique.

Ouverture de /eleve/devoirs/3d381aa3-2f8f-4263-bfbe-11201795b1bc : « Devoir indisponible. »
Les logs API sur 2026-10-02T12:40:00Z–12:51:30Z montrent une réponse HTTP 300 sur /rest/v1/devoirs.
La lecture ciblée du catalogue confirme deux clés étrangères devoirs → exercices :
- devoirs_exercice_id_fkey (exercice_id → id) ;
- p0_homework_executable_fk (exercice_id,p0_requires_executable → id,p0_homework_executable).
WrittenHomeworkRoute et DevoirPassation utilisent une jointure exercice:exercices(...) non qualifiée. L’ambiguïté de relation explique très probablement HTTP 300 ; le corps exact PGRST de la réponse n’a pas été capturé par l’outil navigateur.

Correction proposée, NON effectuée : expliciter la relation !devoirs_exercice_id_fkey dans les lectures concernées, inventorier les autres jointures devoirs/exercices et ajouter une reproduction couvrant les deux contraintes réelles. Aucun besoin établi de modifier SQL/RLS/Edge.

Autre limite de recette : à la reprise, ai_processing_consents contenait consent_ai=true, consent_biometric=true, revoked_at=null, source=modal (14:49:38 heure locale). Aucun consentement n’a été créé ou activé par l’agent. Le cas « aucun consentement » n’est donc pas validé par cette session réelle. Les consentements du compte temporaire ont seulement été supprimés avec ce compte au nettoyage.

Rechargement avec réponses : NON TESTÉ, devoir inaccessible avant toute saisie.
Remise UI : NON TESTÉE, aucun clic de remise.
submit-devoir-result : aucun appel de recette.
Tentatives, résultats, bilans, logs IA et notifications du compte : 0 avant nettoyage.
Les logs API de la fenêtre observée ne montrent aucun appel Edge de remise ou de bilan. Aucun appel Gemini volontaire, microphone, voix, STT ou TTS.
Les critères UI de PR49 restent NON satisfaits. Arrêt avant correctif de cette nouvelle anomalie, conformément à la mission.

## Nettoyage vérifié

Identifiants temporaires supprimés :
- élève : ee36e99e-1f56-47dd-8860-6d620ab32fa6 ;
- groupe : 49db90cb-f5ef-492d-b6b5-330bca0f1fd2 ;
- membre : 628ce487-8e80-428e-8d03-132ff0e3488c ;
- séance : fa247eff-a494-4eff-b7b5-297028326f1e ;
- exercice : 7c288d67-e609-4f75-a8b3-f36013214309 ;
- lien séance/exercice : 8a3b9851-b1d6-41ef-a64a-56779c0ce200 ;
- devoir : 3d381aa3-2f8f-4263-bfbe-11201795b1bc.

Déconnexion UI demandée, refresh_tokens et auth.sessions supprimés avant suppression auth.users. Contrôle de toutes les 346 colonnes UUID des tables public : aucune référence restante aux sept identifiants. Auth users/sessions/refresh_tokens : aucune référence restante.

Comparaison métier avant → après nettoyage :
| Table | Nombre inchangé | Empreinte inchangée |
|---|---:|---|
| exercices | 815 | 46ede716a95c3865a55c8c7886cf447e |
| devoirs | 1856 | 1c4b1740ccf6ae3251d4c2be5cce7cfe |
| exercise_assignments | 1799 | 77840e66744280bad7027316ef7f503c |
| resultats | 1117 | ccba160478930b8fbc357daa0127aa6c |

Aucune modification de données réelles identifiée. Les mutations distantes ont porté exclusivement sur les fixtures autorisées et leur nettoyage ; il serait incorrect de déclarer « aucune mutation Supabase » pour cette recette.

## Publication et preuves

Aucun push, aucune fusion, aucune migration appliquée ou réappliquée, aucun déploiement, aucune modification d’Edge ou de secret. Aucun nouveau commit lors de cette recette ; le présent rapport est local non commité. Fichiers non suivis préexistants préservés.
La PR était ouverte/non fusionnée au dernier contrôle antérieur ; aucune nouvelle vérification GitHub réussie dans cette passe (gh absent du PATH). Ne pas présenter son statut actuel comme revérifié.
Preuves locales ignorées : .local-security-evidence/pr49-consent-ui-20261002/, notamment homework-unavailable.png et progress.md.

## Reprise autorisée — correctif des jointures

Le propriétaire a autorisé le correctif frontend et une nouvelle recette après ce rapport d’arrêt.
Commit local séparé, sans amend : a0b5ad57 (fix(homework): disambiguate exercise joins after P0 constraint).
19 jointures dans 15 fichiers frontend explicitent désormais exercices!devoirs_exercice_id_fkey ; champs sélectionnés et filtres inchangés. Les lectures du contexte assistant ne changent que cette relation, sans modification de fonctionnalité Assistant/Carnet. Les jointures issues de resultats ou session_exercices ne sont pas modifiées.
Le backend simulé du test de composant rejette désormais les jointures ambiguës comme PostgREST PGRST201/HTTP 300 : 9 tests rouges réels avant correction, puis 12 verts. Suite ciblée complète : 128 tests verts. Build Vite et git diff --check réussis. Aucun SQL/RLS/Edge modifié.
Référence de syntaxe : https://supabase.com/docs/guides/database/joins-and-nesting (relation!foreign_key).
Les preuves locales sont joins-red.txt, joins-green.txt, joins-all-green.txt et joins-build.txt dans .local-security-evidence/pr49-consent-ui-20261002/.
Preview locale reconstruite ; connexion formateur présentée pour reprendre la recette après nettoyage de la précédente session. Aucun nouvel objet synthétique créé pendant ce correctif. Recette réelle encore à exécuter : ne pas présenter les 128 tests simulés comme une validation UI distante.
Aucun push, fusion ou déploiement. Rapport local non commité.
