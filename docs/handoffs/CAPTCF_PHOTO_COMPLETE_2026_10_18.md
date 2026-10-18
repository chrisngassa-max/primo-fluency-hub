# Photo complète CapTCF — portable vers PC maison, 18 octobre 2026

Source : `D:\SITES\CAPTCF`. Branche métier : `captcf-p0-6-attempt-sync-queue-diagnostic`.
Cette clôture porte sur tout le code CapTCF présent, et non seulement le bilan de présence. Aucun push main, déploiement, mutation Supabase, modification CapCGE ou collecte FLE.

## Référence précédente : anomalie attestée

`origin/sync/captcf-travail` valait `0e97874e23b3789052edf018890acc04f05f4579` avant cette transmission. Son manifeste du 5 octobre déclare `7cc9acc147940ce1fc5622b6ed87733499096916`. Cet objet est absent du dépôt et GitHub refuse son fetch avec `not our ref`. Impossible de certifier une comparaison exacte depuis ce HEAD annoncé. Cette anomalie historique n'est ni masquée ni remplacée par un autre SHA.

La référence du 4 octobre `47fdfff4827487c3253927aba0a925e1c7aac1b4` reste récupérable, sur une histoire divergente. Les listes complètes `commits-since-last-recoverable.txt` et `changed-since-last-recoverable.txt` constituent une comparaison de secours explicitement distincte. Le SHA distant de la branche métier avant clôture était `5a43c7752e5ae39c0371399a7312e06e2079b735` : les nouveaux commits réellement envoyés pendant cette mission sont inventoriés par le manifeste final.

Les commits locaux historiques non distants de huit branches ont été inventoriés. Pour conserver leurs versions et documents sans substituer une ancienne implémentation au code du portable, une fusion **d'archivage de l'histoire** (`-s ours`) les rattache à la branche métier : elle garde exactement l'arbre courant. Ce n'est pas une intégration fonctionnelle de leurs anciens états. Les branches d'origine restent présentes. Le contrôle final exige qu'aucun commit local de branche ne reste sans présence sur un distant.

## Inventaire avant sélection

- 2 231 fichiers suivis ; 12 fichiers suivis modifiés, index initial vide.
- 41 fichiers non suivis, tous nommés et classés dans `photo-2026-10-18/NON_SUIVIS_DECISIONS.json` : 27 A à intégrer, 13 B et 1 C. Chaque entrée conserve taille et SHA-256. Un autre cache C était déjà suivi et modifié.
- 38 418 fichiers ignorés énumérés individuellement dans les preuves locales ; 31 393 dépendances, 6 180 fichiers du projet documentaire distinct FLE_NUIT, 770 preuves locales, 67 fichiers dist et 8 fixtures tmp. Aucun fichier ignoré dans src, scripts, supabase, docs, public, content ou data au moment de l'inventaire.
- Aucun `.git` imbriqué ; aucun gitlink 160000 ni sous-module. Worktrees liés et toutes les branches inventoriés séparément. Les worktrees ne sont pas des copies supplémentaires du produit à fusionner automatiquement.
- `git status --porcelain=v2 --untracked-files=all`, status ignoré non condensé, graph --all, branch -vv, diff, diff --cached, ls-files et tous les commits locaux non distants conservés dans `.local-security-evidence/photo-2026-10-18/`.
- Recherche de signatures de secrets dans les fichiers suivis et nouveaux fichiers A : aucune signature détectée ; contrôle heuristique, pas certification de l'intégralité de l'ancien historique.

## Domaines couverts par l'arbre complet

