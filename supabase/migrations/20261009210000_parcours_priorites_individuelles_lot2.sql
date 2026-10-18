-- Lot 2 — Priorités pédagogiques individuelles par élève × parcours.
-- Migration locale : ne pas appliquer sur une base distante depuis cet agent.
-- N’écrase pas profils_eleves.priorites_pedagogiques (JSON multi-usage legacy).

BEGIN;

CREATE TABLE IF NOT EXISTS public.parcours_priorites_individuelles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  parcours_id uuid NOT NULL REFERENCES public.parcours(id) ON DELETE CASCADE,
  eleve_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  competence_principale text NOT NULL
    CHECK (competence_principale IN ('CO', 'CE', 'EO', 'EE')),
  competence_secondaire text NULL
    CHECK (competence_secondaire IS NULL OR competence_secondaire IN ('CO', 'CE', 'EO', 'EE')),
  objectif_principal text NOT NULL,
  objectif_secondaire text NULL,
  niveau_depart text NULL,
  niveau_vise text NULL,
  validated_at timestamptz NOT NULL DEFAULT now(),
  validated_by uuid NOT NULL REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT parcours_priorites_individuelles_unique_eleve_parcours
    UNIQUE (eleve_id, parcours_id),
  CONSTRAINT parcours_priorites_individuelles_secondaire_diff
    CHECK (
      competence_secondaire IS NULL
      OR competence_secondaire <> competence_principale
    ),
  CONSTRAINT parcours_priorites_individuelles_objectif_principal_len
    CHECK (char_length(trim(objectif_principal)) >= 12)
);

CREATE TABLE IF NOT EXISTS public.parcours_priorites_individuelles_historique (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  priorite_id uuid REFERENCES public.parcours_priorites_individuelles(id) ON DELETE SET NULL,
  parcours_id uuid NOT NULL REFERENCES public.parcours(id) ON DELETE CASCADE,
  eleve_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  competence_principale text NOT NULL,
  competence_secondaire text NULL,
  objectif_principal text NOT NULL,
  objectif_secondaire text NULL,
  niveau_depart text NULL,
  niveau_vise text NULL,
  validated_at timestamptz NOT NULL,
  validated_by uuid NOT NULL,
  archived_at timestamptz NOT NULL DEFAULT now(),
  archived_by uuid NOT NULL REFERENCES public.profiles(id),
  motif_modification text NULL
);

CREATE INDEX IF NOT EXISTS idx_parcours_priorites_parcours
  ON public.parcours_priorites_individuelles (parcours_id);
CREATE INDEX IF NOT EXISTS idx_parcours_priorites_eleve
  ON public.parcours_priorites_individuelles (eleve_id);
CREATE INDEX IF NOT EXISTS idx_parcours_priorites_hist_parcours_eleve
  ON public.parcours_priorites_individuelles_historique (parcours_id, eleve_id, archived_at DESC);

ALTER TABLE public.parcours_priorites_individuelles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.parcours_priorites_individuelles_historique ENABLE ROW LEVEL SECURITY;

-- Accès formateur : propriétaire du parcours, élève du groupe lié ; élève lit ses propres lignes.
CREATE OR REPLACE FUNCTION public.can_manage_parcours_priorite(
  p_parcours_id uuid,
  p_eleve_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.parcours p
    INNER JOIN public.group_members gm
      ON gm.group_id = p.group_id AND gm.eleve_id = p_eleve_id
    WHERE p.id = p_parcours_id
      AND p.formateur_id = auth.uid()
      AND p.group_id IS NOT NULL
  );
$$;

DROP POLICY IF EXISTS "Formateurs read parcours priorites" ON public.parcours_priorites_individuelles;
CREATE POLICY "Formateurs read parcours priorites"
  ON public.parcours_priorites_individuelles FOR SELECT TO authenticated
  USING (
    eleve_id = auth.uid()
    OR public.can_manage_parcours_priorite(parcours_id, eleve_id)
  );

DROP POLICY IF EXISTS "Formateurs manage parcours priorites" ON public.parcours_priorites_individuelles;
CREATE POLICY "Formateurs manage parcours priorites"
  ON public.parcours_priorites_individuelles FOR ALL TO authenticated
  USING (public.can_manage_parcours_priorite(parcours_id, eleve_id))
  WITH CHECK (public.can_manage_parcours_priorite(parcours_id, eleve_id));

DROP POLICY IF EXISTS "Formateurs read parcours priorites hist" ON public.parcours_priorites_individuelles_historique;
CREATE POLICY "Formateurs read parcours priorites hist"
  ON public.parcours_priorites_individuelles_historique FOR SELECT TO authenticated
  USING (
    eleve_id = auth.uid()
    OR public.can_manage_parcours_priorite(parcours_id, eleve_id)
  );

