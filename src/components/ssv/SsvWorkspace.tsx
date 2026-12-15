"use client";
import Link from "next/link";
import {useCallback,useEffect,useState,type ReactNode} from "react";
import {useSessionRepo} from "@/domain/session";
import {supabaseBrowser,isSupabaseAuthEnabled} from "@/lib/supabaseBrowser";
import {SSV_DOCUMENTS,REQUIRED_DOCS,SSV_STATUS,EMPTY_SSV,missingData,type SsvForm,type DocId,type CaseStatus} from "@/domain/ssv/ssv-ui";
import {SsvFormatLibrary} from "./SsvFormatLibrary";

type Profile={id:string;organization_id:string;full_name:string|null;email:string;app_role:string;active:boolean};
type CaseRow={id:string;asesor_nombre:string;datos:Partial<SsvForm>;estado:CaseStatus;observaciones_admin:string;created_at:string;updated_at:string;consentimiento:boolean};
type Doc={id:string;expediente_id:string;tipo:DocId;storage_path:string;nombre_original:string;mime_type:string;size_bytes:number;created_at:string};
const input="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm focus:border-teal-700 focus:ring-2 focus:ring-teal-100 disabled:bg-slate-50";
const primary="rounded-lg bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-900 disabled:opacity-40";
const secondary="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold hover:bg-slate-50 disabled:opacity-40";
const labels:Record<CaseStatus,string>={borrador:"bg-slate-100 text-slate-700",en_revision:"bg-blue-50 text-blue-800",correccion:"bg-amber-50 text-amber-900",integrado:"bg-teal-50 text-teal-800"};
function Status({state}:{state:CaseStatus}){return <span className={"inline-flex rounded-full px-2.5 py-1 text-xs font-semibold "+labels[state]}>{SSV_STATUS[state]}</span>}
function Panel({title,children,description}:{title:string;children:ReactNode;description?:string}){return <section className="rounded-xl border border-slate-200 bg-white p-5"><h2 className="font-semibold text-slate-950">{title}</h2>{description&&<p className="mt-1 text-sm text-slate-500">{description}</p>}<div className="mt-4">{children}</div></section>}
function fmtDate(v:string){return new Date(v).toLocaleDateString("es-MX",{day:"2-digit",month:"short",year:"numeric",timeZone:"America/Monterrey"})}
function latest(docs:Doc[],id:string,tipo:DocId){return docs.find(d=>d.expediente_id===id&&d.tipo===tipo)}
function count(docs:Doc[],id:string){return REQUIRED_DOCS.filter(d=>latest(docs,id,d.id)).length}
function normalized(f:SsvForm):SsvForm{return {...f,nss:f.nss.replace(/\D/g,""),celular:f.celular.replace(/\D/g,""),tel1:f.tel1.replace(/\D/g,""),tel2:f.tel2.replace(/\D/g,"")}}
async function verifyFile(file:File,photo:boolean){
 if(file.size===0||file.size>10485760)throw Error("Archivo vacío o superior a 10 MB.");
 const bytes=new Uint8Array(await file.slice(0,12).arrayBuffer());
 const pdf=bytes[0]===37&&bytes[1]===80&&bytes[2]===68&&bytes[3]===70&&bytes[4]===45;
 const jpg=bytes[0]===255&&bytes[1]===216&&bytes[2]===255;
 const png=bytes[0]===137&&bytes[1]===80&&bytes[2]===78&&bytes[3]===71&&bytes[4]===13&&bytes[5]===10;
 if(!photo&&pdf)return {ext:"pdf",mime:"application/pdf"};
 if(photo&&jpg)return {ext:"jpg",mime:"image/jpeg"};
 if(photo&&png)return {ext:"png",mime:"image/png"};
 throw Error(photo?"Selecciona una fotografía JPG o PNG válida.":"Selecciona un PDF escaneado válido.");
}
export default function SsvWorkspace({initialMode}:{initialMode:"asesor"|"admin"}){
 const {currentUser}=useSessionRepo();
 const admin=initialMode==="admin",back=admin?"/admin":"/asesor";
 const [profile,setProfile]=useState<Profile|null>(null);
 const [cases,setCases]=useState<CaseRow[]>([]);
 const [docs,setDocs]=useState<Doc[]>([]);
 const [loading,setLoading]=useState(true);
 const [failure,setFailure]=useState("");
 const [busy,setBusy]=useState("");
 const [notice,setNotice]=useState("");
 const [selected,setSelected]=useState<string|null>(null);
 const [creating,setCreating]=useState(false);
 const [consent,setConsent]=useState(false);
 const [form,setForm]=useState<SsvForm>({...EMPTY_SSV});
 const [dirty,setDirty]=useState(false);
 const [step,setStep]=useState(0);
 const [query,setQuery]=useState("");
 const [filter,setFilter]=useState("todos");
 const [note,setNote]=useState("");
 const [library,setLibrary]=useState(false);
 const c=cases.find(x=>x.id===selected);
 const editable=!admin&&(creating||Boolean(c&&["borrador","correccion"].includes(c.estado)));
 const allowed=admin?currentUser?.role==="super_admin":currentUser?.role==="asesor";
 const client=supabaseBrowser;
 const enabled=process.env.NEXT_PUBLIC_SSV_PREVIEW_ENABLED==="true";
 const load=useCallback(async()=>{
  if(!client||!isSupabaseAuthEnabled()||!allowed||!enabled){setLoading(false);return;}
  setLoading(true);setFailure("");setProfile(null);
  try{
   const auth=await client.auth.getUser();
   if(auth.error||!auth.data.user)throw Error("Sesión no válida. Vuelve a iniciar sesión.");
   const p=await client.from("profiles").select("id,organization_id,full_name,email,app_role,active").eq("id",auth.data.user.id).single();
   if(p.error||!p.data?.active||p.data.app_role!==(admin?"super_admin":"asesor"))throw Error("No tienes permiso para esta sección.");
   const allCases:CaseRow[]=[];const allDocs:Doc[]=[];
   for(let offset=0;;offset+=500){
    const [a,b]=await Promise.all([client.from("ssv_expedientes").select("id,asesor_nombre,datos,estado,observaciones_admin,created_at,updated_at,consentimiento").order("updated_at",{ascending:false}).order("id",{ascending:false}).range(offset,offset+499),client.from("ssv_documentos").select("id,expediente_id,tipo,storage_path,nombre_original,mime_type,size_bytes,created_at").order("created_at",{ascending:false}).order("id",{ascending:false}).range(offset,offset+499)]);
    if(a.error||b.error)throw Error("No se pudo consultar el almacenamiento de SSV. Intenta actualizar.");
    allCases.push(...((a.data??[]) as CaseRow[]));allDocs.push(...((b.data??[]) as Doc[]));
    if((a.data?.length??0)<500&&(b.data?.length??0)<500)break;
   }
   setProfile(p.data as Profile);setCases(allCases);setDocs(allDocs);
  }catch(e){setProfile(null);setCases([]);setDocs([]);setFailure(e instanceof Error?e.message:"Error al cargar SSV.");}
  finally{setLoading(false);}
 },[client,allowed,admin,enabled]);
 useEffect(()=>{void load()},[load,currentUser?.email]);
 const open=(row:CaseRow)=>{if(dirty&&!window.confirm("Hay cambios sin guardar. ¿Salir de este expediente?"))return;setSelected(row.id);setCreating(false);setForm({...EMPTY_SSV,...row.datos,asesor:row.asesor_nombre});setConsent(row.consentimiento);setDirty(false);setStep(0);setNote(row.observaciones_admin);setNotice("");};
 function newCase(){if(dirty&&!window.confirm("¿Descartar cambios sin guardar?"))return;setCreating(true);setSelected(null);setConsent(false);setForm({...EMPTY_SSV,fecha:new Intl.DateTimeFormat("en-CA",{timeZone:"America/Monterrey",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date()),asesor:profile?.full_name||profile?.email||""});setDirty(false);setStep(0);setNotice("");}
 async function save(send=false){
  if(!client||!profile||!editable||busy)return;
  if(!consent){setNotice("Confirma primero que cuentas con aviso de privacidad vigente y autorización del titular.");return;}
  const data=normalized(form);
  if(!data.nombre.trim()){setNotice("Captura el nombre del derechohabiente.");return;}
  if(send&&(!c||missingData(data).length||count(docs,c.id)!==8)){setNotice("Completa los datos y los ocho documentos requeridos.");return;}
  setBusy("guardar");setNotice("");
  try{
   if(creating){
    const r=await client.from("ssv_expedientes").insert({organization_id:profile.organization_id,asesor_id:profile.id,asesor_nombre:profile.full_name||profile.email,datos:data,consentimiento:true}).select("id").single();
    if(r.error||!r.data)throw Error("No se pudo crear el expediente.");
    setSelected(r.data.id);setCreating(false);setStep(2);
   }else if(c){
    const r=await client.from("ssv_expedientes").update(send?{datos:data,estado:"en_revision"}:{datos:data}).eq("id",c.id).eq("estado",c.estado).eq("updated_at",c.updated_at).select("id").single();
    if(r.error||!r.data)throw Error(send?"No se pudo enviar. Revisa requisitos y estado.":"No se guardó; actualiza el estado del expediente.");
   }
   setForm(data);setDirty(false);setNotice(send?"Expediente enviado a revisión.":"Expediente guardado.");await load();
  }catch(e){setNotice(e instanceof Error?e.message:"Error al guardar.");}finally{setBusy("");}
 }
 async function upload(tipo:DocId,file:File){
  if(!client||!c||!editable||busy||dirty)return;
  setBusy(tipo);setNotice("");
  try{
   const {ext,mime}=await verifyFile(file,tipo==="evidencia");
   const path=c.id+"/"+tipo+"/"+crypto.randomUUID()+"."+ext;
   const r=await client.storage.from("ssv-documentos").upload(path,file,{contentType:mime,upsert:false});
   if(r.error)throw Error("No se pudo subir el archivo. Verifica tu conexión.");
   const d=await client.from("ssv_documentos").insert({expediente_id:c.id,tipo,storage_path:path,nombre_original:file.name.slice(0,255),mime_type:mime,size_bytes:file.size});
   if(d.error)throw Error("El archivo no pudo registrarse en el expediente. No se marcará como completo.");
   await load();setNotice("Documento registrado correctamente.");
  }catch(e){setNotice(e instanceof Error?e.message:"No se pudo cargar el documento.");}finally{setBusy("");}
 }
 async function download(doc:Doc){
  if(!client||busy)return;setBusy(doc.id);setNotice("");
  try{const r=await client.storage.from("ssv-documentos").download(doc.storage_path);if(r.error||!r.data)throw Error("No se pudo descargar el archivo.");const url=URL.createObjectURL(r.data);const a=document.createElement("a");a.href=url;a.download=doc.nombre_original;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
  catch(e){setNotice(e instanceof Error?e.message:"Error de descarga.");}finally{setBusy("");}
 }
 async function review(state:"correccion"|"integrado"){
  if(!client||!admin||!c||c.estado!=="en_revision"||busy)return;
  if(state==="correccion"&&!note.trim()){setNotice("Indica los documentos o datos que deben corregirse.");return;}
  if(state==="integrado"&&count(docs,c.id)!==8){setNotice("Faltan documentos requeridos.");return;}
  if(!window.confirm(state==="integrado"?"¿Marcar únicamente la documentación como integrada?":"¿Devolver el expediente al asesor?"))return;
  setBusy("revision");
  try{const r=await client.from("ssv_expedientes").update({estado:state,observaciones_admin:note.trim()}).eq("id",c.id).eq("estado","en_revision").eq("updated_at",c.updated_at).select("id").single();if(r.error||!r.data)throw Error("No se pudo actualizar la revisión.");await load();setNotice("Revisión registrada.");}catch(e){setNotice(e instanceof Error?e.message:"Error de revisión.");}finally{setBusy("");}
 }
 function field(key:keyof SsvForm,label:string,opt:{type?:string;options?:[string,string][];wide?:boolean;readOnly?:boolean}={}){
  const disabled=!editable||!!busy||Boolean(opt.readOnly);
  return <label key={key} className={"block text-sm font-medium text-slate-700 "+(opt.wide?"sm:col-span-2":"")}>{label}{opt.options?<select className={input} disabled={disabled} value={form[key]} onChange={e=>{setForm(f=>({...f,[key]:e.target.value}));setDirty(true)}}><option value="">Seleccionar</option>{opt.options.map(([v,t])=><option key={v} value={v}>{t}</option>)}</select>:<input className={input} disabled={disabled} value={form[key]} type={opt.type??"text"} onChange={e=>{setForm(f=>({...f,[key]:e.target.value}));setDirty(true)}} maxLength={key==="nss"?11:undefined} inputMode={["nss","celular","fijo","tel1","tel2"].includes(key)?"numeric":undefined}/>}</label>
 }
 const yn:[string,string][]=[["si","Sí"],["no","No"]];
 const filtered=cases.filter(x=>(filter==="todos"||x.estado===filter)&&[x.datos.nombre,x.datos.nss,x.asesor_nombre,x.id].join(" ").toLowerCase().includes(query.toLowerCase()));
 const n=c?count(docs,c.id):0,missing=missingData(normalized(form));
 if(!enabled)return <main className="p-8"><Link href={back}>Volver al panel</Link><p>Recuperación SSV no está habilitada.</p></main>;
 if(currentUser===undefined)return <main className="p-8">Verificando sesión…</main>;
 if(!allowed||!client||!isSupabaseAuthEnabled())return <main className="p-8"><Link href={back}>Volver al panel</Link><p>Se requiere una sesión autorizada de ConCasa.</p></main>;
 return <main className="min-h-screen bg-slate-50 pb-16 text-slate-900">
 <header className="border-b bg-white"><div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-5 py-4"><Link href={back} className="text-sm font-semibold text-teal-800">← Volver al CRM</Link><span className="text-sm font-semibold">ConCasa / {admin?"Administración":"Asesor"}</span></div></header>
 <div className="mx-auto max-w-7xl space-y-5 px-4 py-6 sm:px-6">
 <div className="flex flex-wrap items-center justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-widest text-teal-800">Gestión de expedientes</p><h1 className="mt-1 text-3xl font-bold tracking-tight">Recuperación de subcuenta de vivienda</h1><p className="mt-1 text-sm text-slate-500">{admin?"Consulta los expedientes y archivos que integran los asesores.":"Integra los datos del checklist y adjunta los documentos del cliente."}</p></div><div className="flex flex-wrap gap-2"><button className={secondary} disabled={loading||!!busy} onClick={()=>{if(!dirty||window.confirm("¿Actualizar sin guardar cambios?")){setDirty(false);setSelected(null);setCreating(false);void load();}}}>Actualizar</button>{!admin&&<button className={primary} disabled={!profile||loading||!!busy} onClick={newCase}>+ Nuevo expediente</button>}</div></div>
 {failure&&<p role="alert" className="rounded-xl border border-red-200 bg-white p-4 text-sm text-red-800">{failure}</p>}
 <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{(Object.keys(SSV_STATUS) as CaseStatus[]).map(s=><button key={s} className={"rounded-xl border bg-white p-4 text-left "+(filter===s?"border-teal-700":"border-slate-200")} onClick={()=>setFilter(filter===s?"todos":s)}><p className="text-xs font-medium text-slate-500">{SSV_STATUS[s]}</p><p className="mt-1 text-2xl font-bold">{loading||failure?"—":cases.filter(x=>x.estado===s).length}</p></button>)}</div>
 <Panel title={admin?"Expedientes de asesores":"Mis expedientes SSV"}><div className="mb-4 flex flex-wrap gap-2"><input className={input+" mt-0 max-w-md flex-1"} placeholder="Buscar cliente, NSS, asesor o folio" aria-label="Buscar expedientes" value={query} onChange={e=>setQuery(e.target.value)}/><select className="rounded-lg border border-slate-300 bg-white px-3 text-sm" aria-label="Estado" value={filter} onChange={e=>setFilter(e.target.value)}><option value="todos">Todos los estados</option>{(Object.keys(SSV_STATUS) as CaseStatus[]).map(s=><option key={s} value={s}>{SSV_STATUS[s]}</option>)}</select></div>
 {loading?<p className="py-8 text-center text-sm">Cargando expedientes…</p>:failure?<p className="py-6 text-center text-sm">No se pudo consultar la bandeja.</p>:filtered.length===0?<div className="rounded-xl border border-dashed py-10 text-center"><p className="font-semibold">{cases.length===0?"Aún no hay expedientes":"Sin resultados"}</p><p className="mt-1 text-sm text-slate-500">{admin?"Aquí aparecerán los expedientes reales de los asesores.":"Crea tu primer expediente para comenzar la integración documental."}</p></div>:<div className="overflow-x-auto"><table className="w-full min-w-[650px] text-left text-sm"><thead className="border-b text-xs text-slate-500"><tr>{["Derechohabiente","Asesor","Documentos","Estado","Actualización","Acción"].map(x=><th key={x} className="p-2">{x}</th>)}</tr></thead><tbody>{filtered.map(x=><tr key={x.id} className="border-b border-slate-100"><td className="p-2 font-semibold">{x.datos.nombre||"Sin nombre"}</td><td className="p-2">{x.asesor_nombre}</td><td className="p-2">{count(docs,x.id)}/8<div className="mt-1 h-1.5 w-20 rounded-full bg-slate-100"><div className="h-full rounded-full bg-teal-600" style={{width:count(docs,x.id)/8*100+"%"}}/></div></td><td className="p-2"><Status state={x.estado}/></td><td className="p-2 text-xs">{fmtDate(x.updated_at)}</td><td className="p-2"><button className="font-semibold text-teal-800 underline" disabled={!!busy} onClick={()=>open(x)}>{admin?"Revisar":"Abrir"}</button></td></tr>)}</tbody></table></div>}</Panel>
 {(creating||c)&&profile&&<section className="space-y-4"><div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="text-xl font-bold">{creating?"Nuevo expediente":form.nombre}</h2>{c&&<p className="text-xs text-slate-500">Folio: {c.id}</p>}</div>{c&&<Status state={c.estado}/>}</div>
 {creating&&!consent?<Panel title="Autorización del cliente" description="Antes de capturar información, entrega el aviso de privacidad vigente y obtén el consentimiento expreso."><label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={consent} onChange={e=>setConsent(e.target.checked)}/>Confirmo que cuento con el aviso vigente firmado y autorización del titular para integrar su expediente.</label></Panel>:<>
 {c?.observaciones_admin&&<div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm"><strong>Observaciones de Admin:</strong> {c.observaciones_admin}</div>}
 <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_250px]"><div className="space-y-4"><nav className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="Apartados">{["Datos del cliente","Referencias y HSBC","Documentos","Revisión"].map((s,i)=><button key={s} onClick={()=>setStep(i)} className={"rounded-lg border p-3 text-left text-sm font-semibold "+(i===step?"border-teal-700 bg-teal-50 text-teal-900":"border-slate-200 bg-white")}><span className="block text-xs text-slate-500">0{i+1}</span>{s}</button>)}</nav>
 {step===0&&<><Panel title="Control del trámite"><div className="grid gap-4 sm:grid-cols-2">{field("fecha","Fecha de entrega",{type:"date"})}{field("broker","Gerencia / Broker")}{field("asesor","Asesor asignado",{readOnly:true})}{field("comision","Comisión pactada (%)",{type:"number"})}</div></Panel><Panel title="Datos generales del derechohabiente"><div className="grid gap-4 sm:grid-cols-2">{field("nombre","Nombre completo",{wide:true})}{field("nss","Número de Seguridad Social")}{field("celular","Número celular")}{field("fijo","Teléfono fijo (opcional)")}{field("ocupacion","Ocupación")}{field("laboral","Situación laboral",{options:[["activo","Activo"],["inactivo","Inactivo"]]})}{field("direccion","Dirección",{wide:true})}</div></Panel><Panel title="Saldo informado (opcional)"><div className="grid gap-4 sm:grid-cols-2">{field("saldo","Saldo informado de SSV",{type:"number"})}{field("fechaSaldo","Fecha de consulta",{type:"date"})}</div></Panel></>}
 {step===1&&<><Panel title="Referencias personales"><div className="grid gap-4 sm:grid-cols-2">{field("referencia1","Referencia 1 · Nombre")}{field("tel1","Teléfono")}{field("referencia2","Referencia 2 · Nombre")}{field("tel2","Teléfono")}</div></Panel><Panel title="Información de cuenta HSBC"><div className="grid gap-4 sm:grid-cols-2">{field("cuenta","¿Tuvo o tiene cuenta?",{options:yn})}{field("adeudo","¿Tuvo o tiene adeudo?",{options:yn})}{field("tarjeta","¿Cuenta con tarjeta física?",{options:yn})}{form.cuenta==="si"&&field("tipo","Tipo de cuenta",{options:["Nómina","One","Flexible","Premier","Otra","Digital"].map(x=>[x,x])})}{form.tipo==="Otra"&&form.cuenta==="si"&&field("otra","Especificar otra cuenta")}</div></Panel><Panel title="Comentarios"><textarea className={input} rows={4} disabled={!editable||!!busy} value={form.comentarios} onChange={e=>{setForm(f=>({...f,comentarios:e.target.value}));setDirty(true)}}/></Panel></>}
 {step===2&&<Panel title="Documentos del expediente" description="PDF escaneado y legible. Solo la evidencia del cliente se carga como JPG o PNG. Máximo 10 MB por archivo. No adjuntes contraseñas ni códigos.">{!c?<p className="text-sm text-slate-600">Guarda primero el expediente para habilitar las cargas.</p>:<>{dirty&&<p className="mb-3 text-sm text-amber-800">Guarda los cambios antes de cargar archivos.</p>}{SSV_DOCUMENTS.map(d=>{const versions=docs.filter(x=>x.expediente_id===c.id&&x.tipo===d.id);const doc=versions[0];return <article key={d.id} className="mb-3 rounded-xl border border-slate-200 p-4"><div className="flex flex-wrap justify-between gap-2"><div className="flex-1"><p className="font-semibold">{d.title}</p><p className="mt-1 text-xs leading-5 text-slate-500">{d.hint}</p></div><span className={"self-start rounded-full px-2 py-1 text-xs font-semibold "+(doc?"bg-teal-50 text-teal-800":"bg-slate-100 text-slate-600")}>{doc?"Cargado":d.required?"Pendiente":"Opcional"}</span></div>{doc&&<div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 p-3"><span className="min-w-0 break-all text-xs">{doc.nombre_original} · {fmtDate(doc.created_at)}</span><button className="text-sm font-semibold text-teal-800 underline" disabled={!!busy} onClick={()=>void download(doc)}>Descargar</button></div>}{versions.length>1&&<details className="mt-2 text-xs text-slate-500"><summary className="cursor-pointer">Versiones anteriores ({versions.length-1})</summary>{versions.slice(1).map(v=><div key={v.id} className="mt-2 flex justify-between gap-2"><span className="break-all">{v.nombre_original} · {fmtDate(v.created_at)}</span><button disabled={!!busy} className="underline" onClick={()=>void download(v)}>Descargar</button></div>)}</details>}{editable&&<label className={"mt-3 inline-flex cursor-pointer rounded-lg border border-teal-200 px-3 py-2 text-sm font-semibold text-teal-800 "+(busy||dirty?"pointer-events-none opacity-50":"")} >{busy===d.id?"Cargando…":doc?"Reemplazar archivo":"Subir "+(d.format==="image"?"foto":"PDF")}<input type="file" className="sr-only" accept={d.format==="image"?"image/jpeg,image/png":"application/pdf,.pdf"} disabled={!!busy||dirty} onChange={e=>{const f=e.target.files?.[0];e.target.value="";if(f)void upload(d.id,f);}}/></label>}</article>})}</>}</Panel>}
 {step===3&&<Panel title={admin?"Revisión administrativa":"Enviar a revisión"} description="La integración documental no equivale a aprobación de un retiro."><p className="text-sm font-semibold">{n}/8 documentos requeridos cargados.</p>{missing.length>0&&<p className="mt-2 text-sm text-slate-600">Datos pendientes: {missing.join(", ")}.</p>}{admin&&c&&<><label className="mt-4 block text-sm font-medium">Observaciones para el asesor<textarea className={input} rows={4} disabled={c.estado!=="en_revision"||!!busy} value={note} onChange={e=>setNote(e.target.value)}/></label><div className="mt-3 flex flex-wrap gap-2"><button className={secondary} disabled={c.estado!=="en_revision"||!!busy||!note.trim()} onClick={()=>void review("correccion")}>Solicitar corrección</button><button className={primary} disabled={c.estado!=="en_revision"||!!busy||n!==8} onClick={()=>void review("integrado")}>Documentación integrada</button></div></>}{editable&&<button className={primary+" mt-4"} disabled={!!busy||!c||n!==8||missing.length>0} onClick={()=>void save(true)}>Enviar expediente a Admin</button>}</Panel>}
 <div className="flex flex-wrap justify-between gap-2"><button className={secondary} disabled={step===0||!!busy} onClick={()=>setStep(s=>s-1)}>Anterior</button><div className="flex gap-2">{editable&&<button className={secondary} disabled={!!busy} onClick={()=>void save()}>{busy==="guardar"?"Guardando…":"Guardar expediente"}</button>}<button className={primary} disabled={step===3||!!busy} onClick={()=>setStep(s=>s+1)}>Siguiente</button></div></div>
 {notice&&<p role="status" className="rounded-lg border bg-white p-3 text-sm">{notice}</p>}</div>
 <aside className="space-y-3 lg:sticky lg:top-4 lg:self-start"><Panel title="Avance documental"><p className="text-3xl font-bold">{n}/8</p><div className="mt-3 h-2 rounded-full bg-slate-100"><div className="h-2 rounded-full bg-teal-600" style={{width:n/8*100+"%"}}/></div><p className="mt-2 text-xs text-slate-500">{missing.length} datos pendientes</p>{dirty&&<p className="mt-2 text-xs font-semibold text-amber-800">Cambios sin guardar</p>}</Panel><Panel title="Privacidad"><p className="text-xs leading-5 text-slate-600">Archivos privados, accesibles por el asesor propietario y administración autorizada. No solicitar claves de Infonavit ni bancarias.</p></Panel></aside></div></>}</section>}
 <section className="rounded-xl border border-slate-200 bg-white p-4"><button className="flex w-full justify-between gap-2 text-left text-sm font-semibold" aria-expanded={library} onClick={()=>setLibrary(x=>!x)}>Formatos de referencia para revisión interna <span>{library?"−":"+"}</span></button>{library&&<div className="mt-3"><SsvFormatLibrary/></div>}</section>
 </div></main>
}
