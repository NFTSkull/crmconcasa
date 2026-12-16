\set ON_ERROR_STOP on
-- Disposable database only. These fixtures are never applied to the CRM.
create role anon nologin;
create role authenticated nologin;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
grant usage on schema auth,public to authenticated,anon;
create table public.organizations(id uuid primary key);
create table public.profiles(id uuid primary key,organization_id uuid not null references public.organizations(id),email text,full_name text,app_role text,active boolean);
insert into public.organizations values('10000000-0000-0000-0000-000000000001'),('10000000-0000-0000-0000-000000000002');
insert into public.profiles values
 ('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','one@example.invalid','Asesor 1','asesor',true),
 ('20000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000001','two@example.invalid','Asesor 2','asesor',true),
 ('20000000-0000-0000-0000-000000000003','10000000-0000-0000-0000-000000000001','admin@example.invalid','Admin 1','super_admin',true),
 ('20000000-0000-0000-0000-000000000004','10000000-0000-0000-0000-000000000002','admin2@example.invalid','Admin 2','super_admin',true),
 ('20000000-0000-0000-0000-000000000005','10000000-0000-0000-0000-000000000001','inactive@example.invalid','Inactivo','asesor',false);
alter table public.profiles enable row level security;
grant select on public.profiles to authenticated;
create policy own_profile on public.profiles for select to authenticated using(id=auth.uid());
create schema storage;
grant usage on schema storage to authenticated,anon;
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text references storage.buckets(id),name text,metadata jsonb,unique(bucket_id,name));
alter table storage.objects enable row level security;
grant select,insert,update,delete on storage.objects to authenticated;
\ir ../../supabase/migrations/20261215164749_ssv_document_intake.sql
\ir ../../supabase/migrations/20261215172943_ssv_digital_checklist.sql
\ir ../../supabase/migrations/20261215174636_ssv_inline_prepared_documents.sql
set role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000001',false);
-- Exercise incomplete autosave without contaminating the remaining fixtures.
begin;
insert into public.ssv_expedientes(organization_id,asesor_id,asesor_nombre,datos,consentimiento)
values('10000000-0000-0000-0000-000000000001',auth.uid(),'ignored','{"broker":"Parcial"}',true);
update public.ssv_expedientes set datos=datos||'{"nombre":"Cliente parcial","comision":"2"}'::jsonb;
do $$begin
 if (select estado from public.ssv_expedientes)<>'borrador' then raise exception 'autosave submitted the case'; end if;
 if (select datos->>'nombre' from public.ssv_expedientes)<>'Cliente parcial' then raise exception 'partial data lost'; end if;
 if (select datos->>'broker' from public.ssv_expedientes)<>'Parcial' then raise exception 'prior fields lost'; end if;
 begin
  update public.ssv_expedientes set estado='en_revision';
  raise exception 'incomplete autosave sent';
 exception when others then if sqlerrm<>'Faltan datos requeridos' then raise; end if; end;
end$$;
rollback;
insert into public.ssv_expedientes(organization_id,asesor_id,asesor_nombre,datos,consentimiento) values('10000000-0000-0000-0000-000000000001',auth.uid(),'ignored','{"nombre":"Test","fecha":"2026-12-15","broker":"Test","nss":"00000000000","celular":"0000000000","direccion":"Test","ocupacion":"Test","laboral":"activo","referencia1":"Test","tel1":"0000000000","referencia2":"Test","tel2":"0000000000","cuenta":"no","adeudo":"no","tarjeta":"no","comision":"20"}',true);
do $$begin
 if (select count(*) from public.ssv_expedientes)<>1 then raise exception 'own draft invisible'; end if;
 if (select asesor_nombre from public.ssv_expedientes)<>'Asesor 1' then raise exception 'owner name not authoritative'; end if;
 begin
  update public.ssv_expedientes set estado='en_revision';
  raise exception 'submission without files was allowed';
 exception when others then if sqlerrm<>'Faltan documentos requeridos' then raise; end if; end;
 begin
  update public.ssv_expedientes set estado='integrado';
  raise exception 'advisor self-approved';
 exception when others then if sqlerrm<>'Cambio no autorizado' then raise; end if; end;
 begin
  insert into public.ssv_documentos(expediente_id,tipo,storage_path,nombre_original,mime_type,size_bytes)
  select id,'checklist',id::text||'/checklist/00000000-0000-0000-0000-000000000000.pdf','missing.pdf','application/pdf',100 from public.ssv_expedientes;
  raise exception 'fake document accepted';
 exception when others then if sqlerrm<>'Archivo no encontrado o incompatible' then raise; end if; end;
end $$;
-- Prepared draft is stored separately and cannot fulfill signed file requirements.
insert into storage.objects(bucket_id,name,metadata) select 'ssv-documentos',id::text||'/privacidad_borrador/'||gen_random_uuid()::text||'.pdf','{"size":100,"mimetype":"application/pdf"}' from public.ssv_expedientes;
insert into public.ssv_documentos(expediente_id,tipo,storage_path,nombre_original,mime_type,size_bytes)
select e.id,'privacidad_borrador',o.name,'draft.pdf','application/pdf',100 from storage.objects o join public.ssv_expedientes e on e.id::text=split_part(o.name,'/',1) where split_part(o.name,'/',2)='privacidad_borrador';
do $$begin
 begin
  update public.ssv_expedientes set estado='en_revision';
  raise exception 'draft accepted as signed';
 exception when others then if sqlerrm<>'Faltan documentos requeridos' then raise; end if; end;
