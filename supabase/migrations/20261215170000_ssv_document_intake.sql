-- Separate SSV intake: no changes to any existing CRM table or bucket.
begin;
create table public.ssv_expedientes (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id),
 asesor_id uuid not null references public.profiles(id),
 asesor_nombre text not null,
 datos jsonb not null default '{}'::jsonb check(jsonb_typeof(datos)='object' and octet_length(datos::text)<=20000),
 consentimiento boolean not null default false check(consentimiento),
 estado text not null default 'borrador' check(estado in ('borrador','en_revision','correccion','integrado')),
 observaciones_admin text not null default '' check(length(observaciones_admin)<=4000),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index ssv_expedientes_owner_idx on public.ssv_expedientes(organization_id,asesor_id,updated_at desc);
create table public.ssv_documentos (
 id uuid primary key default gen_random_uuid(),
 expediente_id uuid not null references public.ssv_expedientes(id),
 tipo text not null check(tipo in ('checklist','ine','afore','domicilio','validacion_ine','privacidad','carta','infonavit','evidencia')),
 storage_path text not null unique,
 nombre_original text not null check(length(nombre_original) between 1 and 255),
 mime_type text not null,
 size_bytes bigint not null check(size_bytes between 1 and 10485760),
 created_at timestamptz not null default now(),
 check((tipo='evidencia' and mime_type in ('image/jpeg','image/png')) or (tipo<>'evidencia' and mime_type='application/pdf'))
);
create index ssv_docs_case_idx on public.ssv_documentos(expediente_id,tipo,created_at desc);
alter table public.ssv_expedientes enable row level security;
alter table public.ssv_documentos enable row level security;
revoke all on public.ssv_expedientes,public.ssv_documentos from public,anon,authenticated;
grant select on public.ssv_expedientes,public.ssv_documentos to authenticated;
grant insert(organization_id,asesor_id,asesor_nombre,datos,consentimiento) on public.ssv_expedientes to authenticated;
grant update(datos,estado,observaciones_admin) on public.ssv_expedientes to authenticated;
grant insert(expediente_id,tipo,storage_path,nombre_original,mime_type,size_bytes) on public.ssv_documentos to authenticated;

create policy ssv_case_read on public.ssv_expedientes for select to authenticated using (
 exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.active and p.organization_id=ssv_expedientes.organization_id and
 ((p.app_role::text='asesor' and p.id=ssv_expedientes.asesor_id) or (p.app_role::text='super_admin' and ssv_expedientes.estado<>'borrador')))
);
create policy ssv_case_insert on public.ssv_expedientes for insert to authenticated with check (
 estado='borrador' and consentimiento and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.active and p.app_role::text='asesor' and p.id=ssv_expedientes.asesor_id and p.organization_id=ssv_expedientes.organization_id)
);
create policy ssv_case_update on public.ssv_expedientes for update to authenticated using (
 exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.active and p.organization_id=ssv_expedientes.organization_id and
 ((p.app_role::text='asesor' and p.id=ssv_expedientes.asesor_id and estado in ('borrador','correccion')) or (p.app_role::text='super_admin' and estado='en_revision')))
) with check (
 exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.active and p.organization_id=ssv_expedientes.organization_id and
 ((p.app_role::text='asesor' and p.id=ssv_expedientes.asesor_id and estado in ('borrador','correccion','en_revision')) or (p.app_role::text='super_admin' and estado in ('en_revision','correccion','integrado'))))
);
create policy ssv_docs_read on public.ssv_documentos for select to authenticated using (
 exists(select 1 from public.ssv_expedientes e where e.id=ssv_documentos.expediente_id)
);
create policy ssv_docs_insert on public.ssv_documentos for insert to authenticated with check (
 exists(select 1 from public.ssv_expedientes e where e.id=ssv_documentos.expediente_id and e.asesor_id=(select auth.uid()) and e.estado in ('borrador','correccion') and e.consentimiento)
);
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('ssv-documentos','ssv-documentos',false,10485760,array['application/pdf','image/jpeg','image/png']);
create policy ssv_storage_read on storage.objects for select to authenticated using (
 bucket_id='ssv-documentos' and exists(select 1 from public.ssv_expedientes e where e.id::text=split_part(name,'/',1))
);
create policy ssv_storage_insert on storage.objects for insert to authenticated with check (
 bucket_id='ssv-documentos' and name ~ '^[0-9a-f-]{36}/(checklist|ine|afore|domicilio|validacion_ine|privacidad|carta|infonavit|evidencia)/[0-9a-f-]{36}\.(pdf|jpg|png)$'
 and exists(select 1 from public.ssv_expedientes e where e.id::text=split_part(name,'/',1) and e.asesor_id=(select auth.uid()) and e.estado in ('borrador','correccion') and e.consentimiento)
);
-- Only failed/unregistered uploads may be removed. Registered versions remain immutable.
create policy ssv_storage_cleanup on storage.objects for delete to authenticated using (
 bucket_id='ssv-documentos' and exists(select 1 from public.ssv_expedientes e where e.id::text=split_part(name,'/',1) and e.asesor_id=(select auth.uid()) and e.estado in ('borrador','correccion'))
 and not exists(select 1 from public.ssv_documentos d where d.storage_path=name)
);
create function public.ssv_guard_document() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 -- Lock the parent row so submission and file registration cannot race.
 perform 1 from public.ssv_expedientes e where e.id=new.expediente_id and e.asesor_id=(select auth.uid()) and e.estado in ('borrador','correccion') for update;
 if not found then raise exception 'Expediente no editable'; end if;
 if split_part(new.storage_path,'/',1)<>new.expediente_id::text or split_part(new.storage_path,'/',2)<>new.tipo or
 not exists(select 1 from storage.objects o where o.bucket_id='ssv-documentos' and o.name=new.storage_path and o.metadata->>'mimetype'=new.mime_type and (o.metadata->>'size')::bigint=new.size_bytes)
 then raise exception 'Archivo no encontrado o incompatible'; end if;
 return new;