DROP POLICY IF EXISTS "Formateurs insert parcours priorites hist" ON public.parcours_priorites_individuelles_historique;
CREATE POLICY "Formateurs insert parcours priorites hist"
  ON public.parcours_priorites_individuelles_historique FOR INSERT TO authenticated
  WITH CHECK (public.can_manage_parcours_priorite(parcours_id, eleve_id));

CREATE OR REPLACE FUNCTION public.upsert_parcours_priorite_individuelle(
  p_parcours_id uuid,
  p_eleve_id uuid,
  p_competence_principale text,
  p_competence_secondaire text,
  p_objectif_principal text,
  p_objectif_secondaire text,
  p_niveau_depart text,
  p_niveau_vise text,
  p_motif_modification text DEFAULT NULL
)
RETURNS public.parcours_priorites_individuelles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.parcours_priorites_individuelles;
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL OR NOT public.can_manage_parcours_priorite(p_parcours_id, p_eleve_id) THEN
    RAISE EXCEPTION 'Access denied';
  END IF;

  IF p_competence_principale NOT IN ('CO', 'CE', 'EO', 'EE') THEN
    RAISE EXCEPTION 'Invalid primary competence';
  END IF;
  IF p_competence_secondaire IS NOT NULL
     AND p_competence_secondaire NOT IN ('CO', 'CE', 'EO', 'EE') THEN
    RAISE EXCEPTION 'Invalid secondary competence';
  END IF;
  IF p_competence_secondaire IS NOT NULL
     AND p_competence_secondaire = p_competence_principale THEN
    RAISE EXCEPTION 'Secondary must differ from primary';
  END IF;
  IF char_length(trim(COALESCE(p_objectif_principal, ''))) < 12 THEN
    RAISE EXCEPTION 'Observable objective required';
  END IF;

  SELECT * INTO v_row
  FROM public.parcours_priorites_individuelles
  WHERE parcours_id = p_parcours_id AND eleve_id = p_eleve_id
  FOR UPDATE;

  IF FOUND THEN
    INSERT INTO public.parcours_priorites_individuelles_historique (
      priorite_id, parcours_id, eleve_id,
      competence_principale, competence_secondaire,
      objectif_principal, objectif_secondaire,
      niveau_depart, niveau_vise,
      validated_at, validated_by,
      archived_by, motif_modification
    ) VALUES (
      v_row.id, v_row.parcours_id, v_row.eleve_id,
      v_row.competence_principale, v_row.competence_secondaire,
      v_row.objectif_principal, v_row.objectif_secondaire,
      v_row.niveau_depart, v_row.niveau_vise,
      v_row.validated_at, v_row.validated_by,
      v_uid, p_motif_modification
    );

    UPDATE public.parcours_priorites_individuelles
    SET
      competence_principale = p_competence_principale,
      competence_secondaire = NULLIF(trim(p_competence_secondaire), ''),
      objectif_principal = trim(p_objectif_principal),
      objectif_secondaire = NULLIF(trim(COALESCE(p_objectif_secondaire, '')), ''),
      niveau_depart = NULLIF(trim(COALESCE(p_niveau_depart, '')), ''),
      niveau_vise = NULLIF(trim(COALESCE(p_niveau_vise, '')), ''),
      validated_at = now(),
      validated_by = v_uid,
      updated_at = now()
    WHERE id = v_row.id
    RETURNING * INTO v_row;
  ELSE
    INSERT INTO public.parcours_priorites_individuelles (
      parcours_id, eleve_id,
      competence_principale, competence_secondaire,
      objectif_principal, objectif_secondaire,
      niveau_depart, niveau_vise,
      validated_by
    ) VALUES (
      p_parcours_id, p_eleve_id,
      p_competence_principale,
      NULLIF(trim(COALESCE(p_competence_secondaire, '')), ''),
      trim(p_objectif_principal),
      NULLIF(trim(COALESCE(p_objectif_secondaire, '')), ''),
      NULLIF(trim(COALESCE(p_niveau_depart, '')), ''),
      NULLIF(trim(COALESCE(p_niveau_vise, '')), ''),
      v_uid
    )
    RETURNING * INTO v_row;
  END IF;

  RETURN v_row;
END;
$$;

GRANT EXECUTE ON FUNCTION public.can_manage_parcours_priorite(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.upsert_parcours_priorite_individuelle(
  uuid, uuid, text, text, text, text, text, text, text
) TO authenticated;

COMMIT;
