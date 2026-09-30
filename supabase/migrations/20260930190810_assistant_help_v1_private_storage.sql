-- Lot 2B: local implementation; no remote application authorised.
BEGIN;
CREATE SCHEMA assistant_private;
REVOKE ALL ON SCHEMA assistant_private FROM PUBLIC, anon, authenticated, service_role;

CREATE TABLE assistant_private.assistant_help_packs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 exercise_id uuid NOT NULL REFERENCES public.exercices(id) ON DELETE RESTRICT,
 revision integer NOT NULL CHECK(revision > 0),
 contract_version text NOT NULL DEFAULT 'assistant-help-v1' CHECK(contract_version='assistant-help-v1'),
 source_id uuid REFERENCES public.pedagogical_sources(id) ON DELETE RESTRICT,
 facts_hash text CHECK(facts_hash ~ '^sha256:[0-9a-f]{64}$'),
 exercise_content_version text NOT NULL CHECK(exercise_content_version ~ '^sha256:[0-9a-f]{64}$'),
 status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','validated','archived')),
 body jsonb NOT NULL CHECK(jsonb_typeof(body)='object'),
 created_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
 validated_by uuid REFERENCES auth.users(id) ON DELETE RESTRICT,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 validated_at timestamptz, archived_at timestamptz,
 UNIQUE(exercise_id,revision),
 CHECK((validated_by IS NULL)=(validated_at IS NULL)),
 CHECK(status <> 'validated' OR validated_by IS NOT NULL),
 CHECK(status <> 'draft' OR validated_by IS NULL),
 CHECK((status='archived')=(archived_at IS NOT NULL))
);
CREATE UNIQUE INDEX assistant_help_one_active ON assistant_private.assistant_help_packs(exercise_id) WHERE status='validated';
CREATE INDEX assistant_help_source ON assistant_private.assistant_help_packs(source_id);
CREATE INDEX assistant_help_creator ON assistant_private.assistant_help_packs(created_by);
CREATE INDEX assistant_help_validator ON assistant_private.assistant_help_packs(validated_by);

-- Receipt metadata only: no conversation or duplicated hint/explanation text.
-- revision_key is pack UUID or the explicitly bound Louise legacy contract.
CREATE TABLE assistant_private.assistant_help_progress (
 learner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
 exercise_id uuid NOT NULL REFERENCES public.exercices(id) ON DELETE RESTRICT,
 revision_key text NOT NULL,
 activity_key text NOT NULL,
 item_id text NOT NULL,
 delivered_level smallint NOT NULL DEFAULT 0 CHECK(delivered_level BETWEEN 0 AND 3),
 receipts jsonb NOT NULL DEFAULT '{}' CHECK(jsonb_typeof(receipts)='object'),
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(learner_id,exercise_id,revision_key,activity_key,item_id)
);
CREATE INDEX assistant_help_progress_exercise ON assistant_private.assistant_help_progress(exercise_id);
ALTER TABLE assistant_private.assistant_help_packs ENABLE ROW LEVEL SECURITY;
ALTER TABLE assistant_private.assistant_help_packs FORCE ROW LEVEL SECURITY;
ALTER TABLE assistant_private.assistant_help_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE assistant_private.assistant_help_progress FORCE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA assistant_private FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION assistant_private.norm(t text) RETURNS text LANGUAGE sql IMMUTABLE
 SET search_path=pg_catalog AS $$
 SELECT lower(translate(coalesce(t,''),'àâäéèêëîïôöùûüçÀÂÄÉÈÊËÎÏÔÖÙÛÜÇ','aaaeeeeiioouuucAAAEEEEIIOOUUUC'))
$$;
CREATE FUNCTION assistant_private.keys_exact(v jsonb, expected text[], field text) RETURNS void
 LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
 IF jsonb_typeof(v) IS DISTINCT FROM 'object' OR
    (SELECT array_agg(k ORDER BY k) FROM jsonb_object_keys(v) k) IS DISTINCT FROM
    (SELECT array_agg(k ORDER BY k) FROM unnest(expected) k) THEN
   RAISE EXCEPTION USING MESSAGE='invalid_help_body', DETAIL=field;
 END IF;