end$$;
-- Test the same object metadata that Storage API supplies; not real files.
insert into storage.objects(bucket_id,name,metadata)
select 'ssv-documentos',e.id::text||'/'||t.tipo||'/'||gen_random_uuid()::text||case when t.tipo='evidencia' then '.jpg' else '.pdf' end,jsonb_build_object('size',100,'mimetype',case when t.tipo='evidencia' then 'image/jpeg' else 'application/pdf' end)
from public.ssv_expedientes e cross join unnest(array['ine','afore','domicilio','validacion_ine','privacidad','carta','evidencia']) as t(tipo);
insert into public.ssv_documentos(expediente_id,tipo,storage_path,nombre_original,mime_type,size_bytes)
select e.id,split_part(o.name,'/',2),o.name,'test-file',o.metadata->>'mimetype',100 from storage.objects o join public.ssv_expedientes e on e.id::text=split_part(o.name,'/',1) where o.bucket_id='ssv-documentos' and split_part(o.name,'/',2)<>'privacidad_borrador';
do $$begin if (select count(*) from public.ssv_documentos)<>8 then raise exception 'document registration failed'; end if; end$$;
select set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000002',false);
do $$begin if exists(select 1 from public.ssv_expedientes) or exists(select 1 from public.ssv_documentos) or exists(select 1 from storage.objects) then raise exception 'cross-advisor leak'; end if; end$$;
select set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000004',false);
do $$begin if exists(select 1 from public.ssv_expedientes) or exists(select 1 from public.ssv_documentos) or exists(select 1 from storage.objects) then raise exception 'cross-organization leak'; end if; end$$;
select set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000005',false);
do $$begin if exists(select 1 from public.ssv_expedientes) or exists(select 1 from public.ssv_documentos) or exists(select 1 from storage.objects) then raise exception 'inactive user leak'; end if; end$$;
select set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000003',false);
do $$begin if (select count(*) from public.ssv_expedientes)<>1 or (select count(*) from public.ssv_documentos)<>8 or (select count(*) from storage.objects)<>8 then raise exception 'admin cannot review draft files'; end if; end$$;
select set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000001',false);
do $$begin
 if exists(select 1 from public.ssv_documentos where tipo='checklist') then raise exception 'PDF checklist must not be needed'; end if;
 begin
  update public.ssv_expedientes set datos=datos-'nombre',estado='en_revision';
  raise exception 'incomplete digital checklist accepted';
 exception when others then if sqlerrm<>'Faltan datos requeridos' then raise; end if; end;
end$$;
-- The CRM now generates the filled checklist before sending. Exercise existing private storage and metadata policies.
insert into storage.objects(bucket_id,name,metadata)
select 'ssv-documentos',id::text||'/checklist/'||gen_random_uuid()::text||'.pdf','{"size":100,"mimetype":"application/pdf"}' from public.ssv_expedientes;
insert into public.ssv_documentos(expediente_id,tipo,storage_path,nombre_original,mime_type,size_bytes)
select e.id,'checklist',o.name,'ConCasa_Checklist_SSV_Integrado.pdf','application/pdf',100
from storage.objects o join public.ssv_expedientes e on e.id::text=split_part(o.name,'/',1) where o.bucket_id='ssv-documentos' and split_part(o.name,'/',2)='checklist';
update public.ssv_expedientes set estado='en_revision';
do $$begin if (select estado from public.ssv_expedientes)<>'en_revision' then raise exception 'submission failed'; end if;
 update public.ssv_expedientes set datos='{}'; if found then raise exception 'advisor modified submitted case'; end if;
end$$;
select set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000003',false);
do $$begin
 if (select count(*) from public.ssv_documentos where tipo='checklist' and nombre_original='ConCasa_Checklist_SSV_Integrado.pdf')<>1 then raise exception 'admin cannot see generated checklist'; end if;
 if (select count(*) from storage.objects where split_part(name,'/',2)='checklist')<>1 then raise exception 'admin cannot read generated checklist object'; end if;
end$$;
update public.ssv_expedientes set estado='correccion',observaciones_admin='Replace scan';
select set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000001',false);
do $$begin if (select estado from public.ssv_expedientes)<>'correccion' then raise exception 'correction not visible'; end if; end$$;
update public.ssv_expedientes set estado='en_revision';
select set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000003',false);
update public.ssv_expedientes set estado='integrado',observaciones_admin='Reviewed';
do $$begin if (select estado from public.ssv_expedientes)<>'integrado' then raise exception 'review failed'; end if; end$$;
reset role;
set role anon;
do $$begin
 begin
  perform 1 from public.ssv_expedientes;
  raise exception 'anon can read';
 exception when insufficient_privilege then null; end;
end$$;
reset role;
select 'SSV DB authorization, uploads metadata and state transition contracts passed' as result;
