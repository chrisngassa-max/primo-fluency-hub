# CapTCF — Lot 2A.4 Phase B — Assistant global espace élève

**Date :** 2026-09-28  
**Branche :** `captcf-lot-02a4-assistant-global-eleve`  
**Commits branch :** code `50560839`, docs `727c3139`  
**PR :** [#43](https://github.com/chrisngassa-max/primo-fluency-hub/pull/43)  
**SHA main fusionné :** `0f6eaed82bfe5bd529d4692a2504f22fd3774d57`  
**Rollback frontend :** `1661a9f47bf9494ef05c3830a1d815c945420748` (non utilisé)  
**Projet Supabase :** `gudcenhmzlcvhgbgklzw`

## Publication

| Élément | Valeur |
| --- | --- |
| CI | vert (`test-build-lint`, Vercel Preview Comments) |
| Diff PR | 9 fichiers ; `orchestrate.ts` partagé modifié ; aucune migration |
| Vercel production | `READY` — `dpl_GqXeC2yp5yn2C7jBS5JWHzZc2mg5` sur `0f6eaed8…` |
| Routes élève | **18** (catalogue App.tsx) |
| Montage | unique dans `EleveLayout` |
| Formateur/admin | assistant absent |

## Edge

| | Avant | Après |
| --- | --- | --- |
| Version | **10** | **11** |
| Statut | ACTIVE | ACTIVE |
| `verify_jwt` | true | true |

Motif du déploiement : dépendance partagée `supabase/functions/_shared/assistant-accueil/orchestrate.ts` dans le diff.  
Sauvegarde v10 : `.local-security-evidence/lot-02a4-phaseb/edge-v10-backup/`.  
Smoke anonyme : HTTP **401** `UNAUTHORIZED_NO_AUTH_HEADER`. Aucun `WORKER_ERROR`.

## Tests locaux

| Contrôle | Résultat |
| --- | --- |
| 90 + 23 Lot 2A.4 | **113 / 113** |
| `npm.cmd run build` | PASS |
| `git diff --check` | PASS |

## Recette

### API authentifiée (compte temporaire)

Louise indice / Atelier / devoir sans banque / explication gated / évaluation refus indice-replay-explication / `open_route` formateur refusé / `aiInvoked=false` : **OK**.

### Navigateur (`captcf.fr`)

| Parcours | Résultat |
| --- | --- |
| Accès limité / Aide visible | OK — bouton « Ouvrir l’assistant CapTCF » |
| Orientation « Où suis-je ? » | OK — « Tu es sur la page « Accès limité ». » |
| Profil contextualisé | OK — page label + « Mon profil » |
| Test de niveau (accueil) | OK — prompts techniques (pas d’indice) ; bandeau évaluation |
| Route `/formateur` en session élève | reste / redirige vers espace élève (pas d’UI formateur) |
| Fermeture assistant | OK |
| Clavier Tab | OK (focus navigable) |
| Bundle prod | marqueurs Lot 2A.4 présents (`Aide technique pendant le test`, questions rapides…) |

**Limite observée (non bloquante) :** avec le panneau ouvert, le libellé de page et les questions rapides changent immédiatement au changement de route, mais le **texte de la dernière réponse** peut rester visible jusqu’à la question suivante (le garde `requestNumber` ignore bien les réponses tardives). À traiter en lot ultérieur si besoin.

Accueil/séance/devoirs pédagogiques complets côté UI : couverts par les tests automatisés + smoke API ; navigateur limité par le gate consentement plateforme (`/eleve/acces-limite`) pour ce compte smoke.

## Nettoyage

| Action | État |
| --- | --- |
| Devoirs / résultats / séances / groupes smoke | 0 |
| Tokens / sessions auth | 0 |
| Consentement | révoqué |
| Compte | banni ; relogin HTTP 400 |
| Exercices / contenus préexistants | préservés |

## Sécurité / limites

- Gemini : **0**
- Cinq outils inchangés
- Lot 2A.3 / banque Louise inchangés dans le diff
- Aucune migration, mutation d’exercice, autre Edge, secret
- Rollback : non utilisé

## Preuves locales (hors dépôt)

`.local-security-evidence/lot-02a4-phaseb/`
