"use client";
import {useEffect,useState} from "react";
import {supabaseBrowser} from "@/lib/supabaseBrowser";
import {ssvFormatSections} from "@/domain/ssv/ssv-format-pdf";
import {preparedFilename,recoverPreparedDate,validFormatDate,type EditableFormat,type FormatDraft} from "@/domain/ssv/ssv-prepared";
import type {SsvForm} from "@/domain/ssv/ssv-ui";

export function SsvInlineEditor({tipo,form,editable,disabled,activationRequired=false,activationDisabled=false,onActivate,savedName,savedPath,pendingDraft,onChange,onSave,onDraftChange}:{tipo:EditableFormat;form:SsvForm;editable:boolean;disabled:boolean;activationRequired?:boolean;activationDisabled?:boolean;onActivate?:()=>boolean;savedName?:string;savedPath?:string;pendingDraft?:FormatDraft;onChange:(key:"nombre"|"comision",v:string)=>void;onSave:(tipo:EditableFormat,file:File)=>Promise<boolean>;onDraftChange:(tipo:EditableFormat,draft:FormatDraft)=>void}){
 const [open,setOpen]=useState(false);
 const [date,setDate]=useState(()=>pendingDraft?.date??recoverPreparedDate(savedName,form.fecha||new Intl.DateTimeFormat("en-CA",{timeZone:"America/Monterrey",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date())));
 useEffect(()=>{if(pendingDraft)setDate(pendingDraft.date);else if(savedName)setDate(recoverPreparedDate(savedName,form.fecha));},[savedName,pendingDraft]);
 const [generating,setGenerating]=useState(false);
 const [error,setError]=useState("");
 const [preview,setPreview]=useState(false);
 const isLetter=tipo==="carta";
 const [consultant,setConsultant]=useState<string|null>(pendingDraft?.consultantName??null);
 const [loadedPath,setLoadedPath]=useState("");
 const [loadError,setLoadError]=useState("");
 const loadingName=Boolean(isLetter&&!pendingDraft&&savedPath&&loadedPath!==savedPath);
 const consultantName=pendingDraft?.consultantName??consultant??form.asesor;
 useEffect(()=>{
  if(!open||!isLetter||pendingDraft||!savedPath||loadedPath===savedPath)return;
  let active=true;
  setLoadError("");
  void (async()=>{
   try{
    if(!supabaseBrowser)throw Error("No hay conexión");
    const result=await supabaseBrowser.storage.from("ssv-documentos").download(savedPath);
    if(result.error||!result.data)throw Error("No se pudo leer el borrador");
    const {readSsvDraftConsultant}=await import("@/domain/ssv/ssv-format-pdf");
    const name=await readSsvDraftConsultant(await result.data.arrayBuffer());
    if(active){setConsultant(name);setLoadedPath(savedPath);}
   }catch{if(active){setConsultant("");setLoadError("No pudimos recuperar el nombre anterior. Escribe el nombre completo para continuar.");setLoadedPath(savedPath);}}
  })();
  return ()=>{active=false;};
 },[open,isLetter,savedPath,loadedPath,pendingDraft]);
 const valid=Boolean(form.nombre.trim()&&validFormatDate(date)&&(!isLetter||(!loadingName&&consultantName.trim()&&form.comision.trim()&&Number.isFinite(Number(form.comision))&&Number(form.comision)>=0&&Number(form.comision)<=100)));
 const prefill={form,privacyDate:date,letterDate:date,consultantName};
 const field="mt-1 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:ring-2 focus:ring-teal-100 disabled:bg-slate-100";
 async function save(){
  if(!editable||disabled||generating||!valid)return;
  setGenerating(true);setError("");
  try{
   const {generateSsvDraftPdf}=await import("@/domain/ssv/ssv-format-pdf");
   const bytes=await generateSsvDraftPdf(tipo,prefill);
   const buffer=new Uint8Array(bytes.length);buffer.set(bytes);
   const saved=await onSave(tipo,new File([buffer.buffer],preparedFilename(tipo,date),{type:"application/pdf"}));
   if(!saved)setError("El documento sigue pendiente de guardar. Reintenta cuando se restablezca la conexión.");
  }catch{setError("No se pudo preparar el PDF. Revisa los datos e intenta nuevamente.");}
  finally{setGenerating(false);}
 }
 if(!editable)return <p className="mt-2 text-xs text-slate-500">Consulta el formato preparado y el archivo firmado por separado.</p>;
 return <div className="mt-3">
  <button type="button" disabled={(activationRequired?activationDisabled:disabled)||generating} aria-describedby={activationRequired?"ssv-document-authorization":undefined} aria-expanded={open} className="rounded-lg bg-teal-800 px-3 py-2 text-sm font-semibold text-white disabled:opacity-40" onClick={()=>{if(activationRequired&&!onActivate?.())return;setOpen(x=>!x);}}>{open?"Cerrar editor":activationRequired?"Confirmar y preparar":savedName?"Editar documento":"Preparar documento aquí"}</button>
  {open&&<div className="mt-2 rounded-xl border border-slate-200 bg-slate-50/60 p-3 sm:p-4">
   <div className="flex flex-wrap items-center justify-between gap-1"><h4 className="font-semibold text-sm">Completa los datos</h4><span className="text-xs text-slate-500">PDF automático</span></div><p className="mt-1 text-xs text-slate-600">Nombre del cliente y comisión se toman del checklist.</p>
   <div className="mt-3 grid gap-x-3 gap-y-3 sm:grid-cols-2">
    <label className="text-xs font-semibold text-slate-700">Nombre completo del cliente<input className={field} value={form.nombre} placeholder="Nombre y apellidos" maxLength={250} disabled={disabled||generating||loadingName} onChange={e=>{onChange("nombre",e.target.value);if(!loadingName)onDraftChange(tipo,{date,...(isLetter?{consultantName}:{})});}}/></label>
    {isLetter&&<label className="text-xs font-semibold text-slate-700">Nombre completo del asesor<input className={field} value={loadingName?"":consultantName} placeholder={loadingName?"Recuperando nombre…":"Nombre y apellidos"} maxLength={250} disabled={disabled||generating||loadingName} onChange={e=>{setConsultant(e.target.value);onDraftChange(tipo,{date,consultantName:e.target.value});}}/><span className="mt-1 block text-[11px] font-normal text-slate-500">Solo para la carta; no cambia el asesor asignado.</span></label>}
    <label className="text-xs font-semibold text-slate-700">Fecha<input type="date" className={field} value={date} disabled={disabled||generating||loadingName} onChange={e=>{setDate(e.target.value);onDraftChange(tipo,{date:e.target.value,...(isLetter?{consultantName}: {})});}}/></label>
    {isLetter&&<label className="text-xs font-semibold text-slate-700">Comisión (%)<input type="number" min={0} max={100} step="any" className={field} value={form.comision} placeholder="0" disabled={disabled||generating||loadingName} onChange={e=>{onChange("comision",e.target.value);if(!loadingName)onDraftChange(tipo,{date,consultantName});}}/></label>}
   </div>
   {loadError&&<p role="alert" className="mt-2 text-xs text-amber-800">{loadError}</p>}
   <div className="mt-3 flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 pt-3"><button type="button" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold" onClick={()=>setPreview(v=>!v)}>{preview?"Ocultar vista previa":"Vista previa"}</button><button type="button" disabled={!valid||disabled||generating} className="rounded-lg bg-teal-800 px-3 py-2 text-sm font-semibold text-white disabled:opacity-40" onClick={()=>void save()}>{generating||disabled?"Guardando…":"Guardar documento"}</button></div>
   {preview&&!loadingName&&<div className="mt-3 max-h-80 overflow-y-auto rounded-lg border bg-white p-4 text-sm"><p className="mb-3 font-semibold text-amber-900">Vista previa · Borrador sin firma</p>{ssvFormatSections(tipo,prefill).map(([heading,body])=><section key={heading} className="mb-3"><h5 className="font-semibold text-teal-900">{heading}</h5><p className="mt-1 whitespace-pre-line text-xs leading-5 text-slate-700">{body}</p></section>)}</div>}
   {error&&<p role="alert" className="mt-2 text-sm text-red-800">{error}</p>}
  </div>}
 </div>
}
