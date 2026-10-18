-- Lot 3 — Convention du modèle TCF IRN 30 h (aucune altération de données).
-- Migration locale : ne pas appliquer sur une base distante depuis cet agent.
-- Pas de nouvelle colonne : le thème de séance et la semaine sont portés par
-- parcours_seances.notes (JSON) + titre / ordre. Ne touche pas exercices.theme.
-- Ne modifie aucun parcours existant ni les priorités Lot 2.

BEGIN;

COMMENT ON COLUMN public.parcours_seances.notes IS
  'Notes libre / JSON. Modèle tcf_irn_30h : {"model_code":"tcf_irn_30h","theme":"...","themes":["..."],"semaine":1}. '
  'La semaine peut aussi être dérivée de ordre (ceil(ordre/2)). Distinct de exercices.theme.';

COMMENT ON COLUMN public.parcours_seances.duree_minutes IS
  'Durée prévue de la séance en minutes. Le modèle TCF IRN 30 h utilise 180 min/séance ; '
  'les autres offres conservent leurs propres durées (défaut historique 90).';

COMMIT;
