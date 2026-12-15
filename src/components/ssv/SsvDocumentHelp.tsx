"use client";
import {useEffect,useState} from "react";
import {SSV_DOCUMENT_HELP} from "@/domain/ssv/ssv-document-help";
import {SSV_FORMATS} from "@/domain/ssv/ssv-formats";
import type {DocId,SsvForm} from "@/domain/ssv/ssv-ui";

type EditableField="nombre"|"comision";
export function SsvDocumentHelp({tipo,form,disabled,editable=false,creating=false,onChange,onSave}:{tipo:DocId;form:SsvForm;disabled:boolean;editable?:boolean;creating?:boolean;onChange?:(key:EditableField,value:string)=>void;onSave?:()=>void}){
 const help=SSV_DOCUMENT_HELP[tipo];
 const format=SSV_FORMATS.find(f=>f.id===help.format);
 const [expanded,setExpanded]=useState(false);
 const [preview,setPreview]=useState("");
 const [error,setError]=useState("");
 const canPrefill=tipo==="privacidad"||tipo==="carta";
 // Delivery date is a suggested draft reference, never evidence of signing.
 const [date,setDate]=useState("");
 const draftDate=date||form.fecha;
 const [pending,setPending]=useState(false);
 useEffect(()=>{
  if(!expanded||!canPrefill||!format){setPreview("");return;}
  let cancelled=false;
  let url="";
  setPreview("");setError("");setPending(true);
  void (async()=>{
   try{
    const {generateSsvDraftPdf}=await import("@/domain/ssv/ssv-format-pdf");
    const bytes=await generateSsvDraftPdf(format.id,{form,privacyDate:draftDate,letterDate:draftDate});
    if(cancelled)return;
    const file=new Uint8Array(bytes.byteLength);file.set(bytes);
    url=URL.createObjectURL(new Blob([file.buffer],{type:"application/pdf"}));
    setPreview(url);
   }catch{if(!cancelled)setError("No se pudo generar la vista previa.");}
   finally{if(!cancelled)setPending(false);}
  })();
  return ()=>{cancelled=true;if(url)URL.revokeObjectURL(url);};
 },[expanded,canPrefill,format,form,draftDate]);
 const button="inline-flex items-center rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-teal-800 hover:bg-teal-50 disabled:opacity-50";
 const input="mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100";
 return <div className="mt-2">
  <div className="flex flex-wrap items-center gap-2">
   {help.links?.map(l=><a key={l.url} href={l.url} target="_blank" rel="noopener noreferrer" className={button}>{l.label} ↗</a>)}
   <button type="button" className={canPrefill?button:"text-xs font-semibold text-teal-800 underline underline-offset-2"} aria-expanded={expanded} onClick={()=>setExpanded(v=>!v)}>{expanded?"Cerrar":canPrefill?(editable?"Editar borrador aquí":"Ver borrador de referencia"):"¿Cómo conseguirlo?"}</button>
  </div>
  {expanded&&<div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs leading-5 text-slate-700">
   <p>{help.instruction}</p>
   {canPrefill&&<div className="mt-3 space-y-3">
    <p className="font-medium text-amber-900">Borrador de revisión interna. No está aprobado para firmas ni trámites. No sustituye el archivo firmado.</p>
    <div className="grid gap-3 sm:grid-cols-2">
     <label className="block font-medium">Nombre del derechohabiente<input className={input} value={form.nombre} disabled={disabled||!editable} onChange={e=>onChange?.("nombre",e.target.value)}/></label>
     <label className="block font-medium">Fecha propuesta (solo vista previa)<input className={input} type="date" value={draftDate} disabled={disabled||!editable} onChange={e=>setDate(e.target.value)}/></label>
     {tipo==="carta"&&<><label className="block font-medium">Comisión pactada (%)<input className={input} type="number" min="0" max="100" value={form.comision} disabled={disabled||!editable} onChange={e=>onChange?.("comision",e.target.value)}/></label><label className="block font-medium">Consultor comercial<input className={input} value={form.asesor} readOnly/></label></>}
    </div>
    <p>El nombre y la comisión se guardan con el expediente. La fecha propuesta y el PDF son una vista previa local; no se guardan como archivo ni como firma. El documento aprobado y firmado se adjunta en esta misma sección.</p>
    {editable&&<button type="button" className={button} disabled={disabled||!form.nombre.trim()} onClick={()=>onSave?.()}>{creating?"Confirmar autorización y guardar datos":"Guardar datos del documento"}</button>}
    {pending&&<p role="status">Actualizando vista previa…</p>}
    {preview&&!pending&&<iframe title={"Vista previa de "+format?.title} src={preview} className="h-[480px] w-full rounded-md border border-slate-300 bg-white"/>}
   </div>}
  </div>}
  {error&&<p role="alert" className="mt-2 text-xs text-red-800">{error}</p>}
 </div>
}
