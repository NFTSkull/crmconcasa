"use client";

import { useState } from "react";
import { SSV_FORMATS, type SsvFormatId } from "@/domain/ssv/ssv-formats";

export function SsvFormatLibrary(){
 const [busy,setBusy]=useState<SsvFormatId|null>(null);
 const [error,setError]=useState("");
 async function download(id:SsvFormatId){
  if(busy)return;
  const form=SSV_FORMATS.find(f=>f.id===id);
  if(!form)return;
  setBusy(id);setError("");
  try{
   const {generateSsvDraftPdf}=await import("@/domain/ssv/ssv-format-pdf");
   const bytes=await generateSsvDraftPdf(id);
   const file=new Uint8Array(bytes.byteLength);file.set(bytes);
   const url=URL.createObjectURL(new Blob([file.buffer],{type:"application/pdf"}));
   const a=document.createElement("a");a.href=url;a.download=form.filename;document.body.appendChild(a);a.click();a.remove();
   window.setTimeout(()=>URL.revokeObjectURL(url),10000);
  }catch{setError("No se pudo generar el PDF. Intenta nuevamente.");}
  finally{setBusy(null);}
 }
 return <section aria-label="Biblioteca de formatos SSV" className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
  <div className="flex flex-wrap items-start justify-between gap-2"><div><h2 className="text-lg font-semibold text-slate-950">Formatos descargables</h2><p className="mt-1 text-sm text-slate-500">Consulta los documentos base del trámite en PDF. Copias en blanco para revisión interna.</p></div><span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-900">Pendientes de aprobación</span></div>
  <div className="mt-4 grid gap-3 md:grid-cols-3">{SSV_FORMATS.filter(f=>f.id!=="checklist").map(f=><article key={f.id} className="flex flex-col rounded-xl border border-slate-200 bg-slate-50 p-4"><div className="flex items-center gap-3"><span aria-hidden="true" className="flex h-10 w-10 items-center justify-center rounded-lg border border-teal-200 bg-white text-xs font-bold text-teal-800">PDF</span><h3 className="text-sm font-semibold">{f.title}</h3></div><p className="mb-4 mt-3 flex-1 text-xs leading-5 text-slate-600">{f.detail}</p><button type="button" disabled={busy!==null} onClick={()=>void download(f.id)} className="rounded-lg border border-teal-200 bg-white px-3 py-2.5 text-sm font-semibold text-teal-800 hover:bg-teal-50 disabled:opacity-50">{busy===f.id?"Generando PDF…":"Descargar borrador PDF"}</button></article>)}</div>
  {error&&<p role="alert" className="mt-3 text-sm text-red-800">{error}</p>}
  <p className="mt-4 text-xs leading-5 text-slate-500">No solicitar firmas ni datos de clientes con estos borradores. El aviso conserva los campos ARCO y sitio web pendientes. El checklist se integra directamente en el expediente digital.</p>
 </section>
}