end $$;
create trigger ssv_document_guard before insert on public.ssv_documentos for each row execute function public.ssv_guard_document();
create function public.ssv_guard_expediente() returns trigger language plpgsql security invoker set search_path='' as $$
declare r text; k text;
begin
 select p.app_role::text into r from public.profiles p where p.id=(select auth.uid()) and p.active and p.organization_id=new.organization_id;
 if r is null then raise exception 'Sin acceso'; end if;
 if exists(select 1 from jsonb_object_keys(new.datos) as a(key) where a.key not in ('fecha','broker','nombre','nss','celular','fijo','direccion','ocupacion','laboral','referencia1','tel1','referencia2','tel2','cuenta','adeudo','tarjeta','tipo','otra','saldo','fechaSaldo','comision','comentarios','asesor')) then raise exception 'Campo no permitido'; end if;
 if tg_op='INSERT' then
   if r<>'asesor' then raise exception 'Solo asesor'; end if;
   select coalesce(nullif(p.full_name,''),p.email) into new.asesor_nombre from public.profiles p where p.id=new.asesor_id;
   new.datos=jsonb_set(new.datos,'{asesor}',to_jsonb(new.asesor_nombre),true);
   return new;
 end if;
 if r='asesor' then
   if old.estado not in ('borrador','correccion') or new.estado not in (old.estado,'en_revision') or new.observaciones_admin<>old.observaciones_admin then raise exception 'Cambio no autorizado'; end if;
   new.datos=jsonb_set(new.datos,'{asesor}',to_jsonb(old.asesor_nombre),true);
   if new.estado='en_revision' then
     foreach k in array array['fecha','broker','nombre','direccion','ocupacion','laboral','referencia1','referencia2','cuenta','adeudo','tarjeta','comision'] loop
       if coalesce(btrim(new.datos->>k),'')='' then raise exception 'Faltan datos requeridos'; end if;
     end loop;
     if coalesce(new.datos->>'nss','') !~ '^[0-9]{11}$' or coalesce(new.datos->>'celular','') !~ '^[0-9]{10}$' or coalesce(new.datos->>'tel1','') !~ '^[0-9]{10}$' or coalesce(new.datos->>'tel2','') !~ '^[0-9]{10}$' then raise exception 'NSS o teléfonos no válidos'; end if;
     if (new.datos->>'comision')::numeric not between 0 and 100 then raise exception 'Comisión no válida'; end if;
     if new.datos->>'laboral' not in ('activo','inactivo') or new.datos->>'cuenta' not in ('si','no') or new.datos->>'adeudo' not in ('si','no') or new.datos->>'tarjeta' not in ('si','no') then raise exception 'Selección no válida'; end if;
     if new.datos->>'cuenta'='si' and (coalesce(new.datos->>'tipo','') not in ('Nómina','One','Flexible','Premier','Otra','Digital') or (new.datos->>'tipo'='Otra' and coalesce(btrim(new.datos->>'otra'),'')='')) then raise exception 'Tipo de cuenta requerido'; end if;
     if (select count(distinct d.tipo) from public.ssv_documentos d where d.expediente_id=new.id and d.tipo in ('checklist','ine','afore','domicilio','validacion_ine','privacidad','carta','evidencia'))<>8 then raise exception 'Faltan documentos requeridos'; end if;
   end if;
 elsif r='super_admin' then
   if old.estado<>'en_revision' or new.estado not in ('correccion','integrado','en_revision') or new.datos<>old.datos then raise exception 'Cambio administrativo no permitido'; end if;
   if new.estado='correccion' and btrim(new.observaciones_admin)='' then raise exception 'Escribe el motivo de corrección'; end if;
 else raise exception 'Sin acceso';
 end if;
 new.updated_at=now();
 return new;
end $$;
create trigger ssv_case_guard before insert or update on public.ssv_expedientes for each row execute function public.ssv_guard_expediente();
revoke execute on function public.ssv_guard_document(),public.ssv_guard_expediente() from public,anon,authenticated;
commit;
