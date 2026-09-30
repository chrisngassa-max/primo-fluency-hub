-- LOT 2B / assistant-help-v1 -- PROPOSITION DE STOCKAGE UNIQUEMENT.
-- Ne pas appliquer. Hors supabase/migrations ; aucun chemin applicatif fourni.
-- Cible future unique : gudcenhmzlcvhgbgklzw.
-- Les RPC transactionnelles et leurs tests restent a concevoir/autoriser.
BEGIN;
DO $$ BEGIN
  RAISE EXCEPTION 'PROPOSAL_ONLY: autorisation et implementation complete requises';
END $$;

-- Une revision validee devient immuable ; toute edition cree un brouillon.
-- Les FK RESTRICT preservent la tracabilite et evitent les suppressions implicites.
CREATE TABLE public.assistant_help_packs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  exercise_id uuid NOT NULL REFERENCES public.exercices(id) ON DELETE RESTRICT,
  revision integer NOT NULL CHECK (revision > 0),
  contract_version text NOT NULL DEFAULT 'assistant-help-v1'
    CHECK (contract_version = 'assistant-help-v1'),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','validated','archived')),
  exercise_content_version text NOT NULL
    CHECK (exercise_content_version ~ '^sha256:[0-9a-f]{64}$'),
  source_id uuid REFERENCES public.pedagogical_sources(id) ON DELETE RESTRICT,
  facts_hash text CHECK (facts_hash ~ '^sha256:[0-9a-f]{64}$'),
  body jsonb NOT NULL CHECK (jsonb_typeof(body) = 'object'),
  created_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  validated_by uuid REFERENCES auth.users(id) ON DELETE RESTRICT,
  validated_at timestamptz,
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (exercise_id, revision),
  UNIQUE (id, exercise_id),
  CHECK (facts_hash IS NULL OR source_id IS NOT NULL),
  CHECK ((validated_by IS NULL) = (validated_at IS NULL)),
  CHECK (status <> 'validated' OR validated_by IS NOT NULL),
  CHECK (status <> 'draft' OR validated_by IS NULL),
  CHECK ((status = 'archived') = (archived_at IS NOT NULL))
);
CREATE UNIQUE INDEX assistant_help_packs_one_validated
  ON public.assistant_help_packs (exercise_id) WHERE status = 'validated';
CREATE INDEX assistant_help_packs_source ON public.assistant_help_packs (source_id);
CREATE INDEX assistant_help_packs_creator ON public.assistant_help_packs (created_by);
CREATE INDEX assistant_help_packs_validator ON public.assistant_help_packs (validated_by);

-- Portee canonique resolue par le serveur : devoir OU tentative de seance.
-- activity_id n'est jamais accepte sans verification de la relation reelle.
CREATE TABLE public.assistant_help_progress (
  learner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  pack_id uuid NOT NULL,
  exercise_id uuid NOT NULL,
  activity_kind text NOT NULL CHECK (activity_kind IN ('devoir','session_attempt')),
  activity_id uuid NOT NULL,
  item_id text NOT NULL CHECK (length(item_id) BETWEEN 1 AND 200),
  delivered_level smallint NOT NULL DEFAULT 0 CHECK (delivered_level BETWEEN 0 AND 3),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (learner_id, pack_id, activity_kind, activity_id, item_id),
  FOREIGN KEY (pack_id, exercise_id)
    REFERENCES public.assistant_help_packs(id, exercise_id) ON DELETE RESTRICT
);
CREATE INDEX assistant_help_progress_pack
  ON public.assistant_help_progress (pack_id, exercise_id);

-- Aucun acces client, y compris formateur : pas de pack complet envoye a l'eleve.
-- Aucun GRANT au service_role ici : les futurs points d'entree doivent etre revus.
ALTER TABLE public.assistant_help_packs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assistant_help_packs FORCE ROW LEVEL SECURITY;
ALTER TABLE public.assistant_help_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assistant_help_progress FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.assistant_help_packs, public.assistant_help_progress
  FROM PUBLIC, anon, authenticated, service_role;

-- INCOMPLET DELIBEREMENT : ne pas supprimer le verrou pour deployer ce seul fichier.
-- A ajouter ensemble apres autorisation :
-- 1. Validation stricte du body assistant-help-v1 et anti-fuite cote serveur.
-- 2. RPC professeur : auth.uid obligatoire, has_role(formateur), exercice proprietaire,
--    identite/horodatage/version calcules serveur ; brouillon != validation.
-- 3. Immutabilite SQL des revisions validees/archivees, archivage trace,
--    remplacement atomique de la revision validee ; pas de mutation de l'exercice.
-- 4. RPC eleve : rattachement, publication, mode, remise/liberation, source/hash
--    et empreinte recalcules dans la transaction ; jamais de niveau fourni client.
-- 5. UPSERT + verrou de progression, allocation atomique du prochain indice,
--    cle d'idempotence serveur/validation du retry ; aucun double avancement.
--    Serialiser aussi avec archivage/revalidation et changements de contenu.
-- 6. Fonctions a search_path fixe, objets qualifies, droits EXECUTE minimaux,
--    revocation PUBLIC/anon ; jamais de user_id autoritaire fourni par le client.
-- 7. Contraintes de body, concurrence, privileges et RLS testees en base isolee.
COMMIT;
