# CapTCF — Audit ciblé du Studio audio existant (avant développement)

**Date :** 2026-09-28  
**Nature :** diagnostic lecture seule — aucun code modifié, aucun commit, aucun déploiement, aucune mutation  
**Dépôt :** `D:\SITES\CAPTCF`  
**Branche audit :** `captcf-lot-02a4-assistant-global-eleve` @ `5f7d1bbb` (ahead 1 docs locaux)  
**origin/main :** `0f6eaed82bfe5bd529d4692a2504f22fd3774d57`  
**Projet Supabase (lecture) :** `gudcenhmzlcvhgbgklzw`

## Verdict principal

**B — Canevas présent mais plusieurs étapes ne sont pas reliées**

Il n’existe pas de route/product « Studio audio » unifié. Le canevas technique (import → hash → STT → analyse → génération A1–B2 → revue → publication → audio élève) existe largement sous **Sources pédagogiques** + Edges. En revanche : pas de parcours guidé 8 étapes, pas de scellement de faits autonome avant génération, rattachement séance des exercices publiés **hors** de cet écran, STT provisoire (Gemini), et le pilote Louise a exigé des interventions techniques (RPC / agents).

**Pourcentage approximatif réalisé :** ~70 % mécanismes / ~55 % parcours formateur sans commandes techniques.

## Git (préflight)

| Champ | Valeur |
| --- | --- |
| Racine | `D:\SITES\CAPTCF` |
| Branche | `captcf-lot-02a4-assistant-global-eleve` |
| HEAD | `5f7d1bbb…` |
| origin/main | `0f6eaed8…` |
| Non suivis préservés | `docs/fichiers oral/`, `supabase/.temp/linked-project.json` |
| Actions destructives | aucune |

## Routes formateur concernées

| Route | Page/composant | Menu | Fonction réelle | État |
| --- | --- | --- | --- | --- |
| `/formateur/sources-pedagogiques` | `PedagogicalSourcesPage` + actions source | Oui — « Sources pedagogiques » (`FormateurSidebar`) | Hub import / transcription / analyse / familles différenciées | **Présent et utilisable** (dispersé, non wizard) |
| `/formateur/parcours/:sessionCode/documents` | `SessionDocumentsPage` → `SessionPedagogicalSourcesTab` | Via parcours/séance | Lier une **source** à une séance (contexte), pas les exercices publiés | **Présent** |
| `/formateur/seances/:id/pilote` | `SessionPilot` | Séances | Ajouter des exercices (banque / génération) à `session_exercices` | **Présent**, non branché depuis le hub sources |
| `/formateur/exercices` | `ExercicesPage` | Bibliothèque | Banque d’exercices (dont publiés) | **Présent** |
| `/formateur/ressources` | `RessourcesPage` | Ressources | Autre bibliothèque ; **pas** le pipeline CO différencié | Adjacent, ne pas confondre |
| *(aucune)* | « Studio CO / Studio audio » | — | — | **Absent** comme marque/route |

**Accessible depuis l’interface formateur :** oui, via Sources pédagogiques.  
**Sélection MP3 :** oui (`input type=file`, accept inclut `.mp3`) — **pas** de drag-and-drop.  
**Parcours guidé :** non — actions par boutons sur une fiche source.  
**Reprise :** partielle (source/familles restent en base avec statuts).  
**PowerShell/Supabase nécessaires pour finir :** non pour le happy path UI ; **oui** historiquement pour Louise (revue RPC simulée, orchestration agents).

## Matrice des huit étapes

| Étape | Interface | Backend | Bout en bout | Vérifié | Manque exact |
| --- | --- | --- | --- | --- | --- |
| 1. Choisir/importer MP3 | Oui — dialog import | Storage `pedagogical-sources` + insert `pedagogical_sources` + Edge `hash-pedagogical-source` | Oui (JWT formateur) | code + handoff 5A + donnée Louise | Pas de DnD ; pas d’étape « Studio » dédiée |
| 2. Métadonnées et droits | Oui — formulaire import | colonnes `rights_status`, `license_note`, domaines, niveaux | Oui | code | Pas de workflow droits séparé après import |
| 3. Transcription | Oui — `SourceTranscriptionActions` | Edge `transcribe-pedagogical-source` (Gemini provisoire) | Oui si clé Gemini | code + tests + handoff | Timestamps souvent non vérifiés ; pas de seed 100 % manuel sans Edge |
| 4. Extraction / scellement faits | **Partielle** — faits visibles **après** génération | extraction dans `generate-differentiation-family` + `facts_hash` | Partiel | code + donnée Louise (`sha256:4fd8d556…` commun sur familles publiées) | **Pas d’écran dédié** « revoir/sceller faits » avant génération |
| 5. Choix A1–B2 + génération | Oui — checkboxes niveaux + génération | Edge `generate-differentiation-family` | Oui | code + tests multilevel | Génération payante (Gemini) ; erreurs parfois techniques |
| 6. Relecture variantes | Oui — onglets famille, items, feedback | table `differentiation_families` + feedback | Oui | code | Édition item-by-item limitée (feedback / validate / reject, pas éditeur riche) |
| 7. Validation / publication | Oui — Valider puis Publier | Edge `publish-differentiation-family` → exercice + `contenu.audio` | Oui | code + donnée Louise (4 niveaux `review_status=published`) | Exercices Louise : `exercices.statut=draft` alors que famille `published` (double statut à clarifier UX) |
| 8. Rattachement séance | **Partiel / séparé** — lien **source** dans documents séance ; exercices via SessionPilot / devoirs | `session_pedagogical_sources`, `session_exercices`, devoirs | Non unifié depuis le hub | code + SQL (0 `session_exercices` actifs sur IDs Louise au moment de l’audit) | **Pas de « Publier vers ma séance »** depuis Sources pédagogiques |

