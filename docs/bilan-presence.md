# Bilan de présence par groupe

Dans **Groupes**, déplier la fiche, puis choisir **Exporter le bilan de présence**. Renseigner l'intitulé de la formation (aucun intitulé n'est lié au groupe dans le schéma existant), sélectionner toute la formation ou deux dates inclusives, consulter les données manquantes, puis afficher l'aperçu ou télécharger le PDF. L'aperçu utilise le PDF effectivement exporté.

## Sources et calcul

- `sessions` : `group_id`, `date_seance`, `duree_minutes`, `statut`. Les séances `annulee` sont exclues de tous les calculs. Les jours sont sélectionnés dans le fuseau Europe/Paris. Les séances futures contribuent aux heures prévues, jamais aux présences, absences ou données d'appel manquantes.
- `group_members` : inscription actuelle et `joined_at`. Les séances antérieures à l'inscription sont exclues sauf si un appel existe déjà pour ce participant et cette séance.
- `presences` : un appel explicite `present=true` compte une présence ; `present=false` compte une absence. L'absence de ligne n'est jamais convertie en absence. Les doublons empêchent l'export.
- `profiles` et identités déjà chargées par la fiche : nom et prénom. Les identités incomplètes empêchent l'export.
- Toutes les lectures de tables sont paginées et utilisent le client authentifié existant, avec les autorisations RLS existantes. Aucune écriture n'est effectuée par le bilan.

## Présence partielle sans migration

Le schéma actuel ne dispose pas de durée individuelle. La feuille d'appel propose désormais **Minutes suivies (si présence partielle)**. Laisser vide signifie la durée entière de la séance. Une valeur entière de 0 à la durée programmée est enregistrée dans le champ existant `presences.commentaire`, sous la forme versionnée `[CAPTCF:presence_minutes=150]`, avec conservation du texte de l'observation. Le bilan utilise cette durée explicite. Une observation historique évoquant un retard ou une présence partielle sans durée explicite empêche l'export et demande de préciser la durée dans l'appel. Aucune estimation depuis le texte libre.

## Limite historique

Les inscriptions retirées ou réaffectées ne conservent pas de dates de sortie ou d'historique. Les anciens participants retrouvés dans les appels sont inclus, mais seules les séances avec appel enregistré peuvent leur être attribuées. L'interface signale que leurs heures prévues peuvent être incomplètes. Ce bilan ne reconstitue pas les inscriptions supprimées sans appel. Une durée programmée complète pour ces anciens participants nécessiterait un historique d'inscription fiable.

## Vérification locale

`npx vitest run src/test/attendance-summary.test.ts src/test/attendance-summary-dialog.test.tsx` : rapprochement de jeux d'appels enregistrés simulés (présence entière/partielle, absence, absence de ligne, annulation, futur, inscription tardive, limites de dates Paris), validation des durées et doublons, format heures/minutes, A4 paysage, tableau de 20 participants sur une page et en-têtes répétés sur plusieurs pages, choix de période et acquittement des données manquantes, erreur de chargement.

Le PDF a été rendu avec Poppler et contrôlé visuellement sur un jeu de 60 participants comprenant un nom long. `npm run build` réussit. Le contrôle TypeScript global rencontre des erreurs préexistantes hors des fichiers du bilan. Aucun rapprochement avec des données de production, déploiement ou migration distante n'a été effectué.
