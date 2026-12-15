"use client";
import {useState} from "react";
import {ssvFormatSections} from "@/domain/ssv/ssv-format-pdf";
import {preparedFilename,preparedDate,validFormatDate,type EditableFormat} from "@/domain/ssv/ssv-prepared";
import type {SsvForm} from "@/domain/ssv/ssv-ui";

export function SsvInlineEditor({tipo,form,editable,disabled,savedName,onChange,onSave}:{tipo:EditableFormat;form:SsvForm;editable:boolean;disabled:boolean;savedName?:string;onChange:(key:"nombre"|"comision",v:string)=>void;onSave:(tipo:EditableFormat,file:File)=>Promise<void>}){
 const [open,setOpen]=useState(false);
 const [date,setDate]=useState(()=>preparedDate(savedName)||form.fecha||new Intl.DateTimeFormat("en-CA",{timeZone:"America/Monterrey",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date()));
 const [generating,setGenerating]=useState(false);
 const [error,setError]=useState("");
 const [preview,setPreview]=useState(false);
 const isLetter=tipo==="carta";
 const valid=Boolean(form.nombre.trim()&&validFormatDate(date)&&(!isLetter||(form.asesor.trim()&&form.comision.trim()&&Number.isFinite(Number(form.comision))&&Number(form.comision)>=0&&Number(form.comision)<=100)));
 const prefill={form,privacyDate:date,letterDate:date};
 const field="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100";
 async function save(){
  if(!editable||disabled||generating||!valid)return;
  setGenerating(true);setError("");
  try{
   const {generateSsvDraftPdf}=await import("@/domain/ssv/ssv-format-pdf");
   const bytes=await generateSsvDraftPdf(tipo,prefill);
   const buffer=new Uint8Array(bytes.length);buffer.set(bytes);
   await onSave(tipo,new File([buffer.buffer],preparedFilename(tipo,date),{type:"application/pdf"}));
  }catch{setError("No se pudo preparar el PDF. Revisa los datos e intenta nuevamente.");}
  finally{setGenerating(false);}
 }
 if(!editable)return <p className="mt-2 text-xs text-slate-500">Consulta el formato preparado y el archivo firmado por separado.</p>;
 return <div className="mt-3">
  <button type="button" disabled={disabled||generating} aria-expanded={open} className="rounded-lg bg-teal-800 px-3 py-2 text-sm font-semibold text-white disabled:opacity-40" onClick={()=>setOpen(x=>!x)}>{open?"Cerrar editor":savedName?"Editar documento":"Preparar documento aquí"}</button>
  {open&&<div className="mt-3 rounded-xl border border-teal-200 bg-teal-50/40 p-4">
   <h4 className="font-semibold text-sm">Datos del documento</h4><p className="mt-1 text-xs text-slate-600">Los cambios de nombre y comisión se sincronizan con el checklist digital. No tienes que escribirlos dos veces.</p>
   <div className="mt-3 grid gap-3 sm:grid-cols-2">
    <label className="text-sm font-medium sm:col-span-2">Nombre completo del cliente<input className={field} value={form.nombre} maxLength={250} disabled={disabled||generating} onChange={e=>onChange("nombre",e.target.value)}/></label>
    <label className="text-sm font-medium">Fecha del documento<input type="date" className={field} value={date} disabled={disabled||generating} onChange={e=>setDate(e.target.value)}/></label>
    {isLetter&&<><label className="text-sm font-medium">Comisión pactada (%)<input type="number" min={0} max={100} step="any" className={field} value={form.comision} disabled={disabled||generating} onChange={e=>onChange("comision",e.target.value)}/></label><label className="text-sm font-medium sm:col-span-2">Consultor comercial<input className={field} value={form.asesor} disabled readOnly/></label></>}
   </div>
   <p className="mt-3 text-xs leading-5 text-amber-900">Borrador interno pendiente de aprobación jurídica. Guardarlo no registra una firma ni reemplaza el documento firmado. Si cambian los datos, revisa y vuelve a generar el borrador.</p>
   <div className="mt-3 flex flex-wrap gap-2"><button type="button" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold" onClick={()=>setPreview(v=>!v)}>{preview?"Ocultar vista previa":"Vista previa"}</button><button type="button" disabled={!valid||disabled||generating} className="rounded-lg bg-teal-800 px-3 py-2 text-sm font-semibold text-white disabled:opacity-40" onClick={()=>void save()}>{generating||disabled?"Guardando…":"Guardar documento en expediente"}</button></div>
   {preview&&<div className="mt-3 max-h-80 overflow-y-auto rounded-lg border bg-white p-4 text-sm"><p className="mb-3 font-semibold text-amber-900">Vista previa · Borrador sin firma</p>{ssvFormatSections(tipo,prefill).map(([heading,body])=><section key={heading} className="mb-3"><h5 className="font-semibold text-teal-900">{heading}</h5><p className="mt-1 whitespace-pre-line text-xs leading-5 text-slate-700">{body}</p></section>)}</div>}
   {error&&<p role="alert" className="mt-2 text-sm text-red-800">{error}</p>}
  </div>}
 </div>
}
