"use client";
import {useEffect,useRef,useState} from "react";
import {supabaseBrowser} from "@/lib/supabaseBrowser";

/** Private objects are fetched under the current session's Storage policies.
 * Never generate a public or shareable URL. Release the local URL on close. */
export function SsvPrivatePreview({path,name,mime,label="Ver archivo"}:{path:string;name:string;mime:string;label?:string}){
 const dialog=useRef<HTMLDialogElement>(null);
 const [open,setOpen]=useState(false);
 const [url,setUrl]=useState("");
 const [error,setError]=useState("");
 const supported=mime==="application/pdf"||mime==="image/jpeg"||mime==="image/png";
 useEffect(()=>{
  if(!open)return;
  let active=true;
  let objectUrl="";
  setUrl("");setError("");
  void(async()=>{
   try{
    if(!supported||!supabaseBrowser)throw Error("Vista previa no disponible.");
    const {data,error}=await supabaseBrowser.storage.from("ssv-documentos").download(path);
    if(error||!data||!active){if(active)throw Error("No se pudo abrir el archivo.");return;}
    objectUrl=URL.createObjectURL(new Blob([data],{type:mime}));
    setUrl(objectUrl);
   }catch{if(active)setError("No se pudo mostrar el archivo. Usa Descargar para consultarlo.");}
  })();
  return()=>{active=false;if(objectUrl)URL.revokeObjectURL(objectUrl);};
 },[open,path,mime,supported]);
 function show(){if(!dialog.current?.open){dialog.current?.showModal();setOpen(true);}}
 function close(){dialog.current?.close();setOpen(false);setUrl("");}
 if(!supported)return null;
 return <>
  <button type="button" onClick={show} className="text-xs font-semibold text-teal-800 underline underline-offset-2">{label}</button>
  <dialog ref={dialog} onClose={()=>{setOpen(false);setUrl("");}} className="m-auto w-[min(94vw,960px)] max-w-none rounded-xl border border-slate-200 bg-white p-0 shadow-xl backdrop:bg-slate-950/50" aria-label={"Vista previa: "+name}>
   <div className="flex items-center justify-between gap-3 border-b border-slate-200 p-4"><p className="min-w-0 truncate text-sm font-semibold text-slate-900" title={name}>{name}</p><button type="button" className="shrink-0 rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-semibold" onClick={close}>Cerrar</button></div>
   <div className="p-3 sm:p-4">
    {error?<p role="alert" className="text-sm text-red-800">{error}</p>:!url?<p role="status" className="py-8 text-center text-sm text-slate-500">Cargando archivo privado…</p>:mime==="application/pdf"?<object data={url} type="application/pdf" aria-label={name} className="h-[70vh] w-full rounded-lg border border-slate-200"><p className="p-4 text-sm">Tu navegador no admite esta vista previa. Cierra y usa Descargar.</p></object>:<img src={url} alt="Documento del expediente" className="mx-auto max-h-[70vh] max-w-full object-contain"/>}
   </div>
  </dialog>
 </>;
}

