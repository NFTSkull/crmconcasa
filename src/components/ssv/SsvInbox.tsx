"use client";
import Link from "next/link";
import {useEffect,useMemo,useState} from "react";
import {supabaseBrowser} from "@/lib/supabaseBrowser";
import {REQUIRED_DOCS,SSV_STATUS,type CaseStatus,type SsvForm} from "@/domain/ssv/ssv-ui";
type Row={id:string;datos:Partial<SsvForm>;estado:CaseStatus;updated_at:string;created_at:string};
type Doc={expediente_id:string;tipo:string};
const PAGE=10;
export function SsvInbox({email,search,from,to,onNew,onOpen}:{email:string;search:string;from:string;to:string;onNew?:()=>void;onOpen?:(id:string)=>void}){
 const [rows,setRows]=useState<Row[]>([]);
 const [docs,setDocs]=useState<Doc[]>([]);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState(false);
 const [refresh,setRefresh]=useState(0);
 const [status,setStatus]=useState<CaseStatus|"todos">("todos");
 const [page,setPage]=useState(1);
 useEffect(()=>{
  let active=true;
  setRows([]);setDocs([]);setLoading(true);setError(false);
  void(async()=>{
   try{
    const client=supabaseBrowser;if(!client)throw Error("No hay conexión");
    const auth=await client.auth.getUser();if(auth.error||!auth.data.user||auth.data.user.email?.toLowerCase()!==email.toLowerCase())throw Error("Sesión no válida");
    const cases:Row[]=[];const files:Doc[]=[];
    for(let offset=0;;offset+=500){
     const res=await client.from("ssv_expedientes").select("id,datos,estado,updated_at,created_at").eq("asesor_id",auth.data.user.id).order("updated_at",{ascending:false}).order("id",{ascending:false}).range(offset,offset+499);
     if(res.error)throw res.error;
     cases.push(...((res.data??[]) as Row[]));if((res.data?.length??0)<500)break;
    }
    for(let start=0;start<cases.length;start+=100){
     const ids=cases.slice(start,start+100).map(c=>c.id);
     for(let offset=0;;offset+=500){
      const res=await client.from("ssv_documentos").select("expediente_id,tipo").in("expediente_id",ids).in("tipo",REQUIRED_DOCS.map(d=>d.id)).order("id").range(offset,offset+499);
      if(res.error)throw res.error;
      files.push(...((res.data??[]) as Doc[]));if((res.data?.length??0)<500)break;
     }
    }
    if(active){setRows(cases);setDocs(files);}
   }catch{if(active)setError(true);}
   finally{if(active)setLoading(false);}
  })();
  return()=>{active=false;};
 },[email,refresh]);
 useEffect(()=>{setPage(1);},[search,from,to,status]);
 useEffect(()=>{const reload=()=>setRefresh(x=>x+1);window.addEventListener("focus",reload);return()=>window.removeEventListener("focus",reload);},[]);
 const counts=useMemo(()=>{const m=new Map<string,Set<string>>();for(const d of docs){const s=m.get(d.expediente_id)??new Set<string>();s.add(d.tipo);m.set(d.expediente_id,s);}return m;},[docs]);
 const filtered=useMemo(()=>rows.filter(r=>{
  const term=search.trim().toLowerCase();
  const date=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Monterrey",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(r.created_at));
  return(status==="todos"||r.estado===status)&&(!from||date>=from)&&(!to||date<=to)&&[r.datos.nombre,r.datos.nss,r.datos.celular,r.id,"Subcuenta Recuperación SSV"].join(" ").toLowerCase().includes(term);
 }),[rows,search,from,to,status]);
 const pages=Math.max(1,Math.ceil(filtered.length/PAGE)),safePage=Math.min(page,pages);
 return <section className="overflow-hidden rounded-lg border border-gray-200 bg-white shadow-sm" aria-label="Expedientes de recuperación SSV">
  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 px-3 py-2">
   <div><h3 className="text-sm font-semibold text-gray-900">Recuperación SSV {loading||error?"":`· ${filtered.length}`}</h3><p className="text-xs text-gray-500">Expedientes de integración y borradores</p></div>
   <div className="flex flex-wrap items-center gap-2"><select aria-label="Estado de recuperación SSV" className="rounded-md border border-gray-300 bg-white px-2 py-1.5 text-xs" value={status} onChange={e=>setStatus(e.target.value as CaseStatus|"todos")}><option value="todos">Todos los estados SSV</option>{Object.entries(SSV_STATUS).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select><Link className="text-xs font-semibold text-teal-800 hover:underline" href="/asesor/ssv" prefetch={true} onClick={event=>{if(!onNew||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;event.preventDefault();onNew();}}>+ Nuevo SSV</Link></div>
  </div>
  {loading?<p className="p-3 text-xs text-gray-500">Cargando expedientes SSV…</p>:error?<p role="alert" className="p-3 text-xs text-red-800">No se pudieron consultar los expedientes SSV. <button className="underline" onClick={()=>setRefresh(x=>x+1)}>Reintentar</button></p>:filtered.length===0?<p className="p-3 text-xs text-gray-500">No hay expedientes SSV con estos filtros.</p>:<div className="overflow-x-auto">
  <table className="w-full min-w-[680px] divide-y divide-gray-200 text-xs"><thead className="bg-gray-50 text-left text-gray-500"><tr>{["Cliente","NSS","Programa","Estado actual","Documentos","Actualización","Acción"].map(h=><th key={h} className="px-3 py-2 font-semibold">{h}</th>)}</tr></thead><tbody className="divide-y divide-gray-100">{filtered.slice((safePage-1)*PAGE,safePage*PAGE).map(r=><tr key={r.id} className="hover:bg-gray-50">
  <td className="px-3 py-2 font-medium text-gray-900">{r.datos.nombre||"Borrador sin nombre"}</td><td className="px-3 py-2 text-gray-600">{r.datos.nss||"—"}</td><td className="px-3 py-2">Subcuenta · SSV</td><td className="px-3 py-2"><span className="rounded-full bg-teal-50 px-2 py-1 text-teal-900">{SSV_STATUS[r.estado]}</span></td><td className="px-3 py-2">{counts.get(r.id)?.size??0}/{REQUIRED_DOCS.length}</td><td className="px-3 py-2 text-gray-600">{new Date(r.updated_at).toLocaleString("es-MX",{timeZone:"America/Monterrey",dateStyle:"short",timeStyle:"short"})}</td><td className="px-3 py-2"><Link className="font-semibold text-teal-800 hover:underline" href={"/asesor/ssv?expediente="+encodeURIComponent(r.id)} onClick={event=>{if(!onOpen||!["borrador","correccion"].includes(r.estado)||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;event.preventDefault();onOpen(r.id);}}>{r.estado==="borrador"||r.estado==="correccion"?"Continuar":"Abrir"}</Link></td>
  </tr>)}</tbody></table>
  {pages>1&&<div className="flex items-center justify-between px-3 py-2 text-xs"><span>SSV · Página {safePage} de {pages}</span><div className="flex gap-3"><button disabled={safePage===1} className="disabled:opacity-40" onClick={()=>setPage(safePage-1)}>Anterior</button><button disabled={safePage===pages} className="disabled:opacity-40" onClick={()=>setPage(safePage+1)}>Siguiente</button></div></div>}
  </div>}
 </section>
}