END $$;
CREATE FUNCTION assistant_private.check_text(v jsonb, lim integer, field text) RETURNS void
 LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
 IF jsonb_typeof(v) IS DISTINCT FROM 'string' OR length(btrim(v#>>'{}')) NOT BETWEEN 1 AND lim THEN
  RAISE EXCEPTION USING MESSAGE='invalid_help_body',DETAIL=field;
 END IF;
END $$;
CREATE FUNCTION assistant_private.items(e jsonb) RETURNS jsonb LANGUAGE sql IMMUTABLE
 SET search_path=pg_catalog AS $$
 SELECT CASE WHEN jsonb_typeof(e#>'{contenu,items}')='array' AND jsonb_array_length(e#>'{contenu,items}')>0
 THEN (SELECT jsonb_agg(value || jsonb_build_object('id',coalesce(nullif(value->>'id',''),'item-'||ordinality)) ORDER BY ordinality)
       FROM jsonb_array_elements(e#>'{contenu,items}') WITH ORDINALITY)
 ELSE jsonb_build_array(jsonb_build_object('id','exercise','instruction',e->>'consigne','justification',e#>>'{contenu,correction}')) END
$$;
CREATE FUNCTION assistant_private.audio(e jsonb) RETURNS jsonb LANGUAGE sql IMMUTABLE
 SET search_path=pg_catalog AS $$
 SELECT jsonb_build_object('max_listens',coalesce(e#>'{contenu,metadata,level_contract,audio_policy,max_listens}',e->'nombre_ecoutes_max','null'::jsonb))
$$;
CREATE FUNCTION assistant_private.version(e jsonb) RETURNS text LANGUAGE sql IMMUTABLE
 SET search_path=pg_catalog AS $$
 SELECT 'sha256:'||encode(sha256(convert_to(jsonb_build_object(
 'titre',e->'titre','consigne',e->'consigne','competence',e->'competence',
 'format',e->'format','niveau_vise',e->'niveau_vise','contenu',e->'contenu',
 'audio',assistant_private.audio(e),'transcription_verrouillee',e->'transcription_verrouillee',
 'outils_aide',e->'outils_aide','animation_guide',e->'animation_guide')::text,'UTF8')),'hex')
$$;
CREATE FUNCTION assistant_private.check_leak(t text, item jsonb, forbidden jsonb, field text) RETURNS void
 LANGUAGE plpgsql SET search_path=pg_catalog AS $$
DECLARE n text:=assistant_private.norm(t); c jsonb; token text; wrong text; instruction text; candidates jsonb;
BEGIN
 candidates:=item->'choices';
 IF jsonb_typeof(candidates) IS DISTINCT FROM 'array' THEN
  SELECT coalesce(jsonb_agg(jsonb_build_object('text',coalesce(value->>'text',value->>'label',value#>>'{}'),
   'is_correct',coalesce(item->>'bonne_reponse',item->>'answer') IS NULL OR
     coalesce(value->>'text',value->>'label',value#>>'{}')=coalesce(item->>'bonne_reponse',item->>'answer') OR
     (ordinality-1)::text=coalesce(item->>'bonne_reponse',item->>'answer') OR ordinality::text=coalesce(item->>'bonne_reponse',item->>'answer'))),'[]') INTO candidates
   FROM jsonb_array_elements(CASE WHEN jsonb_typeof(item->'options')='array' THEN item->'options' ELSE '[]'::jsonb END) WITH ORDINALITY;
 END IF;
 IF n ~ '(bonne reponse|reponse correcte|la reponse est|elimin|ecart|option[[:space:]]+[a-d1-9]|reponse[[:space:]]+[a-d1-9]([[:space:][:punct:]]|$)|choisis[[:space:]]+la|coche[[:space:]]+la)' THEN
  RAISE EXCEPTION USING MESSAGE='help_leak',DETAIL=field;
 END IF;
 IF length(item->>'justification')>0 AND
   (position(assistant_private.norm(item->>'justification') IN n)>0 OR
    (length(n)>20 AND position(n IN assistant_private.norm(item->>'justification'))>0)) THEN
  RAISE EXCEPTION USING MESSAGE='help_leak',DETAIL=field;
 END IF;
 FOR token IN SELECT assistant_private.norm(value) FROM jsonb_array_elements_text(forbidden) LOOP
  IF length(token)>0 AND position(token IN n)>0 THEN RAISE EXCEPTION USING MESSAGE='help_leak',DETAIL=field; END IF;
 END LOOP;
 SELECT string_agg(assistant_private.norm(value->>'text'),' ') INTO wrong
 FROM jsonb_array_elements(candidates) WHERE value->>'is_correct' IS DISTINCT FROM 'true';
 instruction:=assistant_private.norm(item->>'instruction');
 FOR c IN SELECT value FROM jsonb_array_elements(candidates) WHERE value->>'is_correct'='true' LOOP
  IF length(c->>'text')>0 AND position(assistant_private.norm(c->>'text') IN n)>0 THEN
   RAISE EXCEPTION USING MESSAGE='help_leak',DETAIL=field;
  END IF;
  FOR token IN SELECT regexp_split_to_table(assistant_private.norm(c->>'text'),'[^a-z0-9]+') LOOP
   IF length(token)>=2 AND position(token IN coalesce(wrong,''))=0 AND position(token IN instruction)=0
      AND token <> ALL(ARRAY['de','la','le','un','une','en','au','aux','du','des','les','et','ou','il','ne','se','ce','sa','son','ses','qui','que','est','par','sur','avec','dans','pour','plus','moins','cette','elle','vous','nous','sont','etre','faire'])
      AND token=ANY(regexp_split_to_array(n,'[^a-z0-9]+')) THEN
     RAISE EXCEPTION USING MESSAGE='help_leak',DETAIL=field;
   END IF;
  END LOOP;
 END LOOP;
 -- Older editor representation: reject answer text as well.
 token:=assistant_private.norm(coalesce(item->>'bonne_reponse',item->>'answer',''));
 IF length(token)>0 AND position(token IN n)>0 THEN RAISE EXCEPTION USING MESSAGE='help_leak',DETAIL=field; END IF;
END $$;
CREATE FUNCTION assistant_private.check_body(b jsonb,e jsonb) RETURNS void LANGUAGE plpgsql
 SET search_path=pg_catalog AS $$
DECLARE i jsonb; h jsonb; v jsonb; target jsonb; items jsonb:=assistant_private.items(e); pos integer:=0; field text;
BEGIN
 PERFORM assistant_private.keys_exact(b,ARRAY['student_objective','simplified_instruction','audio_rules','items'],'body');
 PERFORM assistant_private.check_text(b->'student_objective',500,'student_objective');
 PERFORM assistant_private.check_text(b->'simplified_instruction',1000,'simplified_instruction');
 PERFORM assistant_private.keys_exact(b->'audio_rules',ARRAY['max_listens'],'audio_rules');
 IF b->'audio_rules' IS DISTINCT FROM assistant_private.audio(e) THEN RAISE EXCEPTION USING MESSAGE='invalid_help_body',DETAIL='audio_rules'; END IF;
 IF jsonb_typeof(b->'items') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'invalid_help_body'; END IF;
 IF jsonb_array_length(b->'items') NOT BETWEEN 1 AND 100 OR jsonb_array_length(b->'items')<>jsonb_array_length(items) THEN RAISE EXCEPTION 'invalid_help_body'; END IF;
 IF (SELECT count(DISTINCT value->>'id') FROM jsonb_array_elements(items))<>jsonb_array_length(items) THEN RAISE EXCEPTION 'ambiguous_exercise_items'; END IF;
 FOR i IN SELECT value FROM jsonb_array_elements(b->'items') LOOP
  field:='items.'||pos; target:=items->pos;
  PERFORM assistant_private.keys_exact(i,ARRAY['item_id','hints','common_errors','explanation','forbidden_reveals'],field);
  IF i->>'item_id' IS DISTINCT FROM target->>'id' THEN RAISE EXCEPTION USING MESSAGE='invalid_help_body',DETAIL=field||'.item_id'; END IF;
  PERFORM assistant_private.check_text(i->'item_id',200,field||'.item_id');
  PERFORM assistant_private.check_text(i->'explanation',2000,field||'.explanation');
  IF jsonb_typeof(i->'forbidden_reveals') IS DISTINCT FROM 'array' OR jsonb_typeof(i->'common_errors') IS DISTINCT FROM 'array' OR jsonb_typeof(i->'hints') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'invalid_help_body'; END IF;
  IF jsonb_array_length(i->'hints')<>3 OR jsonb_array_length(i->'common_errors') NOT BETWEEN 1 AND 10 OR jsonb_array_length(i->'forbidden_reveals')>50 THEN RAISE EXCEPTION 'invalid_help_body'; END IF;
  FOR v IN SELECT value FROM jsonb_array_elements(i->'forbidden_reveals') LOOP PERFORM assistant_private.check_text(v,200,field||'.forbidden_reveals'); END LOOP;
  FOR h IN SELECT value FROM jsonb_array_elements(i->'hints') LOOP
   PERFORM assistant_private.keys_exact(h,ARRAY['level','text'],field||'.hints');
   PERFORM assistant_private.check_text(h->'text',220,field||'.hints');
   PERFORM assistant_private.check_leak(h->>'text',target,i->'forbidden_reveals',field||'.hints');
  END LOOP;
  IF (SELECT jsonb_agg(value->'level' ORDER BY ordinality) FROM jsonb_array_elements(i->'hints') WITH ORDINALITY) IS DISTINCT FROM '[1,2,3]'::jsonb THEN RAISE EXCEPTION 'invalid_help_body'; END IF;
  FOR v IN SELECT value FROM jsonb_array_elements(i->'common_errors') LOOP
   PERFORM assistant_private.check_text(v,300,field||'.common_errors');
   PERFORM assistant_private.check_leak(v#>>'{}',target,i->'forbidden_reveals',field||'.common_errors');
  END LOOP;
  PERFORM assistant_private.check_leak(b->>'student_objective',target,i->'forbidden_reveals','student_objective');
  PERFORM assistant_private.check_leak(b->>'simplified_instruction',target,i->'forbidden_reveals','simplified_instruction');
  pos:=pos+1;
 END LOOP;
END $$;

-- All mutations lock the exercise first; publication/content writes use its row lock too.
CREATE FUNCTION assistant_private.teacher(exercise uuid) RETURNS jsonb LANGUAGE plpgsql
 SET search_path=pg_catalog AS $$
DECLARE e jsonb;
BEGIN
 IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(),'formateur'::public.app_role) THEN RAISE EXCEPTION 'help_forbidden'; END IF;
 SELECT to_jsonb(x) INTO e FROM public.exercices x WHERE id=exercise FOR UPDATE;
 IF e IS NULL OR e->>'formateur_id'<>auth.uid()::text THEN RAISE EXCEPTION 'help_forbidden'; END IF;
 RETURN e;
END $$;
CREATE FUNCTION assistant_private.immutable_pack() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
 IF OLD.status IN ('validated','archived') AND
   (NEW.status<>'archived' OR OLD.status='archived' OR
    (to_jsonb(NEW)-ARRAY['status','archived_at','updated_at']) IS DISTINCT FROM (to_jsonb(OLD)-ARRAY['status','archived_at','updated_at'])) THEN
   RAISE EXCEPTION 'help_revision_immutable';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER assistant_help_immutable BEFORE UPDATE ON assistant_private.assistant_help_packs
 FOR EACH ROW EXECUTE FUNCTION assistant_private.immutable_pack();

-- SECURITY DEFINER is required to access private tables without granting table access.
-- Entrypoints authenticate and authorise; helpers have no client EXECUTE grants.
CREATE FUNCTION public.assistant_help_save_draft(p_exercise_id uuid,p_body jsonb,p_pack_id uuid DEFAULT NULL)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE e jsonb; pack assistant_private.assistant_help_packs; n integer;
BEGIN
 e:=assistant_private.teacher(p_exercise_id);
 PERFORM assistant_private.check_body(p_body,e);
 IF p_pack_id IS NOT NULL THEN
  SELECT * INTO pack FROM assistant_private.assistant_help_packs WHERE id=p_pack_id AND exercise_id=p_exercise_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'help_forbidden'; END IF;
 END IF;
 IF pack.status='draft' THEN
  UPDATE assistant_private.assistant_help_packs SET body=p_body,updated_at=clock_timestamp(),
   exercise_content_version=assistant_private.version(e),source_id=nullif(e#>>'{contenu,metadata,source_id}','')::uuid,
   facts_hash=nullif(e#>>'{contenu,metadata,facts_hash}','') WHERE id=pack.id RETURNING * INTO pack;
 ELSE
  SELECT coalesce(max(revision),0)+1 INTO n FROM assistant_private.assistant_help_packs WHERE exercise_id=p_exercise_id;
  INSERT INTO assistant_private.assistant_help_packs(exercise_id,revision,body,created_by,exercise_content_version,source_id,facts_hash)
  VALUES(p_exercise_id,n,p_body,auth.uid(),assistant_private.version(e),nullif(e#>>'{contenu,metadata,source_id}','')::uuid,nullif(e#>>'{contenu,metadata,facts_hash}','')) RETURNING * INTO pack;
 END IF;
 RETURN to_jsonb(pack);
END $$;
CREATE FUNCTION public.assistant_help_read(p_exercise_id uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE e jsonb; packs jsonb; binding jsonb; source_stale boolean:=false;
BEGIN
 e:=assistant_private.teacher(p_exercise_id);
 BEGIN binding:=assistant_private.binding(e,false); EXCEPTION WHEN OTHERS THEN source_stale:=true; END;
 SELECT coalesce(jsonb_agg(to_jsonb(p)||jsonb_build_object('stale',source_stale OR p.exercise_content_version<>assistant_private.version(e) OR p.source_id::text IS DISTINCT FROM binding->>'source_id' OR p.facts_hash IS DISTINCT FROM binding->>'facts_hash') ORDER BY revision DESC),'[]') INTO packs
 FROM assistant_private.assistant_help_packs p WHERE exercise_id=p_exercise_id;
 RETURN jsonb_build_object('packs',packs,'audio_rules',assistant_private.audio(e),'items',
   (SELECT jsonb_agg(jsonb_build_object('item_id',value->>'id')) FROM jsonb_array_elements(assistant_private.items(e))));
END $$;
CREATE FUNCTION assistant_private.binding(e jsonb, require_published boolean) RETURNS jsonb
 LANGUAGE plpgsql SET search_path=pg_catalog AS $$
DECLARE f public.differentiation_families; s public.pedagogical_sources; src text; hash text; i jsonb; sealed jsonb; matches integer;
BEGIN
 SELECT * INTO f FROM public.differentiation_families WHERE published_exercise_id=(e->>'id')::uuid FOR SHARE;
 IF (SELECT count(*) FROM public.differentiation_families WHERE published_exercise_id=(e->>'id')::uuid)>1 THEN RAISE EXCEPTION 'ambiguous_publication'; END IF;
 src:=nullif(e#>>'{contenu,metadata,source_id}',''); hash:=nullif(e#>>'{contenu,metadata,facts_hash}','');
 IF f.id IS NULL AND src IS NULL AND hash IS NULL THEN
  IF require_published AND e->>'statut' IS DISTINCT FROM 'published' THEN RAISE EXCEPTION 'exercise_not_published'; END IF;
  RETURN jsonb_build_object('source_id',NULL,'facts_hash',NULL);
 END IF;
 IF f.id IS NULL OR src IS DISTINCT FROM f.source_id::text OR hash IS DISTINCT FROM f.payload#>>'{facts,facts_hash}'
 OR (require_published AND f.review_status IS DISTINCT FROM 'published') THEN RAISE EXCEPTION 'source_not_validated'; END IF;
 SELECT * INTO s FROM public.pedagogical_sources WHERE id=f.source_id FOR SHARE;
 IF s.id IS NULL OR s.status IS DISTINCT FROM 'analyzed' OR coalesce(s.review_status,'') NOT IN ('utilisable','valide')
 OR hash IS NULL OR hash !~ '^sha256:[0-9a-f]{64}$' OR s.content_hash IS NULL OR s.content_hash !~ '^sha256:[0-9a-f]{64}$'
 OR f.source_content_hash IS DISTINCT FROM s.content_hash
 OR e#>>'{contenu,metadata,source_content_hash}' IS DISTINCT FROM s.content_hash
 OR e#>>'{contenu,metadata,source_stale}'='true'
 OR (e#>>'{contenu,audio,source_id}' IS NOT NULL AND e#>>'{contenu,audio,source_id}'<>src)
 OR (e#>>'{contenu,audio,source_content_hash}' IS NOT NULL AND e#>>'{contenu,audio,source_content_hash}'<>s.content_hash) THEN RAISE EXCEPTION 'source_not_validated'; END IF;
 FOR i IN SELECT value FROM jsonb_array_elements(assistant_private.items(e)) LOOP
  SELECT count(*),jsonb_agg(value)->0 INTO matches,sealed FROM jsonb_array_elements(coalesce(f.payload#>ARRAY['variants',e->>'niveau_vise','exercise','items'],'[]')) WHERE value->>'id'=i->>'id';
  IF matches<>1 OR (i->'instruction') IS DISTINCT FROM (sealed->'instruction') OR (i->'type') IS DISTINCT FROM (sealed->'type')
  OR (i->'choices') IS DISTINCT FROM (sealed->'choices') OR (i->'justification') IS DISTINCT FROM (sealed->'justification')
  OR (i->'fact_refs') IS DISTINCT FROM (sealed->'fact_refs') THEN RAISE EXCEPTION 'unvalidated_item'; END IF;
 END LOOP;
 RETURN jsonb_build_object('source_id',src,'facts_hash',hash);
END $$;

CREATE FUNCTION public.assistant_help_validate(p_exercise_id uuid,p_pack_id uuid) RETURNS jsonb
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE e jsonb; p assistant_private.assistant_help_packs; binding jsonb;
BEGIN
 e:=assistant_private.teacher(p_exercise_id); binding:=assistant_private.binding(e,false);
 SELECT * INTO p FROM assistant_private.assistant_help_packs WHERE id=p_pack_id AND exercise_id=p_exercise_id FOR UPDATE;
 IF NOT FOUND OR p.status<>'draft' THEN RAISE EXCEPTION 'help_draft_required'; END IF;
 IF p.exercise_content_version<>assistant_private.version(e) OR p.source_id::text IS DISTINCT FROM binding->>'source_id' OR p.facts_hash IS DISTINCT FROM binding->>'facts_hash' THEN RAISE EXCEPTION 'help_stale'; END IF;
 PERFORM assistant_private.check_body(p.body,e);
 UPDATE assistant_private.assistant_help_packs SET status='archived',archived_at=clock_timestamp(),updated_at=clock_timestamp() WHERE exercise_id=p_exercise_id AND status='validated';
 UPDATE assistant_private.assistant_help_packs SET status='validated',validated_by=auth.uid(),validated_at=clock_timestamp(),updated_at=clock_timestamp() WHERE id=p_pack_id RETURNING * INTO p;
 RETURN to_jsonb(p);
END $$;
CREATE FUNCTION public.assistant_help_archive(p_exercise_id uuid,p_pack_id uuid) RETURNS jsonb
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE p assistant_private.assistant_help_packs;
BEGIN
 PERFORM assistant_private.teacher(p_exercise_id);
 SELECT * INTO p FROM assistant_private.assistant_help_packs WHERE id=p_pack_id AND exercise_id=p_exercise_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'help_forbidden'; END IF;
 IF p.status<>'archived' THEN
  UPDATE assistant_private.assistant_help_packs SET status='archived',archived_at=clock_timestamp(),updated_at=clock_timestamp() WHERE id=p_pack_id RETURNING * INTO p;
 END IF;
 RETURN to_jsonb(p);
END $$;

CREATE FUNCTION assistant_private.learner_context(e jsonb,devoir uuid,session uuid) RETURNS jsonb
 LANGUAGE plpgsql SET search_path=pg_catalog AS $$
DECLARE uid uuid:=auth.uid(); d public.devoirs; se public.sessions; link record; individual boolean:=false;
 mode text:='entrainement'; submitted boolean:=false; released boolean:=false; result record; attempt record;
 profile jsonb; group_level text; learner_level text; activity text;
BEGIN
 IF uid IS NULL OR NOT public.has_role(uid,'eleve'::public.app_role) THEN RAISE EXCEPTION 'help_forbidden'; END IF;
 IF (devoir IS NULL)=(session IS NULL) THEN RAISE EXCEPTION 'invalid_help_context'; END IF;
 IF devoir IS NOT NULL THEN
  SELECT * INTO d FROM public.devoirs WHERE id=devoir AND eleve_id=uid AND exercice_id=(e->>'id')::uuid FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'not_assigned'; END IF;
  IF d.contexte NOT IN ('devoir','entrainement','seance','evaluation') OR d.contexte IS NULL THEN RAISE EXCEPTION 'mode_unknown'; END IF;
  mode:=CASE WHEN d.contexte='seance' THEN 'entrainement' ELSE d.contexte END;
  session:=d.session_id; activity:='devoir:'||d.id;
  FOR result IN SELECT * FROM public.resultats WHERE devoir_id=d.id AND eleve_id=uid AND exercice_id=(e->>'id')::uuid ORDER BY created_at DESC FOR SHARE LOOP
   submitted:=true; released:=result.correction_released_at IS NOT NULL; EXIT;
  END LOOP;
 ELSE activity:='session:'||session; END IF;
 IF session IS NOT NULL THEN
  SELECT * INTO se FROM public.sessions WHERE id=session FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'not_assigned'; END IF;
  PERFORM 1 FROM public.group_members WHERE group_id=se.group_id AND eleve_id=uid FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'not_assigned'; END IF;
  IF devoir IS NULL THEN
   -- Individual and common assignments cannot override a stricter evaluation link.
   FOR link IN SELECT * FROM public.session_exercices WHERE session_id=session AND exercice_id=(e->>'id')::uuid AND is_sent AND (eleve_id=uid OR eleve_id IS NULL) FOR SHARE LOOP
    individual:=individual OR link.eleve_id=uid;
    IF link.bloc IN ('evaluation','diagnostic','test') THEN mode:='evaluation';
    ELSIF link.bloc NOT IN ('core','retrospective','entrainement','consolidation','remediation','bonus') OR link.bloc IS NULL THEN RAISE EXCEPTION 'mode_unknown'; END IF;
   END LOOP;
   IF NOT FOUND THEN
    SELECT l.* INTO link FROM public.session_document_links l JOIN public.training_sessions t ON t.code=l.session_code
     WHERE t.id=se.training_session_id AND l.linked_id=(e->>'id')::uuid AND l.linked_type='exercise' AND l.audience IN ('apprenant','both') AND (l.eleve_id=uid OR l.eleve_id IS NULL)
     ORDER BY l.eleve_id NULLS LAST LIMIT 1 FOR SHARE OF l,t;
    IF NOT FOUND THEN RAISE EXCEPTION 'not_assigned'; END IF;
    individual:=link.eleve_id=uid;
   END IF;
   SELECT to_jsonb(p) INTO profile FROM public.profils_eleves p WHERE eleve_id=uid FOR SHARE;
   SELECT niveau::text INTO group_level FROM public.groups WHERE id=se.group_id FOR SHARE;
   learner_level:=coalesce(nullif(profile->>('niveau_'||lower(e->>'competence')),''),nullif(profile->>'niveau_actuel',''),group_level);
   IF NOT coalesce(individual,false) AND learner_level IS NOT NULL AND learner_level<>e->>'niveau_vise' THEN RAISE EXCEPTION 'level_not_assigned'; END IF;
   -- A new client-created attempt does not reset the session-wide help budget.
   FOR attempt IN SELECT * FROM public.exercise_attempts WHERE session_id=session AND learner_id=uid AND exercise_id=(e->>'id')::uuid ORDER BY created_at DESC FOR SHARE LOOP
    submitted:=attempt.status='completed' AND attempt.completed_at IS NOT NULL;
    released:=submitted AND attempt.correction_released_at IS NOT NULL; EXIT;
   END LOOP;
  END IF;
 END IF;
 -- Prevent an evaluation-start phantom between the check and the projection.
 LOCK TABLE public.test_sessions IN SHARE MODE;
 IF EXISTS(SELECT 1 FROM public.test_sessions WHERE apprenant_id=uid AND statut='en_cours') THEN mode:='evaluation'; END IF;
 RETURN jsonb_build_object('mode',mode,'submitted',submitted,'released',released,'activity',activity);
END $$;

CREATE FUNCTION public.assistant_help_deliver(p_exercise_id uuid,p_devoir_id uuid,p_session_id uuid,p_item_index integer,p_action text,p_request_id uuid)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE uid uuid:=auth.uid(); e jsonb; ctx jsonb; binding jsonb; item jsonb; p assistant_private.assistant_help_packs;
 progress assistant_private.assistant_help_progress; revision text; legacy boolean:=false; receipt jsonb; prior jsonb;
 signature jsonb; level integer:=0; txt text; reason text; allowed boolean:=false; help_item jsonb;
 fallback text:='Cette aide pédagogique n’a pas encore été validée par votre professeur.';
BEGIN
 IF uid IS NULL OR NOT public.has_role(uid,'eleve'::public.app_role) THEN RAISE EXCEPTION 'help_forbidden'; END IF;
 IF p_request_id IS NULL OR p_action IS NULL OR p_action NOT IN ('hint','instruction','objective','common_errors','explanation') OR p_item_index IS NULL OR p_item_index<0 THEN RAISE EXCEPTION 'invalid_help_request'; END IF;
 -- Serialises request-id reuse across items/activities/revisions for one learner.
 PERFORM pg_advisory_xact_lock(hashtextextended('assistant-help:'||uid,0));
 SELECT to_jsonb(x) INTO e FROM public.exercices x WHERE id=p_exercise_id FOR SHARE;
 IF e IS NULL THEN RAISE EXCEPTION 'not_assigned'; END IF;
 ctx:=assistant_private.learner_context(e,p_devoir_id,p_session_id);
 binding:=assistant_private.binding(e,true);
 item:=assistant_private.items(e)->p_item_index;
 IF item IS NULL THEN RAISE EXCEPTION 'item_unavailable'; END IF;
 signature:=jsonb_build_object('exercise',p_exercise_id,'activity',ctx->>'activity','item',item->>'id','action',p_action);
 SELECT receipts->p_request_id::text INTO prior FROM assistant_private.assistant_help_progress
  WHERE learner_id=uid AND receipts ? p_request_id::text;
 IF prior IS NOT NULL AND prior->'signature' IS DISTINCT FROM signature THEN RAISE EXCEPTION 'request_id_reused'; END IF;
 SELECT * INTO p FROM assistant_private.assistant_help_packs WHERE exercise_id=p_exercise_id AND status='validated' FOR SHARE;
 IF p.id IS NOT NULL AND (p.exercise_content_version<>assistant_private.version(e) OR p.source_id::text IS DISTINCT FROM binding->>'source_id' OR p.facts_hash IS DISTINCT FROM binding->>'facts_hash') THEN
  RETURN jsonb_build_object('allowed',false,'text',fallback,'reason','stale_help');
 END IF;
 -- Legacy approval is only for the existing Louise hints. Text lives in the bank,
 -- never copied into SQL. Any authored revision disables legacy fallback.
 legacy:=p.id IS NULL AND NOT EXISTS(SELECT 1 FROM assistant_private.assistant_help_packs WHERE exercise_id=p_exercise_id)
 AND p_exercise_id IN ('62b06150-7942-4c41-bab9-fdba0a4d852c','972e14a8-9fe1-4f3d-93d1-9a8280028c91','bcbcef25-7dcf-4e35-97dd-1fb641ab9815','cb06e39a-e914-4729-8ce4-893e7f8faeaf')
 AND binding->>'source_id'='4a0e8321-9ece-42d7-bf76-8825b1e65e79'
 AND binding->>'facts_hash'='sha256:4fd8d5565ba8cedeb8fa0d9bbf20451dece02b4c83157f4303433398ba03f5a5';
 revision:=coalesce(p.id::text,CASE WHEN legacy THEN 'louise-hints-v1' ELSE 'unavailable' END);
 IF prior IS NOT NULL AND prior->>'revision'<>revision THEN RAISE EXCEPTION 'request_id_reused'; END IF;
 INSERT INTO assistant_private.assistant_help_progress(learner_id,exercise_id,revision_key,activity_key,item_id)
 VALUES(uid,p_exercise_id,revision,ctx->>'activity',item->>'id') ON CONFLICT DO NOTHING;
 SELECT * INTO progress FROM assistant_private.assistant_help_progress WHERE learner_id=uid AND exercise_id=p_exercise_id AND revision_key=revision AND activity_key=ctx->>'activity' AND item_id=item->>'id' FOR UPDATE;
 help_item:=p.body->'items'->p_item_index;
 IF ctx->>'mode'='evaluation' THEN reason:='evaluation';
 ELSIF p.id IS NULL AND (NOT legacy OR p_action<>'hint') THEN reason:='no_validated_help';
 ELSIF p_action='explanation' AND (ctx->>'submitted'<>'true' OR ctx->>'released'<>'true') THEN reason:='correction_unreleased';
 ELSIF p_action='hint' THEN
  level:=CASE WHEN prior IS NOT NULL THEN (prior->>'level')::integer ELSE progress.delivered_level+1 END;
  IF level>(CASE WHEN ctx->>'mode'='devoir' THEN 1 ELSE 3 END) THEN reason:='hint_limit'; ELSE allowed:=true; END IF;
 ELSE allowed:=true;
 END IF;
 IF prior IS NOT NULL THEN
  -- Recheck current authorisation before replaying an immutable successful receipt.
  IF prior->>'allowed'='false' THEN allowed:=false; reason:=prior->>'reason'; END IF;
 ELSE
  IF (SELECT count(*) FROM jsonb_object_keys(progress.receipts))>=1000 THEN RAISE EXCEPTION 'help_receipt_limit'; END IF;
  receipt:=jsonb_build_object('signature',signature,'revision',revision,'level',level,'allowed',allowed,'reason',reason,'request_id',p_request_id);
  UPDATE assistant_private.assistant_help_progress SET
   delivered_level=CASE WHEN allowed AND p_action='hint' THEN level ELSE delivered_level END,
   receipts=receipts||jsonb_build_object(p_request_id::text,receipt),updated_at=clock_timestamp()
   WHERE learner_id=uid AND exercise_id=p_exercise_id AND revision_key=revision AND activity_key=ctx->>'activity' AND item_id=item->>'id';
 END IF;
 IF NOT allowed THEN RETURN jsonb_build_object('allowed',false,'text',CASE reason WHEN 'hint_limit' THEN 'Aucun indice supplémentaire autorisé pour cette activité.' WHEN 'evaluation' THEN 'Pendant l’évaluation, seule l’aide technique et la navigation sont disponibles.' WHEN 'correction_unreleased' THEN 'L’explication est disponible après remise et libération de la correction.' ELSE fallback END,'reason',reason,'request_id',p_request_id); END IF;
 IF legacy THEN RETURN jsonb_build_object('allowed',true,'legacy','louise-hints-v1','level',level,'item_id',item->>'id','request_id',p_request_id); END IF;
 txt:=CASE p_action WHEN 'hint' THEN help_item->'hints'->(level-1)->>'text' WHEN 'instruction' THEN p.body->>'simplified_instruction'
 WHEN 'objective' THEN p.body->>'student_objective' WHEN 'common_errors' THEN (SELECT string_agg(value,E'\n') FROM jsonb_array_elements_text(help_item->'common_errors')) WHEN 'explanation' THEN help_item->>'explanation' END;
 RETURN jsonb_build_object('allowed',true,'text',txt,'level',level,'request_id',p_request_id);
END $$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA assistant_private FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.assistant_help_validate(uuid,uuid),public.assistant_help_archive(uuid,uuid),public.assistant_help_deliver(uuid,uuid,uuid,integer,text,uuid) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.assistant_help_validate(uuid,uuid),public.assistant_help_archive(uuid,uuid),public.assistant_help_deliver(uuid,uuid,uuid,integer,text,uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.assistant_help_save_draft(uuid,jsonb,uuid),public.assistant_help_read(uuid) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.assistant_help_save_draft(uuid,jsonb,uuid),public.assistant_help_read(uuid) TO authenticated;
COMMIT;
