"use client";
import {useState} from "react";
import type {SsvForm} from "@/domain/ssv/ssv-ui";
import type {SignatureKind} from "@/domain/ssv/ssv-original-signatures";

export function SsvOriginalSignature({kind,form,disabled}:{kind:SignatureKind;form:SsvForm;disabled:boolean}){
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [consultant,setConsultant]=useState<string|null>(null);
 const privacy=kind==="privacidad";
 async function download(){
  if(busy||disabled)return;
  setBusy(true);setError("");
  try{
   const {generateOriginalSignaturePdf}=await import("@/domain/ssv/ssv-original-signatures");
   const bytes=await generateOriginalSignaturePdf(kind,form,consultant??form.asesor);
   const copy=new Uint8Array(bytes.length);copy.set(bytes);
   const url=URL.createObjectURL(new Blob([copy.buffer],{type:"application/pdf"}));
   const a=document.createElement("a");a.href=url;a.download=privacy?"Aviso_Privacidad_Original_REFERENCIA.pdf":"Carta_Compromiso_Original.pdf";document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
  }catch(e){setError(e instanceof Error?e.message:"No se pudo descargar el formato.");}finally{setBusy(false);}
 }
 return <div className="mt-2 space-y-2">
  <p className="text-xs leading-5 text-slate-600">{privacy?"Firma presencial obligatoria. Imprime el aviso vigente aprobado, solicita la firma del cliente y sube el PDF completo escaneado.":"Descarga, imprime y obtén las firmas presenciales del cliente y del consultor. Sube el PDF completo escaneado."}</p>
  {!privacy&&<details className="text-xs text-slate-600"><summary className="cursor-pointer">Nombre del consultor: {(consultant??form.asesor)||"Sin capturar"}</summary><label className="mt-2 block">Nombre completo para imprimir<input className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2" disabled={disabled} value={consultant??form.asesor} onChange={e=>setConsultant(e.target.value)}/></label></details>}
  <button type="button" disabled={disabled||busy} className="rounded-lg border border-teal-200 bg-white px-3 py-2 text-xs font-semibold text-teal-800 disabled:opacity-40" onClick={()=>void download()}>{busy?"Preparando PDF…":privacy?"Descargar aviso original":"Descargar carta original"}</button>
  {privacy&&<p className="text-xs text-amber-800">Original de referencia: faltan correo ARCO, sitio web y validación de transferencias. No firmar hasta su aprobación.</p>}
  {error&&<p role="alert" className="text-xs text-red-800">{error}</p>}
 </div>;
}
