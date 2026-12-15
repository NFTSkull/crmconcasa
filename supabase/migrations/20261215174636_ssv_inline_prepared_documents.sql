begin;
alter table public.ssv_documentos drop constraint ssv_documentos_tipo_check;
alter table public.ssv_documentos add constraint ssv_documentos_tipo_check check(tipo in ('checklist','ine','afore','domicilio','validacion_ine','privacidad','carta','infonavit','evidencia','privacidad_borrador','carta_borrador'));
alter policy ssv_storage_insert on storage.objects with check (
 bucket_id='ssv-documentos' and name ~ '^[0-9a-f-]{36}/(checklist|ine|afore|domicilio|validacion_ine|privacidad|carta|infonavit|evidencia|privacidad_borrador|carta_borrador)/[0-9a-f-]{36}\.(pdf|jpg|png)$'
 and exists(select 1 from public.ssv_expedientes e where e.id::text=split_part(name,'/',1) and e.asesor_id=(select auth.uid()) and e.estado in ('borrador','correccion') and e.consentimiento)
);
-- Prepared drafts are not included in the seven required types in ssv_guard_expediente.
commit;
