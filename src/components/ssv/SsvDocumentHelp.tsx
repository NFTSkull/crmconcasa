"use client";
import {useState} from "react";
import {SSV_DOCUMENT_HELP} from "@/domain/ssv/ssv-document-help";
import {SSV_FORMATS} from "@/domain/ssv/ssv-formats";
import type {DocId,SsvForm} from "@/domain/ssv/ssv-ui";

export function SsvDocumentHelp({tipo,form,disabled}:{tipo:DocId;form:SsvForm;disabled:boolean}){
 const help=SSV_DOCUMENT_HELP[tipo];
 const format=SSV_FORMATS.find(f=>f.id===help.format);
 const [expanded,setExpanded]=useState(false);
 const [privacyDate,setPrivacyDate]=useState("");
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 async function generate(prefill:boolean){
  if(!format||busy||disabled)return;
  setBusy(true);setError("");
  try{
   const {generateSsvDraftPdf}=await import("@/domain/ssv/ssv-format-pdf");
   const bytes=await generateSsvDraftPdf(format.id,prefill?{form,privacyDate}:undefined);
   const file=new Uint8Array(bytes.byteLength);file.set(bytes);
   const url=URL.createObjectURL(new Blob([file.buffer],{type:"application/pdf"}));
   const a=document.createElement("a");a.href=url;a.download=format.filename;document.body.appendChild(a);a.click();a.remove();
   window.setTimeout(()=>URL.revokeObjectURL(url),10000);
  }catch{setError("No se pudo generar el PDF. Revisa los datos e intenta de nuevo.");}
  finally{setBusy(false);}
 }
 const canPrefill=tipo==="checklist"||tipo==="privacidad";
 const button="inline-flex items-center rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-teal-800 hover:bg-teal-50 disabled:opacity-50";
 return <div className="mt-2">
  <div className="flex flex-wrap items-center gap-2">
   {help.links?.map(l=><a key={l.url} href={l.url} target="_blank" rel="noopener noreferrer" className={button}>{l.label} ↗</a>)}
   {format&&<button type="button" className={button} disabled={disabled||busy} onClick={()=>void generate(false)}>{busy?"Generando…":"Descargar formato en blanco"}</button>}
   <button type="button" className="text-xs font-semibold text-teal-800 underline underline-offset-2" aria-expanded={expanded} onClick={()=>setExpanded(v=>!v)}>{expanded?"Ocultar ayuda":canPrefill?"Preparar con los datos del expediente":"¿Cómo conseguirlo?"}</button>
  </div>
  {expanded&&<div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs leading-5 text-slate-700">
   <p>{help.instruction}</p>
   {format&&<p className="mt-2 font-medium text-amber-900">Formato de revisión interna. No sustituye el documento aprobado, ni registra firmas.</p>}
   {canPrefill&&<div className="mt-3 space-y-2">
    <p><strong>Nombre:</strong> {form.nombre.trim()||"Completa el nombre en Datos del derechohabiente"}</p>
    {tipo==="privacidad"&&<label className="block font-medium">Fecha prevista del documento <input type="date" value={privacyDate} onChange={e=>setPrivacyDate(e.target.value)} className="mt-1 block rounded-md border border-slate-300 bg-white px-2 py-1.5" disabled={disabled||busy}/></label>}
    {tipo==="checklist"&&<p>Incluye control del trámite, datos generales, referencias y antecedentes HSBC. Los documentos se verifican manualmente.</p>}
    <p>Para corregir los datos, edita el formulario del expediente. El archivo se genera en tu navegador y no se sube automáticamente.</p>
    <button type="button" className={button} disabled={disabled||busy||!form.nombre.trim()} onClick={()=>void generate(true)}>{busy?"Generando…":"Descargar borrador con datos"}</button>
   </div>}
  </div>}
  {error&&<p role="alert" className="mt-2 text-xs text-red-800">{error}</p>}
 </div>
}
