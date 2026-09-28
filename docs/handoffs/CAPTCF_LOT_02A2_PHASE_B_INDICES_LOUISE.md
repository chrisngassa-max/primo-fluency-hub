# CapTCF — Lot 2A.2 Phase B — Publication indices Louise

**Date :** 2026-09-28  
**Branche de travail :** `captcf-lot-02a2-indices-louise`  
**Banque :** `louise-hints-v1`  
**Projet Supabase :** `gudcenhmzlcvhgbgklzw`  
**Rollback :** non utilisé

## Publication Git

| Élément | Valeur |
| --- | --- |
| PR | [#41](https://github.com/chrisngassa-max/primo-fluency-hub/pull/41) |
| Merge | `feat(assistant): publish validated Louise pedagogical hint bank` |
| SHA `main` | `5838c612d77aa213069c51508ebec9dc2bd92581` |
| Base production avant | `5cb8ed7e348d37bcf75bb1abbff5f17af716f098` |
| Vercel Production | READY — `dpl_8oCrAzQS4cTxe6SXASRUfSecxbhm` — commit `5838c612` |
| URL déploiement | https://primo-fluency-99ey40qlh-meme3.vercel.app |

Périmètre PR limité à la banque d’indices, validateur/délivrance, branchement assistant pédagogique, tests et handoffs. Aucune migration, aucune mutation des exercices Louise, aucune autre Edge.

## Edge `captcf-assistant-qa`

| Moment | Version | `verify_jwt` | Statut |
| --- | ---: | --- | --- |
| Avant | **v8** | `true` | ACTIVE (sauvegarde locale `.local-security-evidence/lot-02a2-louise/edge-v8-backup/`) |
| Après | **v9** | `true` | ACTIVE |

- Déploiement : uniquement `captcf-assistant-qa` depuis le HEAD autorisé (banque `louise-hints-v1` incluse).
- Smoke anonyme (apikey seule, sans Bearer) : HTTP **401** `UNAUTHORIZED_NO_AUTH_HEADER`.
- Gemini : désactivé ; recette `aiInvoked=false` / `realAiBlocked=true` sur tous les appels ; **0** ligne `ai_processing_logs` pour les comptes smoke ; aucun appel modèle.

## Tests avant publication

| Contrôle | Résultat |
| --- | --- |
| Sélection ciblée | **72 / 72** |
| `npm.cmd run build` | PASS |
| `git diff --check` | PASS (whitespace corrigé en `58acdeef` sur la branche de travail) |

Banque préflight : **21** entrées `validated`, **63** indices, `source_id=4a0e8321-9ece-42d7-bf76-8825b1e65e79`, `facts_hash=sha256:4fd8d5565ba8cedeb8fa0d9bbf20451dece02b4c83157f4303433398ba03f5a5`, quatre `exercise_id` Louise, aucune entrée `draft` / `rejected` / `needs_review`.

## Recette authentifiée (élève temporaire)

Compte final de clôture : `smoke.indices.20260928e@captcf-smoke.test` (tous les `smoke.indices.20260928*` bannis). Exercice A1 Louise `62b06150-7942-4c41-bab9-fdba0a4d852c`, item_01.

### A. Entraînement

| Demande | Résultat |
| --- | --- |
| 1 | Indice 1 exact |
| 2 | Indice 2 exact |
| 3 | Indice 3 exact |
| 4 | Refus « Cet indice n’est pas disponible. » |
| Anti-fuite | Aucune réponse / clé / option éliminée / justification dans les indices |

### B. Devoir

| Contrôle | Résultat |
| --- | --- |
| Indice 1 | Délivré |
| Indice 2 | Refusé (« seul l’indice 1 ») |
| Avant remise | Explication refusée |
| Après remise sans libération | Explication refusée |
| Après remise + `correction_released_at` | Explication Lot 2A délivrée (« Voici l’explication validée… ») |

### C. Évaluation

| Contrôle | Résultat |
| --- | --- |
| Indice | Refusé dès la 1ʳᵉ demande |
| Replay | Refusé |
| Explication / correction | Refusées |
| Sensible | Aucune fuite dans les réponses |

### D. Accès / isolation

| Contrôle | Résultat |
| --- | --- |
| Exercice non-Louise | Contexte refusé (faq_fallback) |
| Banque complète au navigateur | Non — seul le texte d’indice/explication autorisé |
| Correction dans une réponse d’indice | Non |

### E. Journaux

- Gemini / modèle : **0**
- Pas de conversation libre stockée côté smoke
- Pas de clé correcte / justification dans les réponses d’indice
- Événements techniques minimaux uniquement

## Nettoyage

Pour chaque compte `smoke.indices.20260928*` :

- données temporaires smoke (devoir, résultat, séance, groupe, profil, consentement) supprimées lorsque créées explicitement ;
- consentement révoqué ;
- compte **banni** (`banned_until` ~2126) ;
- nouvelle connexion refusée (probe password) ;
- aucune donnée Louise préexistante touchée.

## Limites maintenues

- Compteurs d’indices **non persistants** (délivrance par niveau demandé, pas de compteur serveur durable).
- **Lot 2B** non autorisé / non commencé.
- Aucune migration, aucun changement de secret, aucune autre fonction Edge, aucun autre audio, aucune mutation d’exercice Louise.
- Rollback frontend/Edge **non** déclenché.

## Preuves locales (gitignored)

`.local-security-evidence/lot-02a2-louise/` — backup Edge v8, sorties tests/build, PR, Vercel, smokes, rapport final `smoke-report-final.json`.
