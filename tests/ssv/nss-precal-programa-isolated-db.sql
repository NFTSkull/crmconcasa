\set ON_ERROR_STOP on
-- Fixture sin clientes reales; las RPC de la migración se ejecutan sin sustituciones.
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated; END IF;
END $$;
CREATE TYPE public.programa AS ENUM ('mejoravit','compro_tu_casa','subcuenta');
CREATE TYPE public.app_role AS ENUM ('asesor','super_admin');
CREATE TYPE public.tipo_asesor_origen AS ENUM ('interno','externo');
CREATE TYPE public.origen_mesa AS ENUM ('interno','externo');
CREATE TABLE public.profiles (id uuid PRIMARY KEY, organization_id uuid, app_role public.app_role, active boolean, tipo_asesor_origen public.tipo_asesor_origen);
CREATE TABLE public.expedientes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid, asesor_id uuid,
  programa public.programa, nss text, cliente_nombre text, telefono_cliente text, direccion_opcional text,
  origen_mesa public.origen_mesa, ciclo_estado text DEFAULT 'activo', submitted_to_mesa boolean DEFAULT false,
  etapa_actual integer, subestado text, deleted_at timestamptz, created_at timestamptz DEFAULT now(),
  reprecalificacion_pendiente_id uuid
);
CREATE TABLE public.expediente_documentos (expediente_id uuid, deleted_at timestamptz);
CREATE TABLE public.ssv_expedientes (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid, asesor_id uuid, datos jsonb);
CREATE TABLE public.ssv_documentos (expediente_id uuid REFERENCES public.ssv_expedientes(id));
CREATE TABLE public.editor_decisions (expediente_id uuid, organization_id uuid, decision text, monto_aprobado numeric, notas_revision text);
CREATE FUNCTION public.current_profile_id() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('test.actor',true),'')::uuid $$;
CREATE FUNCTION public.normalize_nss_mexico(text) RETURNS text LANGUAGE sql IMMUTABLE AS $$ SELECT regexp_replace($1,'[^0-9]','','g') $$;
CREATE FUNCTION public.profile_has_capability(uuid,text) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT true $$;
CREATE FUNCTION public.asesor_comparten_equipo_activo(uuid,uuid) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT true $$;
CREATE FUNCTION public.nss_bloqueado_en_mesa(uuid,text,public.programa,uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT EXISTS(SELECT 1 FROM public.expedientes e WHERE e.organization_id=$1 AND e.nss=$2 AND e.programa=$3 AND e.submitted_to_mesa AND e.ciclo_estado='activo' AND e.deleted_at IS NULL AND ($4 IS NULL OR e.id<>$4))
$$;
CREATE FUNCTION public.log_action(uuid,uuid,public.app_role,text,text,uuid,jsonb) RETURNS void LANGUAGE plpgsql AS $$ BEGIN RETURN; END $$;
\ir ../../supabase/migrations/20261223134331_ssv_independent_nss_precal.sql
CREATE FUNCTION public.assert_status(n text,p public.programa,expected text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE actual jsonb;
BEGIN
 actual := public.asesor_lookup_nss_precal_gate(n,p);
 IF actual->>'status' IS DISTINCT FROM expected THEN RAISE EXCEPTION 'programa %, expected %, got %',p,expected,actual->>'status'; END IF;
END $$;
DO $$
DECLARE
 org uuid := '00000000-0000-4000-8000-000000000001';
 other_org uuid := '00000000-0000-4000-8000-000000000002';
 actor uuid := '00000000-0000-4000-8000-000000000011';
 other_actor uuid := '00000000-0000-4000-8000-000000000012';
 ssv uuid;
 legacy uuid;
 created jsonb;
BEGIN
 INSERT INTO public.profiles VALUES (actor,org,'asesor',true,'interno'),(other_actor,org,'asesor',true,'interno');
 PERFORM set_config('test.actor',actor::text,true);
 INSERT INTO public.expedientes(organization_id,asesor_id,programa,nss,submitted_to_mesa) VALUES
 (org,actor,'mejoravit','90000000001',false),
 (org,other_actor,'mejoravit','90000000002',true),
 (org,actor,'mejoravit','90000000003',true),
 (org,other_actor,'subcuenta','90000000004',true),
 (org,actor,'mejoravit','90000000005',true),
 (org,actor,'subcuenta','90000000005',true),
 (org,actor,'subcuenta','90000000006',false);
 PERFORM public.assert_status('90000000001','subcuenta','ok_create');
 PERFORM public.assert_status('90000000002','subcuenta','ok_create');
 PERFORM public.assert_status('90000000003','subcuenta','ok_create');
 PERFORM public.assert_status('90000000004','mejoravit','ok_create');
 PERFORM public.assert_status('90000000005','subcuenta','reprecal_own_mesa');
 PERFORM public.assert_status('90000000005','mejoravit','reprecal_own_mesa');
 PERFORM public.assert_status('90000000006','subcuenta','reprecal_own_mesa');
 PERFORM public.assert_status('90000000002','mejoravit','blocked_other_asesor');
 PERFORM public.assert_status('90000000003','compro_tu_casa','reprecal_change_programa');
 created := public.create_expediente('subcuenta','90000000002','Prueba','8111111111');
 IF created->>'programa' <> 'subcuenta' THEN RAISE EXCEPTION 'No se creó Subcuenta independiente'; END IF;
 created := public.create_expediente_for_asesor(other_actor,'subcuenta','90000000003','Prueba','8111111111');
 IF created->>'asesor_id' <> other_actor::text OR created->>'programa' <> 'subcuenta' THEN RAISE EXCEPTION 'Alta delegada incorrecta'; END IF;
 -- Borrador sin documentos no bloquea; un documento sí, sin importar asesor.
 INSERT INTO public.ssv_expedientes(organization_id,asesor_id,datos) VALUES (org,other_actor,'{"nss":"900-000-00007"}') RETURNING id INTO ssv;
 PERFORM public.assert_status('90000000007','subcuenta','ok_create');
 INSERT INTO public.ssv_documentos VALUES (ssv);
 PERFORM public.assert_status('90000000007','subcuenta','blocked_ssv_documented');
 PERFORM public.assert_status('90000000007','mejoravit','ok_create');
 BEGIN
   PERFORM public.create_expediente('subcuenta','90000000007','Prueba','8111111111');
   RAISE EXCEPTION 'Permitió duplicar documentación';
 EXCEPTION WHEN unique_violation THEN
   IF SQLERRM NOT LIKE '%documentación cargada en Subcuenta%' THEN RAISE; END IF;
 END;
 BEGIN
   PERFORM public.create_expediente_for_asesor(other_actor,'subcuenta','90000000007','Prueba','8111111111');
   RAISE EXCEPTION 'Permitió duplicar documentación por RPC delegada';
 EXCEPTION WHEN unique_violation THEN
   IF SQLERRM NOT LIKE '%documentación cargada en Subcuenta%' THEN RAISE; END IF;
 END;
 INSERT INTO public.ssv_expedientes(organization_id,asesor_id,datos) VALUES (other_org,other_actor,'{"nss":"90000000008"}') RETURNING id INTO ssv;
 INSERT INTO public.ssv_documentos VALUES (ssv);
 PERFORM public.assert_status('90000000008','subcuenta','ok_create');
 INSERT INTO public.expedientes(organization_id,asesor_id,programa,nss) VALUES (org,actor,'subcuenta','90000000009') RETURNING id INTO legacy;
 INSERT INTO public.expediente_documentos VALUES(legacy,now());
 PERFORM public.assert_status('90000000009','subcuenta','reprecal_own_mesa');
 INSERT INTO public.expediente_documentos VALUES(legacy,NULL);
 PERFORM public.assert_status('90000000009','subcuenta','blocked_ssv_documented');
 PERFORM public.assert_status('90000000009','mejoravit','ok_create');
 IF has_function_privilege('authenticated','public.ssv_nss_con_documentos(uuid,text)','EXECUTE') THEN RAISE EXCEPTION 'Helper expuesto'; END IF;
 PERFORM set_config('test.actor','',true);
 BEGIN
   PERFORM public.asesor_lookup_nss_precal_gate('90000000007','subcuenta');
   RAISE EXCEPTION 'Permitió consulta sin autenticar';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
END $$;
SELECT 'SSV NSS independiente: pruebas OK' AS result;