| Domaine | Etat conservé / changements examinés |
|---|---|
| Authentification, consentements | Routes, gardes et consentements actuels ; rapports PR49 ; tests devoir écrit sans IA. Les anciennes décisions restent dans l'histoire. |
| Assistant accueil et aide pédagogique | Code d'accueil existant, aide contextuelle, devoirs guidés, reprise de devoir et traces d'indices validés ; commits déjà présents avant cette clôture inclus. |
| Parcours, diagnostic, progression | Priorités individuelles validées par élève×parcours, routeur à repli explicite, modèle TCF IRN 30 h, duplication et calendrier ; diagnostic existant conservé. |
| Exercices et banques | Bibliothèque partagée/publiée, restrictions d'édition au propriétaire, contenu des banques existantes. |
| Devoirs | Envoi individuel sans séance, propositions 5/10/15 minutes, choix élève et lien au devoir, tests ; aucune attribution réelle exécutée ici. |
| Séances, groupes | Pilotage orienté par priorités, bilan fin de séance et liens de navigation ; historique groupes conservé. |
| Présences et attestations | Bilan de présence par groupe, présences partielles explicites, exports PDF existants ; PDF réel privé exclu. Ne pas appeler cet export une nouvelle attestation réglementaire. |
| Studio audio et différenciation | Relecture explicite, détection publication incohérente, réparation contrôlée du lien exercice ; code et tests, sans publication distante. |
| Bilans et résultats | Observables individuels, aide/autonomie, résultats mesurables distincts des validations de profil. |
| Formateur / élève | Panneaux de priorités et propositions ; page élève BilanFinSeance ; toutes les autres pages de l'arbre conservées. |
| Edge | Publication différenciation et helper de revue ; anciens changements submit-seance-answer et assistant partagé inclus. |
| Migrations et SQL | 179 fichiers locaux inventoriés et empreintés ; état distant séparé, aucune migration appliquée. |
| Tests | 26 suites ciblées : 230 cas réussis ; 2 tests de synchronisation bare réussis. |
| Scripts synchronisation | Nouvelle transmission métier puis sync, SHA distant obligatoire, réception HEAD/tree/count exacte. |
| Documentation / handoffs | Rapports PR49, audit Studio, présence, inventaire global et procédure maison. |
| Configuration, locks, assets versionnés | package.json, package-lock.json, bun.lock, TS/Vite/Vitest, Supabase config et assets déjà suivis conservés. Aucun changement des dépendances. |

Le cache généré `supabase/.temp/cli-latest` sort de Git, sans suppression du fichier local. Les exclusions nouvelles sont explicites dans `.gitignore` ; aucune exclusion générale des nouveaux fichiers de code.

## Supabase : état distant, pas contenu de la photo Git

Contrôle lecture seule sur le projet déjà lié, le 18 octobre : 42 migrations enregistrées et 86 fonctions actives listées. L'inventaire local contient 179 migrations ; absence d'un numéro dans le registre ne prouve pas à elle seule l'absence de son schéma historique (migrations possiblement renommées/appliquées autrement). Détail fichier par fichier dans `photo-2026-10-18/ETAT.json`.

Les trois nouvelles migrations `20261009210000_parcours_priorites_individuelles_lot2.sql`, `20261009220000_parcours_tcf_irn_30h_notes_convention.sql`, `20261009230000_session_homework_proposals_lot4.sql` ne sont **pas appliquées** : numéros absents, tables des priorités/propositions et commentaire notes absents au contrôle distant. Les conserver telles quelles ; ne pas lancer db push automatiquement au PC maison. Les fonctionnalités dépendantes peuvent rester indisponibles avant une opération séparément autorisée.

`publish-differentiation-family` distante : version 16 active ; lecture du code distant confirme que la nouvelle revue explicite locale n'y figure pas. Le correctif est **non déployé**, sans affirmation de parité runtime. `captcf-assistant-qa` version 12 active ; identité exhaustive de tous ses fichiers partagés non attestée. Le statut exact déployé des anciens changements `submit-seance-answer` n'est pas attesté. Aucune recette navigateur authentifiée ni test SQL distant en écriture exécutés.

## Vérifications réellement exécutées

- 9 suites nouvelles/présences : 51 tests réussis.
- 17 suites consentements, assistants, devoirs, alertes, routeur, Studio : 179 tests réussis.
- `node --test scripts/sync/captcf-photo.test.mjs` : 2 tests réussis avec deux dépôts fixtures et un distant bare local ; vérification main inchangée, transmission/reception exacte, refus dirty/index/non-suivis et mauvais remote.
- `npm run build` : succès. Avertissements de gros chunks, imports statiques/dynamiques et Browserslist ancien. Ne pas présenter le build comme une vérification TypeScript globale.
- Le premier essai Vitest dans le sandbox a échoué avant tout test sur EPERM du cache temporaire ; la réexécution autorisée hors sandbox est celle comptée ci-dessus.
- Aucun ancien test nocturne, téléchargement, appel IA, déploiement ni test de production en écriture.
- Contrôle `git diff --check` : seules les doubles espaces de fin de ligne Markdown préexistantes dans l'audit Studio sont signalées (sauts de ligne volontaires conservés). Contrôle sans signaler ces fins de ligne : réussi. Les 41 fichiers initialement non suivis sont encore identiques octet par octet à leur empreinte initiale. Le scan des 130 blobs modifiés des 29 commits alors sortants ne détecte pas de signature de secret.

## Empreinte finale sans référence circulaire