## Backend / Supabase (lecture)

**Tables clés :** `pedagogical_sources`, transcriptions/segments (via libs), chunks analyse, `differentiation_families`, `differentiation_family_feedback`, `exercices`, `session_pedagogical_sources`, `session_exercices`.

**Bucket :** `pedagogical-sources`.

**Edges du canevas CO :**  
`hash-pedagogical-source`, `transcribe-pedagogical-source`, `analyze-pedagogical-source`, `generate-differentiation-family`, `publish-differentiation-family`, `resolve-exercise-audio` (+ `transcribe-audio` / `tcf-process-audio` adjacents, hors hub).

**JWT formateur :** les Edges de génération utilisent `auth.getUser()` + garde `STAFF_ROLE_REQUIRED` / ownership (`pedagogical-source-guards`). Le parcours **n’exige pas** service_role dans l’UI normale. Louise a toutefois utilisé RPC/service pour une revue « simulée » (handoff 5A).

## Pilote Louise (preuve)

| Élément | État distant (lecture) |
| --- | --- |
| Source | `4a0e8321-…` audio, `analyzed` / `utilisable`, hash `b880b3c7…` |
| Familles A1/A2/B1/B2 | `published` (plus un brouillon B1 failed résiduel) |
| `facts_hash` | préfixe commun `sha256:4fd8d5565ba8c…` sur familles publiées |
| Exercices publiés (famille) | 4 IDs ; `contenu.audio.source_id` = Louise ; `exercices.statut=draft` |
| Indices validés | banque `louise-hints-v1` (Lots 2A.2+) |
| `session_exercices` | **0** lien actif sur ces 4 IDs au moment de l’audit |

| Opération Louise | Réalisable dans l’interface | Réalisée manuellement / techniquement |
| --- | --- | --- |
| Import + hash | Oui | Aussi via agents Lot 5A |
| Transcription | Oui (si Gemini) | Oui |
| Revue transcription | Oui (UI) | **RPC simulée** documentée 5A |
| Analyse | Oui | Oui |
| Génération A1–B2 | Oui | Orchestration + retries agents |
| Validation / publish | Oui | Oui |
| Devoir / smoke élève | Oui (écrans devoir/séance) | Smoke agents |
| Indices Louise | — | Validation propriétaire + deploy Edge assistant |

## Tests existants (inventaire, non rejoués en masse)

Couvrent réellement : hash / intégrité source ; transcription ; guards readiness ; génération / validation familles multilevel ; idempotence ; publish mastery B2 ; audio durée / resolve / CoAudioPlayer ; orchestration client multilevel.

**Peu ou pas de tests E2E UI** du parcours formateur complet (import→séance).

## Doublons à ne pas recréer

- Edges `hash|transcribe|analyze|generate|publish-differentiation-*` + `resolve-exercise-audio`
- Tables `pedagogical_sources` / `differentiation_families`
- UI `PedagogicalSourcesPage` + 3 composants d’actions
- Contrats référentiel CO / `facts_hash` / `contenu.audio`
- Banque Louise / assistant pédagogique

## Plus petit lot recommandé

**« Coquille Studio CO guidée »** (frontend surtout) :

1. Wizard 8 étapes branché sur les actions/Edges **existantes**.  
2. Étape faits explicite (afficher / confirmer `facts_hash` avant multi-génération, sans nouvelle extraction si déjà figée).  
3. Action « Ajouter les variantes publiées à une séance » → `session_exercices` (réutiliser SessionPilot patterns).  
4. Barre de statut / reprise brouillon.

| Besoin | Réponse |
| --- | --- |
| Migration | **Non** (sauf clarification volontaire `exercices.statut` vs `review_status` famille — hors minimal) |
| Nouvelle Edge | **Non** |
| Réutiliser Edges existantes | **Oui**, entièrement |

## Fichiers à modifier (lot futur, non fait ici)

- `src/pages/formateur/PedagogicalSourcesPage.tsx` (ou nouvelle page Studio réutilisant les composants)
- `src/components/pedagogical-sources/*` (orchestration étapes)
- éventuellement `src/pages/formateur/SessionPilot.tsx` / petit helper lien séance
- `src/components/FormateurSidebar.tsx` (entrée « Studio CO » → même hub)
- handoff + tests UI ciblés

**Ne pas toucher :** Edges différenciation, migrations audio, banque Louise, Storage schema.
