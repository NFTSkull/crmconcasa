-- Route SSV review to active Mesa accounts in the same organization.
-- One shared inbox: existing submitted cases become visible automatically; no row copies,
-- identity changes, state resets, or document moves. Drafts remain private to their owner.
begin;
alter policy ssv_case_read on public.ssv_expedientes using (
 exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.active and p.organization_id=ssv_expedientes.organization_id and
 ((p.app_role::text='asesor' and p.id=ssv_expedientes.asesor_id) or
  (p.app_role::text in ('mesa_admin','mesa_interno','mesa_externo') and ssv_expedientes.estado in ('en_revision','correccion','integrado'))))
);
alter policy ssv_case_update on public.ssv_expedientes using (
 exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.active and p.organization_id=ssv_expedientes.organization_id and
 ((p.app_role::text='asesor' and p.id=ssv_expedientes.asesor_id and estado in ('borrador','correccion')) or
  (p.app_role::text in ('mesa_admin','mesa_interno','mesa_externo') and estado='en_revision')))
) with check (
 exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.active and p.organization_id=ssv_expedientes.organization_id and
 ((p.app_role::text='asesor' and p.id=ssv_expedientes.asesor_id and estado in ('borrador','correccion','en_revision')) or
  (p.app_role::text in ('mesa_admin','mesa_interno','mesa_externo') and estado in ('en_revision','correccion','integrado'))))
);
-- Existing document and private storage policies depend on case visibility.
create or replace function public.ssv_guard_expediente() returns trigger language plpgsql security invoker set search_path='' as $$
declare r text; k text;
begin
 select p.app_role::text into r from public.profiles p where p.id=(select auth.uid()) and p.active and p.organization_id=new.organization_id;
 if r is null then raise exception 'Sin acceso'; end if;
 if exists(select 1 from jsonb_each(new.datos) as v(key,value) where jsonb_typeof(v.value)<>'string') then raise exception 'Datos no válidos'; end if;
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
     if (select count(distinct d.tipo) from public.ssv_documentos d where d.expediente_id=new.id and d.tipo in ('ine','afore','domicilio','validacion_ine','privacidad','carta','evidencia'))<>7 then raise exception 'Faltan documentos requeridos'; end if;
     if not exists(select 1 from public.ssv_documentos d where d.expediente_id=new.id and d.tipo='checklist') then raise exception 'Falta el checklist PDF generado'; end if;
   end if;
 elsif r in ('mesa_admin','mesa_interno','mesa_externo') then
   if old.estado<>'en_revision' or new.estado not in ('correccion','integrado','en_revision') or new.datos<>old.datos then raise exception 'Cambio de Mesa de Control no permitido'; end if;
   if new.estado='correccion' and btrim(new.observaciones_admin)='' then raise exception 'Escribe el motivo de corrección'; end if;
 else raise exception 'Sin acceso';
 end if;
 new.updated_at=now();
 return new;
end $$;
commit;