Le HEAD d'un commit ne peut pas être contenu dans son propre arbre. Le manifeste final est donc dans **l'enveloppe sync**, après le dernier commit métier : `CAPTCF_PHOTO.json` contient branche, HEAD, tree, nombre suivi, commits envoyés, domaines, tests et états migrations/Edge. `CAPTCF_REPRISE.json` sur sync contient exactement le même HEAD métier, tree et nombre suivi.

Lire la vérité de reprise sur `origin/sync/captcf-travail`, pas l'ancien CAPTCF_REPRISE.json conservé dans l'arbre métier. Les deux seuls écarts d'arbre de l'enveloppe sont les deux fichiers manifestes. Ne jamais basculer le travail sur sync ni fusionner sync dans main.

## Transmettre depuis le portable

`node scripts/sync/captcf-photo.mjs Transmettre D:\SITES\CAPTCF`

Le script refuse toute modification suivie/indexée et tout non-suivi non classé. Il pousse la branche métier, vérifie son SHA distant, fabrique les manifestes avec un index temporaire distinct, pousse sync sans force, vérifie son SHA, puis recontrôle HEAD/tree/count/index/worktree. Tout échec retourne un code non nul et BLOCAGE ; un métier poussé seul n'est pas une transmission complète. Le raccourci existant peut utiliser le wrapper versionné `scripts/sync/sync-captcf.ps1` installé dans LocalAppData\CapTCF-Sync, après sauvegarde de son prédécesseur.

## Recevoir au PC maison — contrôles obligatoires

Le PC maison n'a pas été piloté depuis ce portable. Une réception a été testée sur clone isolé, pas sur son disque réel. Ne pas déclarer le PC maison déjà à jour.

1. Préserver son propre travail ; aucun reset hard, clean ou écrasement d'assets. Utiliser « CapTCF - Recevoir » pour récupérer le nouveau code. Si le vieux raccourci est encore installé, il ne suffit pas : exécuter ensuite le nouvel outil ci-dessous.
2. Dans le dossier CapTCF maison : `node scripts/sync/captcf-photo.mjs Recevoir <chemin-CapTCF-maison>`. Fast-forward uniquement ; HEAD strict, tree strict, nombre strict et essentiels obligatoires, contrairement à l'ancien contrôle qui acceptait tout descendant.
3. Le résultat doit correspondre exactement à `git show origin/sync/captcf-travail:CAPTCF_PHOTO.json`. Contrôles indépendants : `git branch --show-current`, `git rev-parse HEAD`, `git rev-parse 'HEAD^{tree}'`, `(git ls-files | Measure-Object).Count`, `git diff --exit-code`, `git diff --cached --exit-code`.
4. Vérifier `package-lock.json`, src/App.tsx, fichiers métier, trois migrations non appliquées et helper Edge. Le nouvel outil vérifie sa liste d'essentiels ; tree garantit l'ensemble des fichiers suivis.
5. Installer le wrapper versionné sur ce PC en conservant une copie du précédent. Restaurer l'environnement par canal sécurisé ; `npm ci` puis build. Un échec de restauration privée laisse la réception annoncée en échec, même si le code est déjà récupéré.
6. Louise est restaurée séparément depuis le dépôt **privé** autorisé, avec visibilité, LFS et SHA-256 épinglé. Aucun autre média/donnée privée n'est automatiquement autorisé.
7. Ne pas appliquer les migrations ni déployer les Edge sous prétexte de réception. Conserver le même état non appliqué/non déployé tant qu'une mission distincte n'autorise pas la mise en service.

## Exclusions et non-reproductibilité Git

Louise est hors dépôt code, déjà présente dans le dépôt privé `captcf-private-assets` HEAD `02222f10ccece07d85183d2ca11ffcab5749ee78` ; clone et distant identiques, hash local conforme. Les autres fichiers B (archive éclipse et ses neuf fichiers, audio UUID, bilan de présence nominatif potentiel) restent locaux ; leur restauration au PC maison n'est pas acquise. Voir liste complète et empreintes dans NON_SUIVIS_DECISIONS.json. Les deux caches C, dont un auparavant suivi, restent physiquement présents ; aucune donnée source supprimée.

Ne sont pas dans la photo Git : secrets/.env, node_modules, dist, caches, captures/preuves, données privées, services Windows/llama.cpp, paramètres machine, ni schéma/données/storage/secrets de Supabase distant. FLE_NUIT est un projet documentaire autonome distinct explicitement exclu et préservé. Aucun CapCGE ni autre projet n'est ajouté. Le PC maison peut retrouver **exactement le code Git** après réception vérifiée ; l'identité de tous les services et données ne découle pas de Git.
