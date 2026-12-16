"use client";
import {useEffect,useState} from "react";
import type {SsvForm} from "@/domain/ssv/ssv-ui";
import {generateCompletedChecklistPdf} from "@/domain/ssv/ssv-completed-checklist";

export function SsvChecklistPreview({form, historical=false}:{form:SsvForm;historical?:boolean}){
 const [open,setOpen]=useState(false);
 const [url,setUrl]=useState("");
 const [error,setError]=useState("");
 useEffect(()=>{
  if(!open)return;
  let active=true,objectUrl="";
  setUrl("");setError("");
  const timer=window.setTimeout(()=>{void(async()=>{
   try{
    const bytes=await generateCompletedChecklistPdf(form);
    if(!active)return;
    const copy=new Uint8Array(bytes.length);copy.set(bytes);
    objectUrl=URL.createObjectURL(new Blob([copy.buffer],{type:"application/pdf"}));
    setUrl(objectUrl);
   }catch(e){if(active)setError(e instanceof Error?e.message:"No se pudo generar la vista previa.");}
  })();},200);
  return()=>{active=false;window.clearTimeout(timer);if(objectUrl)URL.revokeObjectURL(objectUrl);};
 },[open,form]);
 return <div className="mt-2">
  <button type="button" aria-expanded={open} onClick={()=>setOpen(x=>!x)} className="rounded-lg border border-teal-200 bg-white px-3 py-2 text-xs font-semibold text-teal-800">{open?"Cerrar vista previa":historical?"Ver reconstrucción del checklist":"Ver checklist lleno"}</button>
  {open&&<div className="mt-3 rounded-lg border border-slate-200 bg-white p-2">
   {historical&&<p className="mb-2 text-xs text-slate-600">Reconstrucción con los datos registrados; no es un archivo original del envío.</p>}
   {error?<p role="alert" className="p-3 text-sm text-red-800">{error}</p>:!url?<p role="status" className="p-3 text-xs text-slate-500">Actualizando documento…</p>:<><object data={url} type="application/pdf" aria-label="Checklist SSV lleno" className="h-[65vh] w-full"><p className="p-3 text-sm">Vista PDF no compatible con este navegador.</p></object><a href={url} download="ConCasa_Checklist_SSV_vista_previa.pdf" className="mt-2 inline-block text-xs font-semibold text-teal-800 underline">Descargar vista previa</a></>}
  </div>}
 </div>;
}
