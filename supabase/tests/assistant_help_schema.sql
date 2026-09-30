-- Disposable PostgreSQL only. Targeted schema mirroring the columns used by RPCs.
-- Not a replay of all Supabase migrations; JWT claims simulated, roles real.
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE SCHEMA auth;
CREATE TABLE auth.users(id uuid PRIMARY KEY);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
 SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
$$;
GRANT USAGE ON SCHEMA auth,public TO anon,authenticated;
CREATE TYPE public.app_role AS ENUM ('formateur','eleve','admin');
CREATE TABLE public.user_roles(user_id uuid,role public.app_role);
CREATE FUNCTION public.has_role(uid uuid,r public.app_role) RETURNS boolean
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=uid AND role=r)
$$;
CREATE TABLE public.exercices(id uuid PRIMARY KEY,formateur_id uuid,titre text,
 consigne text,competence text,format text,niveau_vise text,contenu jsonb,statut text);
CREATE TABLE public.pedagogical_sources(id uuid PRIMARY KEY,content_hash text,status text,review_status text);
CREATE TABLE public.differentiation_families(id uuid PRIMARY KEY,published_exercise_id uuid,
 source_id uuid,source_content_hash text,review_status text,payload jsonb);
CREATE TABLE public.devoirs(id uuid PRIMARY KEY,exercice_id uuid,eleve_id uuid,session_id uuid,contexte text,statut text);
CREATE TABLE public.sessions(id uuid PRIMARY KEY,group_id uuid,training_session_id uuid);
CREATE TABLE public.group_members(id uuid PRIMARY KEY,group_id uuid,eleve_id uuid);
CREATE TABLE public.groups(id uuid PRIMARY KEY,niveau text);
CREATE TABLE public.profils_eleves(eleve_id uuid,niveau_actuel text,niveau_co text,niveau_ce text,niveau_ee text,niveau_eo text);
CREATE TABLE public.session_exercices(id uuid PRIMARY KEY,session_id uuid,exercice_id uuid,eleve_id uuid,is_sent boolean,bloc text);
CREATE TABLE public.training_sessions(id uuid PRIMARY KEY,code text);
CREATE TABLE public.session_document_links(id uuid PRIMARY KEY,session_code text,linked_id uuid,linked_type text,audience text,eleve_id uuid);
CREATE TABLE public.test_sessions(id uuid PRIMARY KEY,apprenant_id uuid,statut text);
CREATE TABLE public.resultats(id uuid PRIMARY KEY,devoir_id uuid,exercice_id uuid,eleve_id uuid,correction_released_at timestamptz,created_at timestamptz DEFAULT now());
CREATE TABLE public.exercise_attempts(id uuid PRIMARY KEY,learner_id uuid,exercise_id uuid,session_id uuid,status text,completed_at timestamptz,correction_released_at timestamptz,created_at timestamptz DEFAULT now());
