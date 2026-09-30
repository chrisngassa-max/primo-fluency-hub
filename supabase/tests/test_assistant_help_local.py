"""Run only on a new, network-less disposable local Docker PostgreSQL.
No connection URL, project ref, .env or secrets read. Requires Docker Desktop.
"""
import concurrent.futures
import copy
import json
import os
from pathlib import Path
import subprocess
import time
import uuid

ROOT = Path(__file__).resolve().parents[2]
DOCKER = str(Path(os.environ['LOCALAPPDATA']) / 'Programs/DockerDesktop/resources/bin/docker.exe')
NAME = 'captcf-help-test-' + uuid.uuid4().hex[:12]
LOG = ROOT / '.local-security-evidence' / NAME
LOG.mkdir(parents=True)
MIGRATION = ROOT / 'supabase/migrations/20260930190810_assistant_help_v1_private_storage.sql'
OWNER = '10000000-0000-4000-8000-000000000001'
OTHER = '10000000-0000-4000-8000-000000000002'
LEARNER = '10000000-0000-4000-8000-000000000003'
EXERCISE = '20000000-0000-4000-8000-000000000001'
ACTIVITY = '30000000-0000-4000-8000-000000000001'

def docker(*args, input=None, check=True):
    p = subprocess.run([DOCKER, '--context', 'desktop-linux', *args], input=input,
                       encoding='utf-8', capture_output=True)
    if check and p.returncode:
        raise AssertionError(p.stderr + p.stdout)
    return p

def sql(query, uid=None, role=None, error=None):
    prefix = 'BEGIN;'
    if role or uid:
        prefix += 'SET LOCAL ROLE ' + (role or 'authenticated') + ';'
    if uid:
        prefix += "SELECT set_config('request.jwt.claim.sub'," + q(uid) + ',true);'
    p = docker('exec', '-i', NAME, 'psql', '-X', '-qAt', '-v', 'ON_ERROR_STOP=1',
               '-U', 'postgres', '-d', 'captcf_help_test', input=prefix+query+';COMMIT;', check=False)
    if error:
        assert p.returncode and error in p.stderr, (error, p.stdout, p.stderr)
        return None
    assert p.returncode == 0, p.stderr
    lines = [v for v in p.stdout.splitlines() if v and v != uid]
    return lines[-1] if lines else ''

def q(value):
    return "'" + str(value).replace("'", "''") + "'"

BODY = {'student_objective': 'Repérer une information dans le document.',
        'simplified_instruction': 'Lis la question puis compare les propositions.',
        'audio_rules': {'max_listens': None},
        'items': [{'item_id': 'q1', 'hints': [
            {'level': 1, 'text': 'Repère le passage utile.'},
            {'level': 2, 'text': 'Compare les informations entendues.'},
            {'level': 3, 'text': 'Vérifie la cohérence de ton choix.'}],
            'common_errors': ['Ne confonds pas les personnes.'],
            'explanation': 'Le document indique un trajet en bicyclette.',
            'forbidden_reveals': ['bicyclette']} ]}

def save(body=BODY, pack=None, uid=OWNER):
    return json.loads(sql('SELECT public.assistant_help_save_draft('+q(EXERCISE)+'::uuid,'+
                          q(json.dumps(body,ensure_ascii=False))+'::jsonb,'+
                          (q(pack)+'::uuid' if pack else 'NULL')+')', uid))

def deliver(action='hint', request=None, uid=LEARNER, error=None):
    query = 'SELECT public.assistant_help_deliver('+q(EXERCISE)+'::uuid,'+q(ACTIVITY)+"::uuid,NULL,0,"+q(action)+','+q(request or str(uuid.uuid4()))+'::uuid)'
    result = sql(query, uid, error=error)
    return json.loads(result) if result else None

def validate(pack):
    return json.loads(sql('SELECT public.assistant_help_validate('+q(EXERCISE)+'::uuid,'+q(pack['id'])+'::uuid)',OWNER))

def mode(value):
    sql('UPDATE public.devoirs SET contexte='+q(value)+' WHERE id='+q(ACTIVITY)+'::uuid')

