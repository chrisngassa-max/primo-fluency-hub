-- Lot 4 — Propositions de devoirs de fin de séance (choix élève).
-- Migration locale : ne pas appliquer sur une base distante depuis cet agent.
-- Ne modifie pas devoir_statut existant ni les devoirs déjà attribués.
-- Les propositions restent séparées jusqu’au choix (puis lien devoir_id).

BEGIN;

CREATE TABLE IF NOT EXISTS public.session_homework_proposals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.sessions(id) ON DELETE CASCADE,
  parcours_id uuid NULL REFERENCES public.parcours(id) ON DELETE SET NULL,
  eleve_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  formateur_id uuid NOT NULL REFERENCES public.profiles(id),
  exercice_id uuid NOT NULL REFERENCES public.exercices(id) ON DELETE CASCADE,
  competence text NOT NULL,
  duration_bucket_min integer NOT NULL CHECK (duration_bucket_min IN (5, 10, 15)),
  duration_seconds integer NOT NULL CHECK (duration_seconds >= 20),
  duration_minutes_display integer NOT NULL CHECK (duration_minutes_display >= 1),
  motif text NOT NULL DEFAULT '',
  certainty text NOT NULL DEFAULT 'indicative'
    CHECK (certainty IN ('fondee', 'indicative')),
  statut text NOT NULL DEFAULT 'proposee'
    CHECK (statut IN ('proposee', 'choisie', 'retiree')),
  devoir_id uuid NULL REFERENCES public.devoirs(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT session_homework_proposals_unique_choice
    UNIQUE (session_id, eleve_id, exercice_id)
);

CREATE INDEX IF NOT EXISTS idx_session_hw_prop_session_eleve
  ON public.session_homework_proposals (session_id, eleve_id);
CREATE INDEX IF NOT EXISTS idx_session_hw_prop_formateur
  ON public.session_homework_proposals (formateur_id, session_id);

ALTER TABLE public.session_homework_proposals ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Eleves view own session homework proposals" ON public.session_homework_proposals;
CREATE POLICY "Eleves view own session homework proposals"
  ON public.session_homework_proposals FOR SELECT TO authenticated
  USING (eleve_id = auth.uid());

DROP POLICY IF EXISTS "Formateurs manage session homework proposals" ON public.session_homework_proposals;
CREATE POLICY "Formateurs manage session homework proposals"
  ON public.session_homework_proposals FOR ALL TO authenticated
  USING (formateur_id = auth.uid())
  WITH CHECK (formateur_id = auth.uid());

-- Choix élève : crée le devoir en_attente si besoin, idempotent (pas de doublon).
CREATE OR REPLACE FUNCTION public.choose_session_homework_proposals(
  p_session_id uuid,
  p_proposal_ids uuid[]
)
RETURNS TABLE (
  proposal_id uuid,
  devoir_id uuid,
  created_new boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_prop public.session_homework_proposals;
  v_devoir_id uuid;
  v_created boolean;
  v_formateur uuid;
  v_echeance timestamptz;
  v_pid uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Access denied';
  END IF;

  SELECT formateur_id INTO v_formateur
  FROM public.sessions
  WHERE id = p_session_id;
  IF v_formateur IS NULL THEN
    RAISE EXCEPTION 'Session introuvable';
  END IF;

  v_echeance := now() + interval '7 days';

  FOREACH v_pid IN ARRAY p_proposal_ids
  LOOP
    SELECT * INTO v_prop
    FROM public.session_homework_proposals
    WHERE id = v_pid
      AND session_id = p_session_id
      AND eleve_id = v_uid
      AND statut IN ('proposee', 'choisie')
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Proposition inaccessible';
    END IF;

    -- Empêche l’accès croisé : déjà filtré par eleve_id = auth.uid()
    IF v_prop.devoir_id IS NOT NULL THEN
      proposal_id := v_prop.id;
      devoir_id := v_prop.devoir_id;
      created_new := false;
      RETURN NEXT;
      CONTINUE;
    END IF;

    -- Devoir déjà existant pour ce couple (idempotence hors table propositions)
    SELECT d.id INTO v_devoir_id
    FROM public.devoirs d
    WHERE d.eleve_id = v_uid
      AND d.exercice_id = v_prop.exercice_id
      AND d.session_id = p_session_id
      AND d.statut IS DISTINCT FROM 'archive'
    LIMIT 1;

    v_created := false;
    IF v_devoir_id IS NULL THEN
      INSERT INTO public.devoirs (
        eleve_id, exercice_id, formateur_id, session_id,
        raison, statut, date_echeance, source_label, contexte
      ) VALUES (
        v_uid, v_prop.exercice_id, v_formateur, p_session_id,
        'consolidation', 'en_attente', v_echeance,
        'choix_eleve_lot4', 'devoir'
      )
      RETURNING id INTO v_devoir_id;
      v_created := true;
    END IF;

    UPDATE public.session_homework_proposals
    SET statut = 'choisie',
        devoir_id = v_devoir_id,
        updated_at = now()
    WHERE id = v_prop.id;

    proposal_id := v_prop.id;
    devoir_id := v_devoir_id;
    created_new := v_created;
    RETURN NEXT;
  END LOOP;
END;
$$;

GRANT EXECUTE ON FUNCTION public.choose_session_homework_proposals(uuid, uuid[]) TO authenticated;

COMMIT;
