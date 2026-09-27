# CAPTCF — Lot 0/1 assistant accueil — Phase B sans IA élève

**Date :** 2026-09-27  
**Projet Supabase :** `gudcenhmzlcvhgbgklzw`  
**PR :** https://github.com/chrisngassa-max/primo-fluency-hub/pull/38  
**Paid Tier :** non prouvé  
**État :** `ASSISTANT_IA_ELEVES_AUTORISE=false`

## Secret IA

`CAPTCF_ASSISTANT_AI_ENABLED` a été fixé à `false`. Aucun autre secret n’a été modifié. La valeur n’est pas recopiée ici.

## Edge `captcf-assistant-qa`

| | Avant | Après |
|---|---|---|
| Version | 3 | 4 |
| Statut | ACTIVE | ACTIVE |
| `verify_jwt` | true | true |

Déploiement unique, depuis le SHA de la PR `b44f06d35527367471b4b259d6aa59a5e290cd58`, avec `--use-api`. Pas de `--no-verify-jwt`. Smoke anonyme : HTTP 401 `UNAUTHORIZED_NO_AUTH_HEADER`. Aucun `WORKER_ERROR` dans les journaux de la fenêtre de déploiement.

Les versions contrôlées des autres fonctions sont restées identiques (`daily-report` 12, `create-student` 15, `compute-readiness` 7, `generate-differentiation-family` 26, `publish-differentiation-family` 15). Aucune migration.

## Git et Vercel

| Élément | SHA |
|---|---|
| `main` avant (rollback frontend) | `a20e49a702c3c120aef1d0c81ccecf5d7fce7bee` |
| PR #38 fusionnée | oui |
| `main` / Production Vercel | `0ce79a36c0613e369d54a6a4db9422e87b3c4fa5` |

Le statut GitHub du déploiement Production est `success` (« Deployment has completed »). `https://captcf.fr/` répond 200 et le bundle servi contient `faq_fallback`, `FAQ locale` et `visibleFallback`.

Rollback frontend, seulement si le site échoue : redéployer `a20e49a702c3c120aef1d0c81ccecf5d7fce7bee`. Rollback Edge, seulement si la version 4 échoue : redéployer la source de la version 3 (commit `a20e49a7`). Dans les deux cas, laisser `CAPTCF_ASSISTANT_AI_ENABLED=false`. Ne pas réactiver Gemini.

## Smoke élève temporaire

Compte `smoke.accueil.20260927@captcf-smoke.test`, rôle `eleve`, sans devoir, séance ni donnée pédagogique. Mot de passe généré en mémoire, non écrit, colonne `profiles.mot_de_passe_initial` vide.

| Cas | HTTP | Résultat |
|---|---|---|
| Que dois-je faire aujourd’hui ? | 200 | `server_context`, route `/eleve/ma-seance`, `aiInvoked=false` |
| Où sont mes devoirs ? | 200 | `server_context`, route `/eleve/devoirs` |
| Quelle est ma prochaine séance ? | 200 | `server_context`, route `/eleve/ma-seance` |
| Ouvre cette activité | 200 | refus d’ouverture : pas d’activité courante |
| `open_route` `/eleve/devoirs` | 200 | autorisé |
| `open_route` `/formateur` | 200 | `route_refusee` |
| Question hors accueil | 200 | fallback visible, `provider=faq_fallback`, `aiInvoked=false` |
| Ancien chemin sans `kind=accueil` | 503 | `assistant_ai_disabled` |

Le journal `ai_processing_logs` de ce compte contenait une ligne `provider=faq_fallback`, `model` vide, sans le texte de la question. Cette ligne a été supprimée après contrôle. Appels Gemini sur la fenêtre : **0**.

## Clôture du compte

Utilisateur `d98aed88-8089-42c6-ba66-3b69fbd79a46` : banni, consentement IA révoqué (`consent_ai=false`, `revoked_at` renseigné), sessions `0`, refresh tokens `0`, journaux IA `0`, mot de passe non conservé.

## Hors périmètre

Aucune migration, aucune autre fonction, aucune donnée pédagogique, aucune réactivation de Gemini, aucun développement du Lot 2.
