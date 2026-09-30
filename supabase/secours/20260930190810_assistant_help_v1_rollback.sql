-- Local-tested rollback. Remote execution needs a separate authorisation.
-- No CASCADE, no deletion of stored help or progress. Export/recovery decision
-- is required before a rollback once the feature has been used.
BEGIN;
LOCK TABLE assistant_private.assistant_help_packs,assistant_private.assistant_help_progress IN ACCESS EXCLUSIVE MODE;
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM assistant_private.assistant_help_packs)
 OR EXISTS(SELECT 1 FROM assistant_private.assistant_help_progress) THEN
  RAISE EXCEPTION 'help_rollback_nonempty';
 END IF;
END $$;
DROP FUNCTION public.assistant_help_deliver(uuid,uuid,uuid,integer,text,uuid);
DROP FUNCTION public.assistant_help_archive(uuid,uuid);
DROP FUNCTION public.assistant_help_validate(uuid,uuid);
DROP FUNCTION public.assistant_help_read(uuid);
DROP FUNCTION public.assistant_help_save_draft(uuid,jsonb,uuid);
DROP FUNCTION assistant_private.learner_context(jsonb,uuid,uuid);
DROP FUNCTION assistant_private.binding(jsonb,boolean);
DROP FUNCTION assistant_private.teacher(uuid);
DROP TABLE assistant_private.assistant_help_progress;
DROP TABLE assistant_private.assistant_help_packs;
DROP FUNCTION assistant_private.immutable_pack();
DROP FUNCTION assistant_private.check_body(jsonb,jsonb);
DROP FUNCTION assistant_private.check_leak(text,jsonb,jsonb,text);
DROP FUNCTION assistant_private.version(jsonb);
DROP FUNCTION assistant_private.audio(jsonb);
DROP FUNCTION assistant_private.items(jsonb);
DROP FUNCTION assistant_private.check_text(jsonb,integer,text);
DROP FUNCTION assistant_private.keys_exact(jsonb,text[],text);
DROP FUNCTION assistant_private.norm(text);
DROP SCHEMA assistant_private;
COMMIT;
