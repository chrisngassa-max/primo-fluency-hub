-- LOT 2B -- ROLLBACK PROPOSE, NON APPLIQUE.
-- Ne concerne que les deux tables de la proposition stockage, pas les futures RPC.
-- Revoir ce fichier avec la migration complete avant toute autorisation distante.
BEGIN;
DO $$ BEGIN
  RAISE EXCEPTION 'PROPOSAL_ONLY: rollback non autorise';
END $$;

-- Une migration complete requerra son propre rollback exhaustif.
-- Refuser toute perte de fiches/progression ; sauvegarde et decision explicite
-- necessaires si ces tables ont ete utilisees. Pas de CASCADE.
LOCK TABLE public.assistant_help_packs, public.assistant_help_progress
  IN ACCESS EXCLUSIVE MODE;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM public.assistant_help_packs)
     OR EXISTS (SELECT 1 FROM public.assistant_help_progress) THEN
    RAISE EXCEPTION 'ROLLBACK_REFUSED: donnees a conserver';
  END IF;
END $$;
DROP TABLE public.assistant_help_progress;
DROP TABLE public.assistant_help_packs;
COMMIT;
