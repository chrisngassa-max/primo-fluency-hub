# CapTCF — Lot 2A.3 Phase B — Assistant exercices publiés

**Date :** 2026-09-28  
**Branche :** `captcf-lot-02a3-assistant-exercices-publies`  
**PR :** [#42](https://github.com/chrisngassa-max/primo-fluency-hub/pull/42)  
**Commits branch :** code `ab51ef9f`, docs locaux `38aa623a`  
**Base préflight :** `5838c612` (PR #41)  
**SHA main fusionné :** `1661a9f47bf9494ef05c3830a1d815c945420748`  
**Projet Supabase :** `gudcenhmzlcvhgbgklzw`  
**Rollback frontend :** `5838c612` (non utilisé)  
**Rollback Edge :** v9 sauvegardée sous `.local-security-evidence/lot-02a3-phaseb/edge-v9-backup/` (non utilisée)

## Publication Git / Vercel

| Élément | Valeur |
| --- | --- |
| PR | #42 — merge OK |
| CI | vert |
| Diff PR | limité Lot 2A.3 (11 fichiers code/tests + handoff Phase A) ; aucune migration |
| Vercel production | `READY` — `dpl_9X49Di8tCtKDavBmmqsnTf3JfakM` sur SHA `1661a9f4…` |
| Migrations | aucune |
| Autres Edge | aucune |
| Mutation d’exercice | aucune |

## Edge `captcf-assistant-qa`

| | Avant | Après |
| --- | --- | --- |
| Version | **9** | **10** |
| Statut | ACTIVE | ACTIVE |
| `verify_jwt` | true | true |
| Gemini | désactivé | désactivé |
| Outils | 5 | 5 |

Déploiement unique depuis le code Lot 2A.3 (`ab51ef9f` / merge `1661a9f4`), `--use-api`, sans `--no-verify-jwt`.  
Smoke anonyme : HTTP **401** `UNAUTHORIZED_NO_AUTH_HEADER`. Aucun `WORKER_ERROR`.

## Contrôles locaux

| Contrôle | Résultat |
| --- | --- |
| Sélection 90 tests | **90 / 90** |
| `npm.cmd run build` | PASS |
| `git diff --check` | PASS |

## Recette authentifiée (compte temporaire)

Compte : `smoke.2a3.20260928a@captcf-smoke.test` (`bc0fd094-…`).  
Exercices préexistants inchangés : Louise A1 `62b06150-…` ; non-Louise publié Laure B1 `c3d9538f-…`.

### A. Louise avec banque

| Contrôle | Résultat |
| --- | --- |
| Indice 1 | OK (texte banque validée) |
| Progression indice 2 (entraînement) | OK |
| Hash / source serveur | OK ; `factsHash` client altéré ignoré |
| Fuite réponse / correction | aucune |

### B. Exercice publié non-Louise sans banque

| Contrôle | Résultat |
| --- | --- |
| Consigne simplifiée | OK |
| Compétence / objectif | OK (compréhension orale) |
| Indice | refus explicite « Aucun indice validé n’est disponible pour cet exercice. » |
| Justification utilisée comme indice | non |
| Explication avant remise | refus |
| Explication après remise sans libération | refus |
| Explication après remise + libération | OK |
| Demande professeur (`aide_demandee`) | OK |
| Replay | conforme au contrat existant |
| Navigation `open_route` | OK |

### C. Sécurité / accès

| Contrôle | Résultat |
| --- | --- |
| Exercice non rattaché / étranger | refus |
| Devoir d’un autre exercice | refus |
| Évaluation : indice / replay / explication | refus |
| Banque complète au navigateur | non |
| Clé correcte / justification dans indices | non |
| Appels Gemini / `aiInvoked` | **0** |
| Logs `ai_processing_logs` | **0** |
| Texte libre Atelier / logs | non (événement typé seulement) |

## Nettoyage

| Action | État |
| --- | --- |
| Devoirs / résultats / tentatives / séances / groupes smoke | 0 restant |
| Événements `session_live_events` | 0 |
| Consentement IA | révoqué (`consent_ai=false`) |
| Sessions / refresh tokens | 0 |
| Compte | banni (`banned_until` futur) ; reconnexion refusée |
| Exercices / banques / contenus préexistants | préservés |

## Limites maintenues

- Indices réservés aux banques validées ; seule banque active : `louise-hints-v1`.
- Aucune nouvelle banque, aucun audio, aucun Lot 2B.
- Aucune migration, aucun secret modifié, aucune autre Edge.
- Compteurs d’indices non persistants.
- Gemini désactivé sur le chemin pédagogique.

## Preuves locales (hors dépôt)

`.local-security-evidence/lot-02a3-phaseb/` — tests, build, PR/CI, Edge v9 backup, anon smoke, smoke-report.