def reset_progress():
    sql('TRUNCATE assistant_private.assistant_help_progress')

def main():
    endpoint = docker('context','inspect','desktop-linux','--format','{{.Endpoints.docker.Host}}').stdout.strip()
    assert endpoint.startswith('npipe://'), 'LOCAL_DOCKER_REQUIRED'
    docker('run','-d','--name',NAME,'--label','captcf.help-local=true','--network','none',
           '--mount','type=tmpfs,destination=/var/lib/postgresql/data',
           '-e','POSTGRES_HOST_AUTH_METHOD=trust','-e','POSTGRES_DB=captcf_help_test','postgres:17-bookworm')
    try:
        for _ in range(40):
            if docker('exec',NAME,'pg_isready','-U','postgres',check=False).returncode == 0: break
            time.sleep(.5)
        sql((ROOT / 'supabase/tests/assistant_help_schema.sql').read_text(encoding='utf-8'))
        sql(MIGRATION.read_text(encoding='utf-8-sig'))
        sql(f"INSERT INTO auth.users VALUES ('{OWNER}'),('{OTHER}'),('{LEARNER}');"
            f"INSERT INTO public.user_roles VALUES ('{OWNER}','formateur'),('{OTHER}','formateur'),('{LEARNER}','eleve');"
            f"INSERT INTO public.exercices VALUES ('{EXERCISE}','{OWNER}','LOCAL','Lis et choisis.','CE','qcm','A2',"
            +q(json.dumps({'items':[{'id':'q1','instruction':'Comment voyage la personne ?',
                 'choices':[{'id':'a','text':'En bicyclette','is_correct':True},
                            {'id':'b','text':'En autobus','is_correct':False}],
                 'justification':'Le document indique un trajet en bicyclette.'}]}))+"::jsonb,'published');"
            f"INSERT INTO public.devoirs VALUES ('{ACTIVITY}','{EXERCISE}','{LEARNER}',NULL,'entrainement','en_attente');")
        assert deliver()['reason']=='no_validated_help'
        pack = save()
        assert pack['status'] == 'draft' and pack['created_by'] == OWNER
        assert pack['exercise_content_version'].startswith('sha256:')
        print('PASS owner draft with server identity/version', flush=True)
        assert deliver()['reason'] == 'no_validated_help'
        sql('SELECT public.assistant_help_validate('+q(EXERCISE)+'::uuid,'+q(pack['id'])+'::uuid)',OWNER)
        first = str(uuid.uuid4())
        r = deliver(request=first)
        assert r['level']==1 and r['text']==BODY['items'][0]['hints'][0]['text']
        assert deliver(request=first)==r
        assert deliver()['level']==2
        assert deliver()['level']==3
        assert deliver()['reason']=='hint_limit'
        print('PASS validation, persistent sequence, idempotent receipt',flush=True)
        # Auth and privileges: exercise owner alone is not sufficient without role.
        for role in ['anon','authenticated']:
            sql('SELECT body FROM assistant_private.assistant_help_packs',role=role,error='permission denied')
        sql('SELECT public.assistant_help_read('+q(EXERCISE)+'::uuid)',role='anon',error='permission denied')
        sql('SELECT public.assistant_help_read('+q(EXERCISE)+'::uuid)',error='help_forbidden')
        for actor in [OTHER,LEARNER]:
            for call in ["assistant_help_read("+q(EXERCISE)+"::uuid)",
                         'assistant_help_save_draft('+q(EXERCISE)+'::uuid,'+q(json.dumps(BODY))+'::jsonb,NULL)',
                         'assistant_help_validate('+q(EXERCISE)+'::uuid,'+q(pack['id'])+'::uuid)',
                         'assistant_help_archive('+q(EXERCISE)+'::uuid,'+q(pack['id'])+'::uuid)']:
                sql('SELECT public.'+call,actor,error='help_forbidden')
        deliver(uid=OTHER,error='help_forbidden')
        sql("INSERT INTO auth.users VALUES ('10000000-0000-4000-8000-000000000004'); INSERT INTO public.user_roles VALUES ('10000000-0000-4000-8000-000000000004','eleve')")
        deliver(uid='10000000-0000-4000-8000-000000000004',error='not_assigned')
        sql('SELECT public.assistant_help_deliver(gen_random_uuid(),'+q(ACTIVITY)+"::uuid,NULL,0,'hint',gen_random_uuid())",LEARNER,error='not_assigned')
        sql("DO $$ BEGIN IF EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE p.proname LIKE 'assistant_help_%' AND n.nspname='public' AND (has_function_privilege('anon',p.oid,'execute') OR has_function_privilege('service_role',p.oid,'execute') OR p.proconfig IS DISTINCT FROM ARRAY['search_path=pg_catalog'])) THEN RAISE EXCEPTION 'excess_function_privilege'; END IF; END $$")
        print('PASS anon, null JWT, learner write, foreign teacher, foreign exercise, unassigned, private privileges',flush=True)
        # Strict body, anti-leak and immutable revisions.
        for field in ['student_objective','simplified_instruction']:
            bad=copy.deepcopy(BODY); bad[field]='La réponse est la bicyclette.'
            sql('SELECT public.assistant_help_save_draft('+q(EXERCISE)+'::uuid,'+q(json.dumps(bad))+'::jsonb,NULL)',OWNER,error='help_leak')
        for text in ['Élimine la seconde proposition.','Le document indique un trajet en bicyclette.','Cherche une bicyclette.']:
            for field in ['hints','common_errors']:
                bad=copy.deepcopy(BODY)
                if field=='hints': bad['items'][0][field][0]['text']=text
                else: bad['items'][0][field]=[text]
                sql('SELECT public.assistant_help_save_draft('+q(EXERCISE)+'::uuid,'+q(json.dumps(bad))+'::jsonb,NULL)',OWNER,error='help_leak')
        for mutate in [lambda b:b.update(user_id=OTHER),lambda b:b['items'][0].update(item_id='other'),
                       lambda b:b['items'][0]['hints'][1].update(level=1),lambda b:b['audio_rules'].update(max_listens=50),
                       lambda b:b.update(student_objective='x'*501)]:
            bad=copy.deepcopy(BODY); mutate(bad)
            sql('SELECT public.assistant_help_save_draft('+q(EXERCISE)+'::uuid,'+q(json.dumps(bad))+'::jsonb,NULL)',OWNER,error='invalid_help_body')
        sql('UPDATE assistant_private.assistant_help_packs SET body=body||\'{"x":1}\' WHERE id='+q(pack['id'])+'::uuid',error='help_revision_immutable')
        original_content=sql('SELECT contenu FROM public.exercices WHERE id='+q(EXERCISE)+'::uuid')
        old_format={'items':[{'id':'q1','options':['En bus','En train'],'bonne_reponse':'En bus'}]}
        sql('UPDATE public.exercices SET contenu='+q(json.dumps(old_format))+'::jsonb WHERE id='+q(EXERCISE)+'::uuid')
        bad=copy.deepcopy(BODY);bad['items'][0]['hints'][0]['text']='Repère le bus.'
        sql('SELECT public.assistant_help_save_draft('+q(EXERCISE)+'::uuid,'+q(json.dumps(bad))+'::jsonb,NULL)',OWNER,error='help_leak')
        sql('UPDATE public.exercices SET contenu='+q(original_content)+'::jsonb WHERE id='+q(EXERCISE)+'::uuid')
        newer=save(pack=pack['id']); assert newer['id']!=pack['id'] and newer['status']=='draft'
        sql("UPDATE public.exercices SET consigne='Une autre consigne.' WHERE id="+q(EXERCISE)+'::uuid')
        sql('SELECT public.assistant_help_validate('+q(EXERCISE)+'::uuid,'+q(newer['id'])+'::uuid)',OWNER,error='help_stale')
        assert sql('SELECT status FROM assistant_private.assistant_help_packs WHERE id='+q(pack['id'])+'::uuid')=='validated'
        sql("UPDATE public.exercices SET consigne='Lis et choisis.' WHERE id="+q(EXERCISE)+'::uuid')
        validate(newer)
        assert sql('SELECT count(*) FROM assistant_private.assistant_help_packs WHERE status=\'validated\'')=='1'
        assert sql('SELECT status FROM assistant_private.assistant_help_packs WHERE id='+q(pack['id'])+'::uuid')=='archived'
        pack=newer
        print('PASS strict JSON, all pre-submission fields anti-leak, immutable and atomic replacement',flush=True)
        # Modes and correction gating. No new budget on a mode change.
        reset_progress(); mode('devoir')
        assert deliver()['level']==1 and deliver()['reason']=='hint_limit'
        mode('entrainement'); assert deliver()['level']==2
        mode('evaluation'); assert deliver()['reason']=='evaluation'
        for action in ['instruction','objective','common_errors','explanation']:
            assert deliver(action)['reason']=='evaluation'
        mode('devoir')
        assert deliver('explanation')['reason']=='correction_unreleased'
        sql(f"INSERT INTO public.resultats VALUES (gen_random_uuid(),'{ACTIVITY}','{EXERCISE}','{LEARNER}',NULL,now())")
        assert deliver('explanation')['reason']=='correction_unreleased'
        sql('UPDATE public.resultats SET correction_released_at=now()')
        explanation=deliver('explanation'); assert explanation['text']==BODY['items'][0]['explanation']
        assert not any(k in explanation for k in ['body','choices','forbidden_reveals','facts_hash'])
        mode('entrainement'); reset_progress()
        one=str(uuid.uuid4()); deliver(request=one)
        deliver('instruction',request=one,error='request_id_reused')
        sql(f"INSERT INTO public.test_sessions VALUES (gen_random_uuid(),'{LEARNER}','en_cours')")
        assert deliver()['reason']=='evaluation'
        sql('DELETE FROM public.test_sessions')
        print('PASS modes, no mode reset, submission/release and request-id misuse',flush=True)
        # Real independent PostgreSQL sessions, no mocked lock behaviour.
        reset_progress()
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
            results=list(pool.map(lambda _:deliver(),range(2)))
        assert sorted(r['level'] for r in results)==[1,2]
        retry=str(uuid.uuid4())
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
            results=list(pool.map(lambda _:deliver(request=retry),range(2)))
        assert results[0]==results[1] and results[0]['level']==3
        print('PASS two-session concurrency and concurrent retry',flush=True)
        # Session assignment: shared budget across page/attempt changes, level and membership.
        session='50000000-0000-4000-8000-000000000001'; group='60000000-0000-4000-8000-000000000001'
        sql(f"INSERT INTO public.groups VALUES ('{group}','A2'); INSERT INTO public.sessions VALUES ('{session}','{group}',NULL);"
            f"INSERT INTO public.group_members VALUES (gen_random_uuid(),'{group}','{LEARNER}');"
            f"INSERT INTO public.session_exercices VALUES (gen_random_uuid(),'{session}','{EXERCISE}',NULL,true,'core')")
        session_query=f"SELECT public.assistant_help_deliver('{EXERCISE}',NULL,'{session}',0,'hint',gen_random_uuid())"
        assert json.loads(sql(session_query,LEARNER))['level']==1
        sql(f"INSERT INTO public.exercise_attempts VALUES (gen_random_uuid(),'{LEARNER}','{EXERCISE}','{session}','in_progress',NULL,NULL,now())")
        assert json.loads(sql(session_query,LEARNER))['level']==2
        sql("UPDATE public.groups SET niveau='B2'")
        sql(session_query,LEARNER,error='level_not_assigned')
        sql("UPDATE public.groups SET niveau='A2'; UPDATE public.session_exercices SET is_sent=false")
        sql(session_query,LEARNER,error='not_assigned')
        sql("UPDATE public.session_exercices SET is_sent=true,bloc='evaluation'")
        assert json.loads(sql(session_query,LEARNER))['reason']=='evaluation'
        sql('DELETE FROM public.group_members')
        sql(session_query,LEARNER,error='not_assigned')
        print('PASS session assignment, learner level, mode and no attempt/page reset',flush=True)
        # Local synthetic Louise publication. No remote exercise or source is queried.
        louise='62b06150-7942-4c41-bab9-fdba0a4d852c'; source='4a0e8321-9ece-42d7-bf76-8825b1e65e79'
        hash_value='sha256:4fd8d5565ba8cedeb8fa0d9bbf20451dece02b4c83157f4303433398ba03f5a5'
        content_hash='sha256:'+'a'*64
        item={'id':'item_01','type':'qcm','instruction':'Question synthétique','choices':[], 'justification':'Preuve synthétique.','fact_refs':['fact_01']}
        content={'metadata':{'source_id':source,'facts_hash':hash_value,'source_content_hash':content_hash},'items':[item]}
        payload={'facts':{'facts_hash':hash_value},'variants':{'A1':{'exercise':{'items':[item]}}}}
        sql(f"INSERT INTO public.pedagogical_sources VALUES ('{source}','{content_hash}','analyzed','utilisable');"
            f"INSERT INTO public.exercices VALUES ('{louise}','{OWNER}','LOCAL Louise','Consigne','CO','qcm','A1',"+q(json.dumps(content))+"::jsonb,'draft');"
            f"INSERT INTO public.differentiation_families VALUES (gen_random_uuid(),'{louise}','{source}','{content_hash}','published',"+q(json.dumps(payload))+"::jsonb);"
            f"INSERT INTO public.devoirs VALUES ('30000000-0000-4000-8000-000000000002','{louise}','{LEARNER}',NULL,'entrainement','en_attente')")
        legacy_query=f"SELECT public.assistant_help_deliver('{louise}','30000000-0000-4000-8000-000000000002',NULL,0,'hint',gen_random_uuid())"
        legacy=json.loads(sql(legacy_query,LEARNER));assert legacy['legacy']=='louise-hints-v1' and legacy['level']==1 and 'text' not in legacy
        assert json.loads(sql(legacy_query.replace("'hint'","'objective'"),LEARNER))['reason']=='no_validated_help'
        sql("UPDATE public.pedagogical_sources SET content_hash='changed'")
        sql(legacy_query,LEARNER,error='source_not_validated')
        sql('UPDATE public.pedagogical_sources SET content_hash='+q(content_hash))
        sql("UPDATE public.exercices SET contenu=jsonb_set(contenu,'{items,0,justification}','\"Changed\"') WHERE id="+q(louise)+'::uuid')
        sql(legacy_query,LEARNER,error='unvalidated_item')
        print('PASS Louise legacy allocation, missing fields unavailable, source/hash and sealed item rejection',flush=True)
        # Staleness and archive must override receipt replay.
        sql('UPDATE public.exercices SET consigne=\'Consigne modifiée.\' WHERE id='+q(EXERCISE)+'::uuid')
        assert deliver(request=retry)['reason']=='stale_help'
        read=json.loads(sql('SELECT public.assistant_help_read('+q(EXERCISE)+'::uuid)',OWNER))
        assert read['packs'][0]['stale']
        sql('SELECT public.assistant_help_archive('+q(EXERCISE)+'::uuid,'+q(pack['id'])+'::uuid)',OWNER)
        assert deliver()['reason']=='no_validated_help'
        print('PASS stale content, archive, explicit no-pack fallback',flush=True)
        rollback=ROOT/'supabase/secours/20260930190810_assistant_help_v1_rollback.sql'
        sql(rollback.read_text(encoding='utf-8'),error='help_rollback_nonempty')
        assert sql('SELECT count(*) FROM assistant_private.assistant_help_packs')=='2'
        sql('TRUNCATE assistant_private.assistant_help_progress,assistant_private.assistant_help_packs')
        sql(rollback.read_text(encoding='utf-8'))
        assert sql("SELECT to_regnamespace('assistant_private') IS NULL")=='t'
        assert sql('SELECT count(*) FROM public.exercices')=='2'
        print('PASS rollback refuses data loss; empty rollback preserves existing exercise',flush=True)
        (LOG/'resultat.txt').write_text('PASS local migration, RPCs, rights, modes, anti-leak, concurrency, rollback\n',encoding='utf-8')
    finally:
        # Only the uniquely named container created by this invocation; no host deletion.
        docker('rm','-f',NAME)

if __name__ == '__main__':
    main()
