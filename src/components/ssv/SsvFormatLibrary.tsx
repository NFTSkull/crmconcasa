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
   const {PDFDocument,StandardFonts,rgb}=await import("pdf-lib");
   const pdf=await PDFDocument.create();
   pdf.setTitle(form.title+" - borrador de revisión interna");
   pdf.setAuthor("ConCasa");
   const regular=await pdf.embedFont(StandardFonts.Helvetica);
   const bold=await pdf.embedFont(StandardFonts.HelveticaBold);
   const ink=rgb(.08,.15,.23),teal=rgb(.04,.38,.37),muted=rgb(.33,.39,.45);
   let page=pdf.addPage([612,792]),y=0;
   function header(){
    page.drawRectangle({x:0,y:724,width:612,height:68,color:ink});
    page.drawText("CONCASA  /  RECUPERACIÓN SSV",{x:44,y:758,size:10,font:bold,color:rgb(.8,.94,.91)});
    page.drawText(form!.title,{x:44,y:737,size:17,font:bold,color:rgb(1,1,1)});
    page.drawRectangle({x:44,y:686,width:524,height:27,color:rgb(.99,.95,.87)});
    page.drawText("BORRADOR INTERNO - NO USAR PARA FIRMAS NI TRÁMITES",{x:54,y:696,size:10,font:bold,color:rgb(.43,.24,.06)});
    page.drawText("Formato pendiente de revisión jurídica y de privacidad.",{x:44,y:671,size:9,font:regular,color:muted});
    page.drawText("ConCasa  •  SSV  /  Revisión interna",{x:44,y:26,size:9,font:regular,color:muted});
    page.drawText(String(pdf.getPageCount()),{x:550,y:26,size:9,font:regular,color:muted});
    y=646;
   }
   header();
   function line(text:string,heading:boolean=false){
    const font=heading?bold:regular,size=heading?11:10.5;
    const maxWidth=524;
    const words=text.split(/\s+/);
    let current="";
    const lines:string[]=[];
    for(const w of words){
      const candidate=current?current+" "+w:w;
      if(current&&font.widthOfTextAtSize(candidate,size)>maxWidth){lines.push(current);current=w;}
      else current=candidate;
    }
    lines.push(current);
    if(heading&&y<100){page=pdf.addPage([612,792]);header();}
    for(const l of lines){
      if(y<58){page=pdf.addPage([612,792]);header();}
      if(l)page.drawText(l,{x:44,y,size,font,color:heading?teal:ink});
      y-=heading?17:15;
    }
   }
   for(const [heading,body] of form.sections){
    line(heading,true);y-=2;
    for(const paragraph of body.split("\n"))line(paragraph);
    y-=12;
   }
   const bytes=await pdf.save();
   const file=new Uint8Array(bytes.byteLength);file.set(bytes);
   const url=URL.createObjectURL(new Blob([file.buffer],{type:"application/pdf"}));
   const a=document.createElement("a");a.href=url;a.download=form.filename;document.body.appendChild(a);a.click();a.remove();
   window.setTimeout(()=>URL.revokeObjectURL(url),10000);
  }catch{setError("No se pudo generar el PDF. Intenta nuevamente.");}
  finally{setBusy(null);}
 }
 return <section aria-label="Biblioteca de formatos SSV" className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
  <div className="flex flex-wrap items-start justify-between gap-2"><div><h2 className="text-lg font-semibold text-slate-950">Formatos descargables</h2><p className="mt-1 text-sm text-slate-500">Consulta los documentos base del trámite en PDF. Copias en blanco para revisión interna.</p></div><span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-900">Pendientes de aprobación</span></div>
  <div className="mt-4 grid gap-3 md:grid-cols-3">{SSV_FORMATS.map(f=><article key={f.id} className="flex flex-col rounded-xl border border-slate-200 bg-slate-50 p-4"><div className="flex items-center gap-3"><span aria-hidden="true" className="flex h-10 w-10 items-center justify-center rounded-lg border border-teal-200 bg-white text-xs font-bold text-teal-800">PDF</span><h3 className="text-sm font-semibold">{f.title}</h3></div><p className="mb-4 mt-3 flex-1 text-xs leading-5 text-slate-600">{f.detail}</p><button type="button" disabled={busy!==null} onClick={()=>void download(f.id)} className="rounded-lg border border-teal-200 bg-white px-3 py-2.5 text-sm font-semibold text-teal-800 hover:bg-teal-50 disabled:opacity-50">{busy===f.id?"Generando PDF…":"Descargar borrador PDF"}</button></article>)}</div>
  {error&&<p role="alert" className="mt-3 text-sm text-red-800">{error}</p>}
  <p className="mt-4 text-xs leading-5 text-slate-500">No solicitar firmas ni datos de clientes con estos borradores. El aviso conserva los campos ARCO y sitio web pendientes; el checklist fue adaptado para no solicitar contraseñas.</p>
 </section>
}
